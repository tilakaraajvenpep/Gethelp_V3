import { platformPool, platformDb } from '../db';
import { users } from '../db/platform-schema';
import { hashPassword } from '../utils/crypto';
import { eq } from 'drizzle-orm';

async function main() {
    try {
        console.log('Hashing new password...');
        const newHash = await hashPassword('admin123');
        console.log('Updating password for global@demo.com...');
        const result = await platformDb.update(users)
            .set({ passwordHash: newHash })
            .where(eq(users.email, 'global@demo.com'))
            .returning();
        console.log('Update result:', result);
    } catch (err) {
        console.error('Error updating password:', err);
    } finally {
        await platformPool.end();
    }
}

main();
