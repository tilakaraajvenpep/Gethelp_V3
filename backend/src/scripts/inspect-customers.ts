import { runWithTenantDb } from '../db/context';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from '../db/schema';
import * as relations from '../db/relations';
import { config } from '../config';

async function inspect() {
    const dbUrl = new URL(config.databaseUrl);
    const connectionString = `${dbUrl.protocol}//${dbUrl.username}:${encodeURIComponent(dbUrl.password)}@${dbUrl.host}/gethelp_tenant_demo`;
    const pool = new Pool({ connectionString });
    const dbClient: any = drizzle(pool, { schema: { ...schema, ...relations } });

    try {
        await runWithTenantDb(dbClient, async () => {
            const customers = await dbClient.query.customer.findMany();
            console.log(`Total Customers in Demo: ${customers.length}`);
            for (const c of customers) {
                console.log(`- ID: ${c.id}`);
                console.log(`  Email: ${c.email}`);
                console.log(`  Name: ${c.firstName} ${c.lastName}`);
                console.log(`  Phone: ${c.phone}`);
            }
        });
    } catch (err) {
        console.error('Error inspecting:', err);
    } finally {
        await pool.end();
    }
}

inspect();
