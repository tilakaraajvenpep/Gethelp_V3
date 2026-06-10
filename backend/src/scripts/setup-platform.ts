import crypto from 'crypto';
import { Client, Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { tenants, tenantDatabaseRegistry, users, plans } from '../db/platform-schema';
import * as tenantSchema from '../db/tenant-schema';
import { runMigrationsOnDb } from '../db/migrate';
import { hashPassword, encryptPassword } from '../utils/crypto';
import { config } from '../config';

async function createDatabaseIfNotExists(serverUrl: string, dbName: string) {
    const client = new Client({ connectionString: serverUrl });
    await client.connect();
    try {
        const result = await client.query(`SELECT 1 FROM pg_database WHERE datname = $1`, [dbName]);
        if (result.rowCount === 0) {
            console.log(`Database "${dbName}" does not exist. Creating...`);
            await client.query(`CREATE DATABASE "${dbName}"`);
            console.log(`Database "${dbName}" created.`);
        } else {
            console.log(`Database "${dbName}" already exists.`);
        }
    } finally {
        await client.end();
    }
}

async function seedTenantDefaults(connectionString: string, tenantId: string, name: string, slug: string) {
    console.log(`Seeding tenant defaults for ${slug}...`);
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

async function setup() {
    try {
        console.log('--- Platform Setup & Seeding Script ---');

        // Parse default database server url from DATABASE_URL config
        // e.g. postgresql://postgres:password@localhost:5432/gethelp_platform?schema=public
        const dbUrl = new URL(config.databaseUrl);
        const serverUrl = `${dbUrl.protocol}//${dbUrl.username}:${encodeURIComponent(dbUrl.password)}@${dbUrl.host}/postgres`;

        const dbHost = dbUrl.hostname;
        const dbPort = parseInt(dbUrl.port || '5432');
        const dbUsername = dbUrl.username;
        const dbPassword = dbUrl.password;

        // 1. Create databases if not exists
        await createDatabaseIfNotExists(serverUrl, 'gethelp_platform');
        await createDatabaseIfNotExists(serverUrl, 'gethelp_tenant_demo');
        await createDatabaseIfNotExists(serverUrl, 'gethelp_tenant_gog');

        // 2. Run migrations for platform schema on gethelp_platform database
        console.log('Running platform database migrations...');
        await runMigrationsOnDb(config.databaseUrl, true);

        // Connect to platform DB to seed data
        const platformPool = new Pool({ connectionString: config.databaseUrl });
        const platformDrizzle = drizzle(platformPool);

        try {
            // 3. Seed Default Plans
            console.log('Seeding subscription plans...');
            const plansList = [
                { id: 'plan-starter', name: 'Starter Plan', price: 29.0, features: { bookingsLimit: 100, techniciansLimit: 5 } },
                { id: 'plan-growth', name: 'Growth Plan', price: 79.0, features: { bookingsLimit: 500, techniciansLimit: 20 } },
                { id: 'plan-enterprise', name: 'Enterprise Plan', price: 199.0, features: { bookingsLimit: 10000, techniciansLimit: 100 } }
            ];

            for (const p of plansList) {
                await platformDrizzle.insert(plans).values({
                    id: p.id,
                    name: p.name,
                    price: p.price,
                    features: p.features,
                    updatedAt: new Date().toISOString()
                }).onConflictDoUpdate({
                    target: [plans.id],
                    set: {
                        name: p.name,
                        price: p.price,
                        features: p.features,
                        updatedAt: new Date().toISOString()
                    }
                });
            }

            // 4. Seed Default Tenants
            console.log('Seeding default tenants...');
            const demoTenantId = 'demo-tenant-uuid';
            const gogTenantId = '3d641766-3bda-477c-b18f-c1ee5b5195e8';

            await platformDrizzle.insert(tenants).values({
                id: demoTenantId,
                name: 'Demo Tenant',
                slug: 'demo',
                subdomain: 'demo',
                status: 'ACTIVE',
                updatedAt: new Date().toISOString()
            }).onConflictDoUpdate({
                target: [tenants.id],
                set: {
                    name: 'Demo Tenant',
                    slug: 'demo',
                    subdomain: 'demo',
                    status: 'ACTIVE',
                    updatedAt: new Date().toISOString()
                }
            });

            await platformDrizzle.insert(tenants).values({
                id: gogTenantId,
                name: 'Global Enterprise',
                slug: 'gog',
                subdomain: 'gog',
                status: 'ACTIVE',
                updatedAt: new Date().toISOString()
            }).onConflictDoUpdate({
                target: [tenants.id],
                set: {
                    name: 'Global Enterprise',
                    slug: 'gog',
                    subdomain: 'gog',
                    status: 'ACTIVE',
                    updatedAt: new Date().toISOString()
                }
            });

            // 5. Seed Tenant Database Registry
            console.log('Seeding tenant database registry entries...');
            const encryptedPw = encryptPassword(dbPassword);

            await platformDrizzle.insert(tenantDatabaseRegistry).values({
                id: crypto.randomUUID(),
                tenantId: demoTenantId,
                host: dbHost,
                port: dbPort,
                databaseName: 'gethelp_tenant_demo',
                username: dbUsername,
                encryptedPassword: encryptedPw,
                sslEnabled: false,
                updatedAt: new Date().toISOString()
            }).onConflictDoUpdate({
                target: [tenantDatabaseRegistry.tenantId],
                set: {
                    host: dbHost,
                    port: dbPort,
                    databaseName: 'gethelp_tenant_demo',
                    username: dbUsername,
                    encryptedPassword: encryptedPw,
                    sslEnabled: false,
                    updatedAt: new Date().toISOString()
                }
            });

            await platformDrizzle.insert(tenantDatabaseRegistry).values({
                id: crypto.randomUUID(),
                tenantId: gogTenantId,
                host: dbHost,
                port: dbPort,
                databaseName: 'gethelp_tenant_gog',
                username: dbUsername,
                encryptedPassword: encryptedPw,
                sslEnabled: false,
                updatedAt: new Date().toISOString()
            }).onConflictDoUpdate({
                target: [tenantDatabaseRegistry.tenantId],
                set: {
                    host: dbHost,
                    port: dbPort,
                    databaseName: 'gethelp_tenant_gog',
                    username: dbUsername,
                    encryptedPassword: encryptedPw,
                    sslEnabled: false,
                    updatedAt: new Date().toISOString()
                }
            });

            // 6. Seed central admin users in platform database
            console.log('Seeding central admin credentials...');
            const adminPasswordHash = await hashPassword('admin123');

            await platformDrizzle.insert(users).values({
                id: crypto.randomUUID(),
                email: 'admin@demo.com',
                passwordHash: adminPasswordHash,
                firstName: 'Demo',
                lastName: 'Admin',
                role: 'ADMIN',
                tenantId: demoTenantId,
                isActive: true,
                updatedAt: new Date().toISOString()
            }).onConflictDoUpdate({
                target: [users.email],
                set: {
                    passwordHash: adminPasswordHash,
                    tenantId: demoTenantId,
                    isActive: true,
                    updatedAt: new Date().toISOString()
                }
            });

            await platformDrizzle.insert(users).values({
                id: crypto.randomUUID(),
                email: 'admin@gog.com',
                passwordHash: adminPasswordHash,
                firstName: 'Gog',
                lastName: 'Admin',
                role: 'ADMIN',
                tenantId: gogTenantId,
                isActive: true,
                updatedAt: new Date().toISOString()
            }).onConflictDoUpdate({
                target: [users.email],
                set: {
                    passwordHash: adminPasswordHash,
                    tenantId: gogTenantId,
                    isActive: true,
                    updatedAt: new Date().toISOString()
                }
            });

            // Seed a Super Admin
            await platformDrizzle.insert(users).values({
                id: crypto.randomUUID(),
                email: 'superadmin@gethelp.com',
                passwordHash: adminPasswordHash,
                firstName: 'Super',
                lastName: 'Admin',
                role: 'SUPER_ADMIN',
                tenantId: null, // Null for super admins
                isActive: true,
                updatedAt: new Date().toISOString()
            }).onConflictDoUpdate({
                target: [users.email],
                set: {
                    passwordHash: adminPasswordHash,
                    tenantId: null,
                    isActive: true,
                    updatedAt: new Date().toISOString()
                }
            });

        } finally {
            await platformPool.end();
        }

        // 7. Run Drizzle migrations on each tenant database
        const demoConnStr = `${dbUrl.protocol}//${dbUrl.username}:${encodeURIComponent(dbUrl.password)}@${dbUrl.host}/gethelp_tenant_demo`;
        const gogConnStr = `${dbUrl.protocol}//${dbUrl.username}:${encodeURIComponent(dbUrl.password)}@${dbUrl.host}/gethelp_tenant_gog`;

        console.log('Running migrations on gethelp_tenant_demo...');
        await runMigrationsOnDb(demoConnStr, false);

        console.log('Running migrations on gethelp_tenant_gog...');
        await runMigrationsOnDb(gogConnStr, false);

        // 8. Seed tenant defaults inside tenant databases
        await seedTenantDefaults(demoConnStr, 'demo-tenant-uuid', 'Demo Tenant', 'demo');
        await seedTenantDefaults(gogConnStr, '3d641766-3bda-477c-b18f-c1ee5b5195e8', 'Global Enterprise', 'gog');

        console.log('--- Platform & Tenant Database Setup Completed Successfully ---');
    } catch (error) {
        console.error('Setup error:', error);
    } finally {
        process.exit(0);
    }
}

setup();
