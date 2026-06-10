const { Client } = require('pg');

async function updateTenant(dbName) {
    console.log(`Updating tenant settings for ${dbName}...`);
    const connectionString = `postgresql://postgres:password@localhost:5432/${dbName}`;
    const client = new Client({ connectionString });
    try {
        await client.connect();
        await client.query(`
            UPDATE "Tenant"
            SET "serviceLocation" = 'Bangalore',
                "serviceAreas" = '["Bangalore", "Chennai", "Mumbai"]'::jsonb,
                "updatedAt" = NOW()
        `);
        console.log(`Successfully updated tenant settings in ${dbName}.`);
    } catch (err) {
        console.error(`Error updating ${dbName}:`, err.message);
    } finally {
        await client.end();
    }
}

async function main() {
    await updateTenant('gethelp_tenant_demo');
    await updateTenant('gethelp_tenant_gog');
}

main();
