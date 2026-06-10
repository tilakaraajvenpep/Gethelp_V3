import { platformPool, platformDb } from '../db';
import { tenants } from '../db/platform-schema';

async function main() {
    try {
        const allTenants = await platformDb.select().from(tenants);
        console.log('--- ALL TENANTS ---');
        console.log(JSON.stringify(allTenants, null, 2));
    } catch (err) {
        console.error('Error fetching tenants:', err);
    } finally {
        await platformPool.end();
    }
}

main();
