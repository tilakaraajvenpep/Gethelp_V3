import { Client } from 'pg';
import { platformPool, platformDb } from '../db';
import { tenants, tenantDatabaseRegistry, subscriptions } from '../db/platform-schema';
import { config } from '../config';
import { eq } from 'drizzle-orm';

async function main() {
    try {
        console.log('Cleaning up venpep tenant...');
        
        // Find the tenant
        const tenant = await platformDb.query.tenants.findFirst({
            where: eq(tenants.slug, 'venpep')
        });

        if (tenant) {
            console.log(`Found tenant record with ID: ${tenant.id}`);
            
            // Delete subscription
            await platformDb.delete(subscriptions).where(eq(subscriptions.tenantId, tenant.id));
            console.log('Deleted subscriptions');
            
            // Delete registry
            await platformDb.delete(tenantDatabaseRegistry).where(eq(tenantDatabaseRegistry.tenantId, tenant.id));
            console.log('Deleted database registry');

            // Delete tenant
            await platformDb.delete(tenants).where(eq(tenants.id, tenant.id));
            console.log('Deleted tenant from platform DB');
        } else {
            console.log('No tenant record found for slug "venpep"');
        }

        // Drop the database if it exists
        const dbUrl = new URL(config.databaseUrl);
        const serverUrl = `${dbUrl.protocol}//${dbUrl.username}:${encodeURIComponent(dbUrl.password)}@${dbUrl.host}/postgres`;
        
        const client = new Client({ connectionString: serverUrl });
        await client.connect();
        try {
            await client.query(`
                SELECT pg_terminate_backend(pid)
                FROM pg_stat_activity
                WHERE datname = 'gethelp_tenant_venpep'
                  AND pid <> pg_backend_pid()
            `);
            await client.query('DROP DATABASE IF EXISTS gethelp_tenant_venpep');
            console.log('Dropped database gethelp_tenant_venpep if it existed.');
        } finally {
            await client.end();
        }

        console.log('Cleanup complete!');
    } catch (err) {
        console.error('Error during cleanup:', err);
    } finally {
        await platformPool.end();
    }
}

main();
