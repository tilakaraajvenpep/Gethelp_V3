import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';
import * as relations from './relations';
import { decryptPassword } from '../utils/crypto';
import { platformDb } from './index';
import { tenantDatabaseRegistry } from './platform-schema';
import { eq } from 'drizzle-orm';

interface PoolCacheEntry {
    pool: Pool;
    dbClient: any;
    lastActive: number;
    activeRequests: number; // Tracks active concurrent requests
}

class ConnectionCacheManager {
    private cache: Map<string, PoolCacheEntry> = new Map();
    private IDLE_TIMEOUT_MS = 15 * 60 * 1000;
    private MAX_ACTIVE_POOLS = 100;
    private cleanupInterval: NodeJS.Timeout;

    constructor() {
        this.cleanupInterval = setInterval(() => this.cleanIdlePools(), 60000);
    }

    async getTenantDb(registryEntry: any) {
        const { tenantId, host, port, databaseName, username, encryptedPassword, sslEnabled } = registryEntry;
        
        let cached = this.cache.get(tenantId);
        if (cached) {
            cached.lastActive = Date.now();
            
            // Database Health Check: run cheap "SELECT 1" validation
            try {
                await cached.pool.query('SELECT 1');
            } catch (err) {
                console.warn(`Stale connection detected for tenant ${tenantId}. Re-initializing pool.`);
                await cached.pool.end().catch(() => {});
                this.cache.delete(tenantId);
                cached = undefined;
            }
        }

        if (!cached) {
            if (this.cache.size >= this.MAX_ACTIVE_POOLS) {
                await this.evictLeastRecentlyUsedPool();
            }

            const password = decryptPassword(encryptedPassword);
            // URL encode password to support special characters
            const connectionString = `postgres://${username}:${encodeURIComponent(password)}@${host}:${port}/${databaseName}${sslEnabled ? '?ssl=true' : ''}`;

            const pool = new Pool({
                connectionString,
                max: 5,
                idleTimeoutMillis: 10000,
            });

            const dbClient = drizzle(pool, { schema: { ...schema, ...relations } });
            
            cached = {
                pool,
                dbClient,
                lastActive: Date.now(),
                activeRequests: 0,
            };

            this.cache.set(tenantId, cached);
        }

        await this.updateLastConnection(tenantId);
        return cached.dbClient; // return the Drizzle client context
    }

    incrementActiveRequest(tenantId: string) {
        const cached = this.cache.get(tenantId);
        if (cached) cached.activeRequests++;
    }

    decrementActiveRequest(tenantId: string) {
        const cached = this.cache.get(tenantId);
        if (cached && cached.activeRequests > 0) cached.activeRequests--;
    }

    private async updateLastConnection(tenantId: string) {
        try {
            await platformDb.update(tenantDatabaseRegistry)
                .set({ lastConnectionAt: new Date().toISOString() })
                .where(eq(tenantDatabaseRegistry.tenantId, tenantId));
        } catch (err) {
            console.error('Failed to update registry connection timestamp:', err);
        }
    }

    private async evictLeastRecentlyUsedPool() {
        let oldestTenantId: string | null = null;
        let oldestTime = Infinity;

        for (const [tenantId, entry] of this.cache.entries()) {
            // Safety Check: Never evict pools currently serving active requests
            if (entry.activeRequests === 0 && entry.lastActive < oldestTime) {
                oldestTime = entry.lastActive;
                oldestTenantId = tenantId;
            }
        }

        if (oldestTenantId) {
            console.log(`Evicting LRU connection pool for tenant: ${oldestTenantId}`);
            const entry = this.cache.get(oldestTenantId);
            if (entry) {
                await entry.pool.end();
                this.cache.delete(oldestTenantId);
            }
        }
    }

    private async cleanIdlePools() {
        const now = Date.now();
        for (const [tenantId, entry] of this.cache.entries()) {
            if (entry.activeRequests === 0 && now - entry.lastActive > this.IDLE_TIMEOUT_MS) {
                console.log(`Closing idle database connection pool for tenant: ${tenantId}`);
                await entry.pool.end().catch(() => {});
                this.cache.delete(tenantId);
            }
        }
    }

    // Gracefully shut down and remove a single tenant's pool
    async removeTenantDb(tenantId: string) {
        const entry = this.cache.get(tenantId);
        if (entry) {
            await entry.pool.end().catch(() => {});
            this.cache.delete(tenantId);
            console.log(`Gracefully removed database connection pool for tenant: ${tenantId}`);
        }
    }

    // Help shut down cleanly during testing/exit
    async closeAll() {
        clearInterval(this.cleanupInterval);
        for (const [_, entry] of this.cache.entries()) {
            await entry.pool.end().catch(() => {});
        }
        this.cache.clear();
    }
}
export const connectionCacheManager = new ConnectionCacheManager();
