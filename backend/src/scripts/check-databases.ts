import { Client } from 'pg';
import { platformPool, platformDb } from '../db';
import { tenantDatabaseRegistry } from '../db/platform-schema';
import { config } from '../config';

async function main() {
    try {
        const dbUrl = new URL(config.databaseUrl);
        const serverUrl = `${dbUrl.protocol}//${dbUrl.username}:${encodeURIComponent(dbUrl.password)}@${dbUrl.host}/postgres`;
        
        const client = new Client({ connectionString: serverUrl });
        await client.connect();
        try {
            const res = await client.query('SELECT datname FROM pg_database WHERE datname LIKE $1', ['gethelp%']);
            console.log('--- GETHELP DATABASES IN POSTGRES ---');
            console.log(res.rows.map(r => r.datname));
        } finally {
            await client.end();
        }

        const registries = await platformDb.select().from(tenantDatabaseRegistry);
        console.log('--- DATABASE REGISTRIES IN PLATFORM ---');
        console.log(JSON.stringify(registries.map(r => ({ tenantId: r.tenantId, databaseName: r.databaseName })), null, 2));

    } catch (err) {
        console.error('Error:', err);
    } finally {
        await platformPool.end();
    }
}

main();
