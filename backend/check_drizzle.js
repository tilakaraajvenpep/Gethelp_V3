const { drizzle } = require('drizzle-orm/node-postgres');
const { Pool } = require('pg');
const { eq } = require('drizzle-orm');
const schema = require('./dist/db/schema');

async function main() {
    const url = 'postgresql://postgres:password@localhost:5432/gethelp_tenant_gog';
    const pool = new Pool({ connectionString: url });
    const db = drizzle(pool, { schema });

    try {
        console.log('--- Querying using Drizzle findFirst by slug ---');
        const service = await db.query.service.findFirst({
            where: eq(schema.service.slug, 'salon-1780897227789')
        });
        console.log('Result:', service);
    } catch (err) {
        console.error('Error:', err.message);
    } finally {
        await pool.end();
    }
}

main();
