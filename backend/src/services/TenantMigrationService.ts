import { platformDb } from '../db';
import { tenants, tenantDatabaseRegistry, tenantMigrationHistory } from '../db/platform-schema';
import { eq } from 'drizzle-orm';
import { runMigrationsOnDb } from '../db/migrate';
import { decryptPassword } from '../utils/crypto';
import { Pool } from 'pg';
import crypto from 'crypto';

export class TenantMigrationService {
    /**
     * Programmatically runs Drizzle migrations on all registered active tenant databases.
     * Uses advisory locking to ensure no concurrent migrations run on the same tenant.
     * @param currentVersion Version identifier for this migration run
     */
    static async migrateAllTenants(currentVersion: string): Promise<{
        successCount: number;
        failures: { tenantId: string; error: string }[];
    }> {
        const activeTenants = await platformDb.query.tenants.findMany({
            where: eq(tenants.status, 'ACTIVE')
        });

        let successCount = 0;
        const failures: { tenantId: string; error: string }[] = [];

        for (const tenant of activeTenants) {
            const historyId = crypto.randomUUID();
            let migrationClientPool: Pool | null = null;
            
            try {
                const registry = await platformDb.query.tenantDatabaseRegistry.findFirst({
                    where: eq(tenantDatabaseRegistry.tenantId, tenant.id)
                });

                if (!registry) {
                    throw new Error('Database settings not found in registry');
                }

                // Log migration start
                await platformDb.insert(tenantMigrationHistory).values({
                    id: historyId,
                    tenantId: tenant.id,
                    migrationVersion: currentVersion,
                    status: 'STARTED',
                    startedAt: new Date().toISOString(),
                });

                const password = decryptPassword(registry.encryptedPassword);
                const connectionString = `postgres://${registry.username}:${encodeURIComponent(password)}@${registry.host}:${registry.port}/${registry.databaseName}`;
                
                // Concurrency Guard: Enforce transaction advisory lock on targeted tenant DB
                migrationClientPool = new Pool({ connectionString });
                const client = await migrationClientPool.connect();
                try {
                    await client.query('BEGIN');
                    // 14867 is a unique transaction advisory lock key for GetHelp migration
                    await client.query('SELECT pg_advisory_xact_lock(14867)'); 
                    
                    // Run Drizzle migration
                    await runMigrationsOnDb(connectionString, false);
                    
                    await client.query('COMMIT');
                } catch (err) {
                    await client.query('ROLLBACK').catch(() => {});
                    throw err;
                } finally {
                    client.release();
                }
                await migrationClientPool.end();
                
                // Log migration completion
                await platformDb.update(tenantMigrationHistory)
                    .set({
                        status: 'COMPLETED',
                        completedAt: new Date().toISOString()
                    })
                    .where(eq(tenantMigrationHistory.id, historyId));

                successCount++;
            } catch (error: any) {
                console.error(`Migration failed for tenant: ${tenant.slug}`, error);
                if (migrationClientPool) {
                    await migrationClientPool.end().catch(() => {});
                }

                await platformDb.update(tenantMigrationHistory)
                    .set({
                        status: 'FAILED',
                        completedAt: new Date().toISOString(),
                        errorMessage: error.message || 'Unknown error'
                    })
                    .where(eq(tenantMigrationHistory.id, historyId));

                failures.push({
                    tenantId: tenant.id,
                    error: error.message || 'Unknown error'
                });
            }
        }

        return { successCount, failures };
    }
}
