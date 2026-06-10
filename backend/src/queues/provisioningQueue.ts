import { Queue, Worker } from 'bullmq';
import { Pool } from 'pg';
import { platformDb } from '../db';
import { tenants, users } from '../db/platform-schema';
import { runMigrationsOnDb } from '../db/migrate';
import { eq } from 'drizzle-orm';
import crypto from 'crypto';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as tenantSchema from '../db/tenant-schema';

export const provisioningQueue = new Queue('tenant-provisioning', {
    connection: { host: process.env.REDIS_HOST || '127.0.0.1', port: Number(process.env.REDIS_PORT || 6379) },
    defaultJobOptions: {
        attempts: 3,
        backoff: {
            type: 'exponential',
            delay: 5000
        }
    }
});

// Gracefully handle connection errors if Redis is offline in local development (throttled to at most once per 5 minutes)
let lastQueueErrorLog = 0;
provisioningQueue.on('error', (err) => {
    const now = Date.now();
    if (now - lastQueueErrorLog > 300000) {
        console.warn(`[Redis Queue] Connection warning for 'tenant-provisioning' queue: ${err.message}. (Make sure Redis is running on port 6379 if you are using background provisioning features)`);
        lastQueueErrorLog = now;
    }
});

async function seedTenantDefaults(connectionString: string, tenantId: string, name: string, slug: string) {
    console.log(`Seeding tenant defaults for provisioned tenant ${slug}...`);
    const pool = new Pool({ connectionString });
    const dbClient = drizzle(pool, { schema: tenantSchema });
    
    try {
        // 1. Seed local Tenant record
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

export async function provisionTenantDb(data: {
    tenantId: string;
    name: string;
    slug: string;
    adminEmail: string;
    adminPasswordHash: string;
    dbConfig: any;
}): Promise<void> {
    const { tenantId, name, slug, adminEmail, adminPasswordHash, dbConfig } = data;
    const dbName = `gethelp_tenant_${slug}`;
    let databaseCreated = false;

    // 1. Strict SQL Injection Guard on Tenant Slug
    if (!/^[a-z0-9-]+$/.test(slug)) {
        throw new Error('Invalid tenant slug. Only letters, numbers, and hyphens are allowed.');
    }

    try {
        console.log(`[Provisioning] Starting provisioning for tenant slug: ${slug}`);
        
        // 2. Create the Database safely using quoted database name
        const platformPool = new Pool({
            host: dbConfig.host,
            port: dbConfig.port,
            user: dbConfig.username,
            password: dbConfig.passwordStr,
            database: 'postgres'
        });
        
        await platformPool.query(`CREATE DATABASE "${dbName}"`);
        databaseCreated = true;
        console.log(`[Provisioning] Created database: ${dbName}`);

        // 3. Database Readiness Verification Check
        const tenantPool = new Pool({
            host: dbConfig.host,
            port: dbConfig.port,
            database: dbName,
            user: dbConfig.username,
            password: dbConfig.passwordStr,
        });
        await tenantPool.query('SELECT 1'); // Verify readiness
        await tenantPool.end();
        await platformPool.end();

        // 4. Run Drizzle migrations
        const connectionString = `postgres://${dbConfig.username}:${encodeURIComponent(dbConfig.passwordStr)}@${dbConfig.host}:${dbConfig.port}/${dbName}`;
        console.log(`[Provisioning] Running Drizzle migrations for: ${dbName}`);
        await runMigrationsOnDb(connectionString);

        // 5. Seed operational defaults
        await seedTenantDefaults(connectionString, tenantId, name, slug);

        // 6. Create ADMIN user and mark tenant status as ACTIVE
        await platformDb.transaction(async (tx) => {
            await tx.insert(users).values({
                id: crypto.randomUUID(),
                email: adminEmail,
                passwordHash: adminPasswordHash,
                firstName: 'Tenant',
                lastName: 'Admin',
                role: 'ADMIN',
                tenantId,
                isActive: true,
                updatedAt: new Date().toISOString()
            });

            await tx.update(tenants)
                .set({ status: 'ACTIVE', updatedAt: new Date().toISOString() })
                .where(eq(tenants.id, tenantId));
        });
        console.log(`[Provisioning] Tenant ${slug} provisioning completed successfully.`);

    } catch (error) {
        console.error(`[Provisioning] Provisioning failed for tenant: ${slug}. Compensating...`, error);
        
        if (databaseCreated) {
            try {
                const platformPool = new Pool({
                    host: dbConfig.host,
                    port: dbConfig.port,
                    user: dbConfig.username,
                    password: dbConfig.passwordStr,
                    database: 'postgres'
                });
                
                // Terminate all active connections safely
                await platformPool.query(`
                    SELECT pg_terminate_backend(pid)
                    FROM pg_stat_activity
                    WHERE datname = $1
                      AND pid <> pg_backend_pid()
                `, [dbName]);
                
                await platformPool.query(`DROP DATABASE IF EXISTS "${dbName}"`);
                await platformPool.end();
                console.log(`[Provisioning] Compensated: Dropped database ${dbName}`);
            } catch (dropError) {
                console.error('[Provisioning] Compensation rollback: Failed to drop database:', dropError);
            }
        }

        await platformDb.update(tenants)
            .set({ status: 'PROVISIONING_FAILED', updatedAt: new Date().toISOString() })
            .where(eq(tenants.id, tenantId));

        throw error;
    }
}

export const provisioningWorker = new Worker('tenant-provisioning', async (job) => {
    await provisionTenantDb(job.data);
}, { connection: { host: process.env.REDIS_HOST || '127.0.0.1', port: Number(process.env.REDIS_PORT || 6379) } });

// Gracefully handle connection errors if Redis is offline in local development (throttled to at most once per 5 minutes)
let lastWorkerErrorLog = 0;
provisioningWorker.on('error', (err) => {
    const now = Date.now();
    if (now - lastWorkerErrorLog > 300000) {
        console.warn(`[Redis Worker] Connection warning for 'tenant-provisioning' worker: ${err.message}. (Make sure Redis is running on port 6379 if you are using background provisioning features)`);
        lastWorkerErrorLog = now;
    }
});
