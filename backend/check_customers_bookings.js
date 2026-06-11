const { Pool } = require('pg');

async function main() {
    const url = 'postgresql://postgres:password@localhost:5432/gethelp_tenant_gog';
    const pool = new Pool({ connectionString: url });

    try {
        console.log('--- Customers ---');
        const custs = await pool.query('SELECT id, email, "firstName", phone FROM "Customer";');
        console.log(custs.rows);

        console.log('\n--- Bookings Count per Customer ---');
        const counts = await pool.query('SELECT "customerId", COUNT(*) as count FROM "Booking" GROUP BY "customerId";');
        console.log(counts.rows);

        console.log('\n--- Details of Bookings ---');
        const bList = await pool.query('SELECT id, "bookingNumber", "customerId", status FROM "Booking";');
        console.log(bList.rows);

    } catch (err) {
        console.error('Error:', err.message);
    } finally {
        await pool.end();
    }
}

main();
