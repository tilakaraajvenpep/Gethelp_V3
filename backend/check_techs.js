const { Pool } = require('pg');

async function main() {
    const url = 'postgresql://postgres:password@localhost:5432/gethelp_tenant_gog';
    const pool = new Pool({ connectionString: url });

    try {
        console.log('--- 1. Technicians in gethelp_tenant_gog ---');
        const techs = await pool.query('SELECT id, "firstName", "lastName", status, "isAvailable", "isVerified", latitude, longitude, "serviceRadius" FROM "Technician";');
        console.log(techs.rows);

        console.log('\n--- 2. Technician Services ---');
        const services = await pool.query('SELECT * FROM "TechnicianService";');
        console.log(services.rows);

        console.log('\n--- 3. Technician Availability (Shifts) ---');
        const avail = await pool.query('SELECT * FROM "TechnicianAvailability";');
        console.log(avail.rows);

        console.log('\n--- 4. Technician Leaves ---');
        const leaves = await pool.query('SELECT * FROM "TechnicianLeave";');
        console.log(leaves.rows);

    } catch (err) {
        console.error('Error:', err.message);
    } finally {
        await pool.end();
    }
}

main();
