import { platformPool, platformDb } from '../db';
import { users } from '../db/platform-schema';

async function main() {
    try {
        const allUsers = await platformDb.select().from(users);
        console.log('--- ALL PLATFORM USERS ---');
        console.log(JSON.stringify(allUsers.map(u => ({ id: u.id, email: u.email, role: u.role, tenantId: u.tenantId })), null, 2));
    } catch (err) {
        console.error('Error fetching users:', err);
    } finally {
        await platformPool.end();
    }
}

main();
