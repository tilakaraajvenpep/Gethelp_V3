import { db } from '../db';
import { tenant as tenantTable, category as categoryTable } from '../db/schema';

async function debug() {
    try {
        console.log('--- Tenants ---');
        const tenants = await db.select().from(tenantTable);
        console.log(JSON.stringify(tenants, null, 2));

        console.log('\n--- Categories ---');
        const categories = await db.select().from(categoryTable);
        console.log(JSON.stringify(categories, null, 2));
    } catch (error) {
        console.error('Error debugging:', error);
    } finally {
        process.exit(0);
    }
}

debug();
