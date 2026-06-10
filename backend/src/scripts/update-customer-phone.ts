import { runWithTenantDb } from '../db/context';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from '../db/schema';
import * as relations from '../db/relations';
import { config } from '../config';
import { eq } from 'drizzle-orm';

async function updatePhone() {
    const dbUrl = new URL(config.databaseUrl);
    const connectionString = `${dbUrl.protocol}//${dbUrl.username}:${encodeURIComponent(dbUrl.password)}@${dbUrl.host}/gethelp_tenant_demo`;
    const pool = new Pool({ connectionString });
    const dbClient: any = drizzle(pool, { schema: { ...schema, ...relations } });

    try {
        await runWithTenantDb(dbClient, async () => {
            await dbClient.update(schema.customer)
                .set({ phone: '9123456789' })
                .where(eq(schema.customer.email, 'jane@client.com'));
            console.log('Successfully updated phone number for jane@client.com to 9123456789');
        });
    } catch (err) {
        console.error('Error updating phone:', err);
    } finally {
        await pool.end();
    }
}

updatePhone();
