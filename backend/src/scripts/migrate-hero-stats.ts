/**
 * One-off script: Runs all pending tenant migrations (including the new heroStats column)
 * across all registered active tenant databases.
 *
 * Usage: npx tsx src/scripts/migrate-hero-stats.ts
 */
import { platformPool } from '../db';
import { TenantMigrationService } from '../services/TenantMigrationService';

async function main() {
    try {
        console.log('🚀 Starting heroStats migration on all tenant databases...');
        const result = await TenantMigrationService.migrateAllTenants('0004_hero_stats');

        console.log(`\n✅ Migration complete.`);
        console.log(`   Success: ${result.successCount}`);
        if (result.failures.length > 0) {
            console.log(`   Failures: ${result.failures.length}`);
            result.failures.forEach(f => {
                console.error(`   - Tenant ${f.tenantId}: ${f.error}`);
            });
        }
    } catch (error) {
        console.error('❌ Migration script failed:', error);
        process.exit(1);
    } finally {
        await platformPool.end();
    }
}

main();
