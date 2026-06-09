import crypto from 'crypto';
import { Client, Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { platformPool, platformDb } from '../db';
import { tenants, tenantDatabaseRegistry } from '../db/platform-schema';
import * as tenantSchema from '../db/tenant-schema';
import { runMigrationsOnDb } from '../db/migrate';
import { decryptPassword } from '../utils/crypto';
import { config } from '../config';
import { eq } from 'drizzle-orm';

async function createDatabaseIfNotExists(serverUrl: string, dbName: string): Promise<boolean> {
    const client = new Client({ connectionString: serverUrl });
    await client.connect();
    try {
        const result = await client.query(`SELECT 1 FROM pg_database WHERE datname = $1`, [dbName]);
        if (result.rowCount === 0) {
            console.log(`[Recovery] Database "${dbName}" does not exist. Creating...`);
            await client.query(`CREATE DATABASE "${dbName}"`);
            console.log(`[Recovery] Database "${dbName}" created.`);
            return true;
        } else {
            console.log(`[Recovery] Database "${dbName}" already exists.`);
            return false;
        }
    } finally {
        await client.end();
    }
}

async function seedTenantDefaults(connectionString: string, tenantId: string, name: string, slug: string) {
    console.log(`[Recovery] Seeding tenant defaults for ${slug}...`);
    const pool = new Pool({ connectionString });
    const dbClient = drizzle(pool, { schema: tenantSchema });
    
    try {
        // 1. Seed local Tenant settings record
        await dbClient.insert(tenantSchema.tenant).values({
            id: tenantId,
            name: name,
            slug: slug,
            isActive: true,
            updatedAt: new Date().toISOString(),
        }).onConflictDoUpdate({
            target: [tenantSchema.tenant.id],
            set: {
                name: name,
                slug: slug,
                isActive: true,
                updatedAt: new Date().toISOString(),
            }
        });

        // 2. Seed default categories
        const categories = [
            { name: 'Cleaning', slug: 'cleaning', description: 'Home cleaning services' },
            { name: 'Plumbing', slug: 'plumbing', description: 'Plumbing repairs and installation' },
            { name: 'Electrical', slug: 'electrical', description: 'Electrical repairs and installation' },
            { name: 'Salon', slug: 'salon', description: 'Beauty and salon services at home' }
        ];

        for (const cat of categories) {
            await dbClient.insert(tenantSchema.category).values({
                id: crypto.randomUUID(),
                name: cat.name,
                slug: cat.slug,
                description: cat.description,
                isActive: true,
                updatedAt: new Date().toISOString()
            }).onConflictDoUpdate({
                target: [tenantSchema.category.slug],
                set: {
                    name: cat.name,
                    description: cat.description,
                    isActive: true,
                    updatedAt: new Date().toISOString()
                }
            });
        }
    } finally {
        await pool.end();
    }
}

async function main() {
    try {
        console.log('--- Platform Tenant Database Recovery Script ---');

        const dbUrl = new URL(config.databaseUrl);
        const serverUrl = `${dbUrl.protocol}//${dbUrl.username}:${encodeURIComponent(dbUrl.password)}@${dbUrl.host}/postgres`;

        // 1. Get all registered database settings from platform DB
        const registries = await platformDb.select().from(tenantDatabaseRegistry);
        console.log(`Found ${registries.length} tenants in registry.`);

        for (const reg of registries) {
            const tenantRecord = await platformDb.query.tenants.findFirst({
                where: eq(tenants.id, reg.tenantId)
            });

            if (!tenantRecord) {
                console.warn(`[Recovery] Tenant record for ID ${reg.tenantId} not found in tenants table. Skipping.`);
                continue;
            }

            const dbName = reg.databaseName;
            console.log(`\nChecking database: ${dbName} for tenant: ${tenantRecord.slug}...`);

            const wasCreated = await createDatabaseIfNotExists(serverUrl, dbName);
            if (wasCreated) {
                const password = decryptPassword(reg.encryptedPassword);
                const connectionString = `postgres://${reg.username}:${encodeURIComponent(password)}@${reg.host}:${reg.port}/${dbName}`;

                console.log(`[Recovery] Running migrations on "${dbName}"...`);
                await runMigrationsOnDb(connectionString, false);

                console.log(`[Recovery] Seeding defaults on "${dbName}"...`);
                await seedTenantDefaults(connectionString, reg.tenantId, tenantRecord.name, tenantRecord.slug);

                // Update tenant status to ACTIVE in platform DB
                await platformDb.update(tenants)
                    .set({ status: 'ACTIVE', updatedAt: new Date().toISOString() })
                    .where(eq(tenants.id, reg.tenantId));

                console.log(`[Recovery] Tenant "${tenantRecord.slug}" database fully recovered and activated.`);
            } else {
                // Database exists. Ensure status is ACTIVE if it was stuck
                if (tenantRecord.status !== 'ACTIVE') {
                    await platformDb.update(tenants)
                        .set({ status: 'ACTIVE', updatedAt: new Date().toISOString() })
                        .where(eq(tenants.id, reg.tenantId));
                    console.log(`[Recovery] Updated status of existing tenant "${tenantRecord.slug}" to ACTIVE.`);
                }
            }
        }
    } catch (error) {
        console.error('[Recovery Failed]:', error);
    } finally {
        await platformPool.end();
    }
}

main();
