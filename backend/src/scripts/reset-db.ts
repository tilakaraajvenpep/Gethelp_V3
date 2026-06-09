import { Client } from 'pg';
import { config } from '../config';

async function reset() {
    console.log('--- Resetting Databases ---');
    const dbUrl = new URL(config.databaseUrl);
    const serverUrl = `${dbUrl.protocol}//${dbUrl.username}:${encodeURIComponent(dbUrl.password)}@${dbUrl.host}/postgres`;

    const client = new Client({ connectionString: serverUrl });
    await client.connect();

    const dbs = ['gethelp_platform', 'gethelp_tenant_demo', 'gethelp_tenant_gog'];
    for (const db of dbs) {
        try {
            console.log(`Terminating connections to database "${db}"...`);
            await client.query(`
                SELECT pg_terminate_backend(pg_stat_activity.pid)
                FROM pg_stat_activity
                WHERE pg_stat_activity.datname = $1
                  AND pid <> pg_backend_pid()
            `, [db]);

            console.log(`Dropping database "${db}"...`);
            await client.query(`DROP DATABASE IF EXISTS "${db}"`);
            console.log(`Database "${db}" dropped.`);
        } catch (e) {
            console.error(`Failed to drop database "${db}":`, e);
        }
    }

    await client.end();
    console.log('--- Database Reset Completed ---');
}

reset().catch(console.error);
