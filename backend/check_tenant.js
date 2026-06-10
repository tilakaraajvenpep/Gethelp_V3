const { Pool } = require('pg');

async function main() {
    const url = 'postgresql://postgres:password@localhost:5432/gethelp_platform';
    const pool = new Pool({ connectionString: url });

    try {
        console.log('--- Platform Tenant Check (gethelp_platform) ---');
        const tenants = await pool.query('SELECT id, name, slug, subdomain, status FROM "Tenant";');
        console.log('Tenants:');
        console.log(tenants.rows);

        const subscriptions = await pool.query('SELECT * FROM "TenantSubscription";');
        console.log('\nSubscriptions:');
        console.log(subscriptions.rows);

    } catch (err) {
        console.error('Error:', err.message);
    } finally {
        await pool.end();
    }
}

main();
