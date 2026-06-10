import { runWithTenantDb } from '../db/context';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from '../db/schema';
import * as relations from '../db/relations';
import { config } from '../config';
import { hashPassword } from '../utils/crypto';
import { eq } from 'drizzle-orm';

async function updatePassword() {
    const dbUrl = new URL(config.databaseUrl);
    const connectionString = `${dbUrl.protocol}//${dbUrl.username}:${encodeURIComponent(dbUrl.password)}@${dbUrl.host}/gethelp_tenant_demo`;
    const pool = new Pool({ connectionString });
    const dbClient: any = drizzle(pool, { schema: { ...schema, ...relations } });

    try {
        await runWithTenantDb(dbClient, async () => {
            const newHash = await hashPassword('password123');
            await dbClient.update(schema.customer)
                .set({ passwordHash: newHash })
                .where(eq(schema.customer.email, 'jane@client.com'));
            console.log('Successfully updated password for jane@client.com to password123');
        });
    } catch (err) {
        console.error('Error updating password:', err);
    } finally {
        await pool.end();
    }
}

updatePassword();
