const { Client } = require('pg');

async function main() {
    const connectionString = 'postgresql://postgres:password@localhost:5432/gethelp_tenant_demo';
    const client = new Client({ connectionString });
    
    try {
        await client.connect();
        
        const categories = await client.query('SELECT * FROM "Category"');
        console.log('Categories count:', categories.rows.length);
        
        const services = await client.query('SELECT * FROM "Service"');
        console.log('Services count:', services.rows.length);
        if (services.rows.length > 0) {
            console.log('Services details:', services.rows);
        }
        
        const technicians = await client.query('SELECT * FROM "Technician"');
        console.log('Technicians count:', technicians.rows.length);
        
        const addons = await client.query('SELECT * FROM "Addon"');
        console.log('Addons count:', addons.rows.length);
    } catch (err) {
        console.error('Error querying:', err.message);
    } finally {
        await client.end();
    }
}

main();
