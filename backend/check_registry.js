const { Pool } = require('pg');

async function main() {
    const url = 'postgresql://postgres:password@localhost:5432/gethelp_platform';
    const pool = new Pool({ connectionString: url });

    try {
        console.log('--- Central Platform DB registry check ---');
        const tenantRes = await pool.query("SELECT id, name, slug FROM \"Tenant\" WHERE slug = 'gog';");
        console.log('Tenant:', tenantRes.rows);
        if (tenantRes.rows.length > 0) {
            const tenantId = tenantRes.rows[0].id;
            const regRes = await pool.query(`SELECT * FROM "TenantDatabaseRegistry" WHERE "tenantId" = '${tenantId}';`);
            console.log('Database Registry:', regRes.rows);
        }
    } catch (err) {
        console.error('Error:', err.message);
    } finally {
        await pool.end();
    }
}

main();
