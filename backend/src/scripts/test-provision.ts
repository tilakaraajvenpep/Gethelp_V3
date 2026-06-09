import { provisionTenantDb } from '../queues/provisioningQueue';
import { config } from '../config';

async function main() {
    try {
        console.log('Testing provisionTenantDb...');
        const dbUrl = new URL(config.databaseUrl);
        const dbConfig = {
            host: dbUrl.hostname,
            port: parseInt(dbUrl.port || '5432'),
            username: dbUrl.username,
            passwordStr: dbUrl.password
        };
        await provisionTenantDb({
            tenantId: 'test-dummy-tenant-id',
            name: 'Test Dummy Tenant',
            slug: 'test-dummy-slug',
            adminEmail: 'test-dummy-admin@example.com',
            adminPasswordHash: '$2a$10$abcdefghijklmnopqrstuv', // dummy hash
            dbConfig
        });
        console.log('Provisioning succeeded!');
    } catch (err: any) {
        console.error('Provisioning failed with error:', err);
    }
}

main();
