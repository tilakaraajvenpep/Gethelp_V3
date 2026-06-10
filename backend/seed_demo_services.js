const { Client } = require('pg');
const crypto = require('crypto');

async function seedDb(dbName) {
    console.log(`--- Seeding ${dbName} ---`);
    const connectionString = `postgresql://postgres:password@localhost:5432/${dbName}`;
    const client = new Client({ connectionString });
    
    try {
        await client.connect();
        
        // 1. Get Categories
        const categoriesRes = await client.query('SELECT * FROM "Category"');
        console.log('Categories:', categoriesRes.rows.map(r => r.name));
        
        const plumbingCat = categoriesRes.rows.find(r => r.slug === 'plumbing');
        const cleaningCat = categoriesRes.rows.find(r => r.slug === 'cleaning');
        
        if (!plumbingCat || !cleaningCat) {
            console.error('Missing seeded categories!');
            return;
        }
        
        // 2. Insert Services
        const service1Id = crypto.randomUUID();
        const service2Id = crypto.randomUUID();
        
        await client.query(`
            INSERT INTO "Service" (id, "categoryId", name, slug, description, "basePrice", "baseDuration", "hourlyRate", "isActive", "createdAt", "updatedAt")
            VALUES ($1, $2, 'Standard Plumbing Fix', 'standard-plumbing-fix', 'Standard leak fixing, tap repair, and pipe servicing.', 250, 45, 100, true, NOW(), NOW())
            ON CONFLICT ("slug") DO NOTHING
        `, [service1Id, plumbingCat.id]);
        
        await client.query(`
            INSERT INTO "Service" (id, "categoryId", name, slug, description, "basePrice", "baseDuration", "hourlyRate", "isActive", "createdAt", "updatedAt")
            VALUES ($1, $2, 'Deep House Cleaning', 'deep-house-cleaning', 'Complete deep cleaning of bedroom, hall, kitchen, and bathroom.', 800, 180, 200, true, NOW(), NOW())
            ON CONFLICT ("slug") DO NOTHING
        `, [service2Id, cleaningCat.id]);

        // Get actual service ids (in case they existed)
        const servicesRes = await client.query('SELECT * FROM "Service"');
        const sPlumbing = servicesRes.rows.find(r => r.slug === 'standard-plumbing-fix');
        const sCleaning = servicesRes.rows.find(r => r.slug === 'deep-house-cleaning');
        
        console.log('Services seeded successfully.');
        
        // 3. Seed Addons
        if (sPlumbing) {
            await client.query(`
                INSERT INTO "Addon" (id, "serviceId", name, description, price, "isActive", "createdAt", "updatedAt", duration)
                VALUES ($1, $2, 'Replace Pipe Joint', 'Replace leaking PVC joint pipes', 120, true, NOW(), NOW(), 15)
                ON CONFLICT DO NOTHING
            `, [crypto.randomUUID(), sPlumbing.id]);
            await client.query(`
                INSERT INTO "Addon" (id, "serviceId", name, description, price, "isActive", "createdAt", "updatedAt", duration)
                VALUES ($1, $2, 'Premium Silicon Sealant', 'Apply professional waterproof sealant', 60, true, NOW(), NOW(), 5)
                ON CONFLICT DO NOTHING
            `, [crypto.randomUUID(), sPlumbing.id]);
        }
        
        if (sCleaning) {
            await client.query(`
                INSERT INTO "Addon" (id, "serviceId", name, description, price, "isActive", "createdAt", "updatedAt", duration)
                VALUES ($1, $2, 'Kitchen Chimney Cleaning', 'Heavy grease removal from kitchen chimney', 350, true, NOW(), NOW(), 45)
                ON CONFLICT DO NOTHING
            `, [crypto.randomUUID(), sCleaning.id]);
            await client.query(`
                INSERT INTO "Addon" (id, "serviceId", name, description, price, "isActive", "createdAt", "updatedAt", duration)
                VALUES ($1, $2, 'Balcony Deep Wash', 'Washing and scrubbing balcony floors', 150, true, NOW(), NOW(), 20)
                ON CONFLICT DO NOTHING
            `, [crypto.randomUUID(), sCleaning.id]);
        }
        console.log('Addons seeded successfully.');

        // 4. Seed Technicians
        const techId = crypto.randomUUID();
        await client.query(`
            INSERT INTO "Technician" (id, "firstName", "lastName", phone, email, "whatsappNumber", status, "isAvailable", "isVerified", latitude, longitude, "serviceRadius", "createdAt", "updatedAt")
            VALUES ($1, 'John', 'Plumber', '+919876543210', 'john@gethelp.com', '+919876543210', 'ACTIVE', true, true, 12.971598, 77.594566, 25, NOW(), NOW())
            ON CONFLICT ("phone") DO NOTHING
        `, [techId]);

        // Get actual tech id
        const techRes = await client.query('SELECT * FROM "Technician" WHERE phone = $1', ['+919876543210']);
        const techRecord = techRes.rows[0];

        if (techRecord && sPlumbing) {
            await client.query(`
                INSERT INTO "TechnicianService" (id, "technicianId", "serviceId", "isActive", "createdAt")
                VALUES ($1, $2, $3, true, NOW())
                ON CONFLICT ("technicianId", "serviceId") DO NOTHING
            `, [crypto.randomUUID(), techRecord.id, sPlumbing.id]);
        }
        
        console.log('Technicians seeded successfully.');
        
    } catch (err) {
        console.error('Error seeding:', err.message);
    } finally {
        await client.end();
    }
}

async function main() {
    await seedDb('gethelp_tenant_demo');
    await seedDb('gethelp_tenant_gog');
    console.log('--- Seeding Completed ---');
}

main();
