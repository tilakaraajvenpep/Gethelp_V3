const { Pool } = require('pg');

async function main() {
    const url = 'postgresql://postgres:password@localhost:5432/gethelp_tenant_gog';
    const pool = new Pool({ connectionString: url });

    try {
        console.log('--- Services in gethelp_tenant_gog ---');
        const res = await pool.query('SELECT id, name, slug, "isActive" FROM "Service";');
        console.log('Results:', res.rows);
    } catch (err) {
        console.error('Error:', err.message);
    } finally {
        await pool.end();
    }
}

main();
