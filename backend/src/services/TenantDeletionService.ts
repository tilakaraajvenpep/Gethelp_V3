import { platformDb } from '../db';
import { tenants, tenantDatabaseRegistry } from '../db/platform-schema';
import { eq } from 'drizzle-orm';
import { TenantBackupService } from './TenantBackupService';
import { connectionCacheManager } from '../db/connectionManager';
import { decryptPassword } from '../utils/crypto';
import { Pool } from 'pg';
import fs from 'fs';
import path from 'path';

export class TenantDeletionService {
    /**
     * Executes the full deletion lifecycle sequence for a tenant:
     * 1. Transition status from ACTIVE/SUSPENDED to SUSPENDED.
     * 2. Export database backup using TenantBackupService.
     * 3. Clear tenant-specific files and directories (local mock storage).
     * 4. Close open connection pool connections and drop the database.
     * 5. Transition status to DELETED in the platform registry.
     * @param tenantId The unique tenant identifier
     */
    static async deleteTenant(tenantId: string): Promise<void> {
        // 1. Get tenant info
        const tenantRecord = await platformDb.query.tenants.findFirst({
            where: eq(tenants.id, tenantId)
        });

        if (!tenantRecord) {
            throw new Error(`Tenant with ID ${tenantId} not found`);
        }

        console.log(`[Tenant Deletion] Starting deletion sequence for tenant: ${tenantRecord.slug} (${tenantId})`);

        // 2. Set status to SUSPENDED to lock any active write operations
        await platformDb.update(tenants)
            .set({ status: 'SUSPENDED', updatedAt: new Date().toISOString() })
            .where(eq(tenants.id, tenantId));
        console.log(`[Tenant Deletion] Status updated to SUSPENDED`);

        // Get database registry info
        const registry = await platformDb.query.tenantDatabaseRegistry.findFirst({
            where: eq(tenantDatabaseRegistry.tenantId, tenantId)
        });

        if (registry) {
            // 3. Export backup dump
            console.log(`[Tenant Deletion] Exporting database backup...`);
            try {
                const backupPath = await TenantBackupService.backupTenant(tenantRecord.slug, registry);
                console.log(`[Tenant Deletion] Backup saved to: ${backupPath}`);
            } catch (backupErr: any) {
                console.warn(`[Tenant Deletion] Warning: Database backup failed: ${backupErr.message}. Proceeding with deletion anyway.`);
            }

            // 4. Delete relative files and folders
            const tenantUploadDir = path.join(process.cwd(), 'uploads', `tenant_${tenantId}`);
            if (fs.existsSync(tenantUploadDir)) {
                console.log(`[Tenant Deletion] Deleting storage directory: ${tenantUploadDir}`);
                fs.rmSync(tenantUploadDir, { recursive: true, force: true });
            }

            // 5. Drop Database
            const dbName = registry.databaseName;
            console.log(`[Tenant Deletion] Evicting connection pool and terminating active connections to database: ${dbName}`);
            
            // Gracefully end and evict local connection pool
            await connectionCacheManager.removeTenantDb(tenantId);

            const password = decryptPassword(registry.encryptedPassword);
            const pgConfig = {
                host: registry.host,
                port: registry.port,
                user: registry.username,
                password,
                database: 'postgres' // Connect to default database
            };

            const platformPool = new Pool(pgConfig);
            try {
                // Terminate all open sessions/connections to the database
                await platformPool.query(`
                    SELECT pg_terminate_backend(pid)
                    FROM pg_stat_activity
                    WHERE datname = $1
                      AND pid <> pg_backend_pid()
                `, [dbName]);

                // Drop database
                await platformPool.query(`DROP DATABASE IF EXISTS "${dbName}"`);
                console.log(`[Tenant Deletion] Database ${dbName} dropped.`);
            } finally {
                await platformPool.end();
            }

            // Delete registry record
            await platformDb.delete(tenantDatabaseRegistry)
                .where(eq(tenantDatabaseRegistry.tenantId, tenantId));
            console.log(`[Tenant Deletion] Registry entry removed.`);
        }

        // 6. Final Hard Delete
        await platformDb.delete(tenants)
            .where(eq(tenants.id, tenantId));
        console.log(`[Tenant Deletion] Tenant ${tenantRecord.slug} completely deleted from database registry.`);
    }
}
