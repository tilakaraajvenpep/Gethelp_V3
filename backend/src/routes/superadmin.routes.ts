import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import crypto from 'crypto';
import net from 'net';
import { platformDb } from '../db';
import { connectionCacheManager } from '../db/connectionManager';
import { tenants, users, tenantDatabaseRegistry, subscriptions } from '../db/platform-schema';
import { tenant as tenantTable } from '../db/schema';
import { eq, and, ne, or, desc, sql } from 'drizzle-orm';
import { hashPassword, encryptPassword } from '../utils/crypto';
import { config } from '../config';
import { provisioningQueue, provisionTenantDb } from '../queues/provisioningQueue';
import { TenantDeletionService } from '../services/TenantDeletionService';


// Helper: get a drizzle client for a tenant's own DB
async function getTenantDbClient(tenantId: string) {
    const registry = await platformDb.query.tenantDatabaseRegistry.findFirst({
        where: eq(tenantDatabaseRegistry.tenantId, tenantId)
    });
    if (!registry) return null;
    return connectionCacheManager.getTenantDb(registry);
}

const router = Router();

// Apply authentication middleware
router.use(authenticate);
// Only SUPER_ADMIN can access these routes
router.use(authorize('SUPER_ADMIN'));

/**
 * @route   GET /api/v1/superadmin/stats
 * @desc    Get platform level statistics
 */
router.get('/stats', async (_req, res) => {
    try {
        const [
            totalTenantsCount,
            activeTenantsCount,
            totalUsersCount,
            allTenants,
        ] = await Promise.all([
            platformDb.select({ count: sql`count(*)` }).from(tenants).where(ne(tenants.status, 'DELETED')).then(rows => Number(rows[0]?.count || 0)),
            platformDb.select({ count: sql`count(*)` }).from(tenants).where(eq(tenants.status, 'ACTIVE')).then(rows => Number(rows[0]?.count || 0)),
            platformDb.select({ count: sql`count(*)` }).from(users).then(rows => Number(rows[0]?.count || 0)),
            platformDb.select({
                id: tenants.id,
                name: tenants.name,
                slug: tenants.slug,
                status: tenants.status,
            }).from(tenants).where(ne(tenants.status, 'DELETED')).orderBy(desc(tenants.createdAt)),
        ]);

        // Build tenantComparison array expected by the frontend
        const tenantComparison = allTenants.map(t => ({
            id: t.id,
            name: t.name,
            slug: t.slug,
            isActive: t.status === 'ACTIVE',
            serviceLocation: 'N/A',
            totalBookings: 0,
            completedBookings: 0,
            revenue: 0,
            platformFees: 0,
        }));

        res.json({
            success: true,
            data: {
                totalTenants: totalTenantsCount,
                activeTenants: activeTenantsCount,
                inactiveTenants: totalTenantsCount - activeTenantsCount,
                totalUsers: totalUsersCount,
                activeTechnicians: 0,
                totalBookings: 0,
                totalRevenue: 0,
                statusBreakdown: {
                    PENDING: 0,
                    ASSIGNED: 0,
                    CONFIRMED: 0,
                    TECHNICIAN_REACHED: 0,
                    IN_PROGRESS: 0,
                    COMPLETED: 0,
                    CANCELLED: 0,
                    DISPUTED: 0,
                },
                monthlyTrend: [],
                tenantComparison,
            }
        });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * @route   GET /api/v1/superadmin/tenants
 * @desc    Get all tenants
 */
router.get('/tenants', async (_req, res) => {
    try {
        const tenantList = await platformDb.query.tenants.findMany({
            where: ne(tenants.status, 'DELETED'),
            orderBy: [desc(tenants.createdAt)]
        });

        const mappedTenants = [];
        for (const t of tenantList) {
            const userCount = await platformDb.select({ count: sql`count(*)` })
                .from(users)
                .where(eq(users.tenantId, t.id))
                .then(rows => Number(rows[0]?.count || 0));

            // Fetch active subscription for expiry checking
            const activeSub = await platformDb.query.subscriptions.findFirst({
                where: and(
                    eq(subscriptions.tenantId, t.id),
                    eq(subscriptions.status, 'ACTIVE')
                )
            });

            // Fetch platformFeePercentage + serviceLocation + contact info from tenant's own DB
            let platformFeePercentage = 5;
            let serviceLocation = '';
            let logoUrl = null;
            let phone: string | null = null;
            let servicePhone: string | null = null;
            let serviceEmail: string | null = null;
            let serviceWhatsapp: string | null = null;
            try {
                const tenantDb = await getTenantDbClient(t.id);
                if (tenantDb) {
                    const tenantSettings = await tenantDb.query.tenant.findFirst({
                        where: eq(tenantTable.id, t.id),
                        columns: {
                            platformFeePercentage: true,
                            serviceLocation: true,
                            logoUrl: true,
                            phone: true,
                            servicePhone: true,
                            serviceEmail: true,
                            serviceWhatsapp: true,
                        }
                    });
                    if (tenantSettings) {
                        platformFeePercentage = tenantSettings.platformFeePercentage ?? 5;
                        serviceLocation = tenantSettings.serviceLocation ?? '';
                        logoUrl = tenantSettings.logoUrl ?? null;
                        phone = tenantSettings.phone ?? null;
                        servicePhone = tenantSettings.servicePhone ?? null;
                        serviceEmail = tenantSettings.serviceEmail ?? null;
                        serviceWhatsapp = tenantSettings.serviceWhatsapp ?? null;
                    }
                }
            } catch (_) {
                // Tenant DB may not be provisioned yet — use defaults
            }

            mappedTenants.push({
                ...t,
                isActive: t.status === 'ACTIVE',
                validUntil: activeSub?.validUntil || null,
                platformFeePercentage,
                serviceLocation,
                logoUrl,
                phone,
                servicePhone,
                serviceEmail,
                serviceWhatsapp,
                _count: {
                    users: userCount,
                    customers: 0,
                    bookings: 0
                }
            });
        }

        return res.json({
            success: true,
            data: mappedTenants
        });
    } catch (error: any) {
        return res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * @route   POST /api/v1/superadmin/tenants
 * @desc    Create a new tenant (Spin off via provisioning queue)
 */
router.post('/tenants', async (req, res) => {
    try {
        const { name, slug, subdomain, customDomain, adminEmail, adminPassword, validityDays = 30 } = req.body;

        if (!name || !slug || !adminEmail || !adminPassword) {
            return res.status(400).json({ success: false, error: 'Missing required fields. Name, slug, adminEmail, and adminPassword are required.' });
        }

        const normalizedSlug = slug.trim().toLowerCase();
        if (!/^[a-z0-9-]+$/.test(normalizedSlug)) {
            return res.status(400).json({ success: false, error: 'Invalid tenant slug. Only letters, numbers, and hyphens are allowed.' });
        }

        const normalizedSubdomain = (subdomain || normalizedSlug).trim().toLowerCase();
        if (!/^[a-z0-9-]+$/.test(normalizedSubdomain)) {
            return res.status(400).json({ success: false, error: 'Invalid subdomain. Only letters, numbers, and hyphens are allowed.' });
        }

        const RESERVED_SUBDOMAINS = new Set([
            'www', 'api', 'admin', 'superadmin', 'app', 'mail', 'cdn', 'static', 'auth', 'localhost', 'platform'
        ]);
        if (RESERVED_SUBDOMAINS.has(normalizedSubdomain)) {
            return res.status(400).json({ success: false, error: `Subdomain "${normalizedSubdomain}" is reserved and cannot be used.` });
        }

        const existingTenant = await platformDb.query.tenants.findFirst({
            where: or(
                eq(tenants.slug, normalizedSlug),
                eq(tenants.subdomain, normalizedSubdomain)
            )
        });
        if (existingTenant) {
            const conflictField = existingTenant.slug === normalizedSlug ? `slug "${normalizedSlug}"` : `subdomain "${normalizedSubdomain}"`;
            return res.status(400).json({ success: false, error: `A tenant with this ${conflictField} already exists. Please choose a different one.` });
        }

        let normalizedCustomDomain = null;
        if (customDomain) {
            normalizedCustomDomain = customDomain.trim().toLowerCase();
            if (!/^[a-z0-9-.]+(:\d+)?$/.test(normalizedCustomDomain)) {
                return res.status(400).json({ success: false, error: 'Invalid custom domain format.' });
            }
            const existingCustom = await platformDb.query.tenants.findFirst({
                where: eq(tenants.customDomain, normalizedCustomDomain)
            });
            if (existingCustom) {
                return res.status(400).json({ success: false, error: 'Custom domain already in use' });
            }
        }

        const adminPasswordHash = await hashPassword(adminPassword);
        const tenantId = crypto.randomUUID();
        
        // Parse DB server config from main platform database connection string
        const dbUrl = new URL(config.databaseUrl);
        const dbConfig = {
            host: dbUrl.hostname,
            port: parseInt(dbUrl.port || '5432'),
            username: dbUrl.username,
            passwordStr: dbUrl.password
        };

        // Create Tenant in platform DB with status PROVISIONING
        await platformDb.transaction(async (tx) => {
            await tx.insert(tenants).values({
                id: tenantId,
                name: name.trim(),
                slug: normalizedSlug,
                subdomain: normalizedSubdomain,
                customDomain: normalizedCustomDomain,
                status: 'PROVISIONING',
                updatedAt: new Date().toISOString()
            });

            // Seed Database Registry with encrypted password
            await tx.insert(tenantDatabaseRegistry).values({
                id: crypto.randomUUID(),
                tenantId,
                host: dbConfig.host,
                port: dbConfig.port,
                databaseName: `gethelp_tenant_${normalizedSlug}`,
                username: dbConfig.username,
                encryptedPassword: encryptPassword(dbConfig.passwordStr),
                sslEnabled: false,
                updatedAt: new Date().toISOString()
            });

            // Create initial subscription plan Starter Plan as default
            const validUntil = new Date();
            validUntil.setDate(validUntil.getDate() + validityDays);

            await tx.insert(subscriptions).values({
                id: crypto.randomUUID(),
                tenantId,
                planId: 'plan-starter',
                status: 'ACTIVE',
                validUntil: validUntil.toISOString(),
                updatedAt: new Date().toISOString()
            });
        });

        // Helper: Check if Redis is online (fast net check)
        const isRedisReachable = async (host: string, port: number, timeout = 1000): Promise<boolean> => {
            return new Promise((resolve) => {
                const socket = new net.Socket();
                let resolved = false;
                const cleanup = () => {
                    if (!resolved) {
                        resolved = true;
                        socket.destroy();
                    }
                };
                socket.setTimeout(timeout);
                socket.once('connect', () => {
                    cleanup();
                    resolve(true);
                });
                socket.once('error', () => {
                    cleanup();
                    resolve(false);
                });
                socket.once('timeout', () => {
                    cleanup();
                    resolve(false);
                });
                socket.connect(port, host);
            });
        };

        const redisHost = process.env.REDIS_HOST || '127.0.0.1';
        const redisPort = Number(process.env.REDIS_PORT || 6379);
        const redisOnline = await isRedisReachable(redisHost, redisPort);

        if (redisOnline) {
            try {
                await provisioningQueue.add(`provision-${normalizedSlug}`, {
                    tenantId,
                    name: name.trim(),
                    slug: normalizedSlug,
                    adminEmail,
                    adminPasswordHash,
                    dbConfig
                });

                return res.status(202).json({
                    success: true,
                    message: 'Tenant database provisioning initiated in the background'
                });
            } catch (queueError: any) {
                console.warn(`[SuperAdmin] Redis queue addition failed despite connection check, falling back to synchronous provisioning:`, queueError.message);
            }
        } else {
            console.log(`[SuperAdmin] Redis is offline. Falling back to synchronous provisioning directly for tenant: ${normalizedSlug}`);
        }

        // Synchronous provisioning fallback
        try {
            await provisionTenantDb({
                tenantId,
                name: name.trim(),
                slug: normalizedSlug,
                adminEmail,
                adminPasswordHash,
                dbConfig
            });

            return res.status(201).json({
                success: true,
                message: 'Tenant database provisioned successfully (synchronous fallback)'
            });
        } catch (syncError: any) {
            console.error(`[SuperAdmin] Synchronous provisioning failed. Cleaning up platform DB records for tenant: ${normalizedSlug}`, syncError);
            try {
                await platformDb.transaction(async (tx) => {
                    await tx.delete(subscriptions).where(eq(subscriptions.tenantId, tenantId));
                    await tx.delete(tenantDatabaseRegistry).where(eq(tenantDatabaseRegistry.tenantId, tenantId));
                    await tx.delete(tenants).where(eq(tenants.id, tenantId));
                });
                console.log(`[SuperAdmin] Cleaned up platform DB records for failed tenant: ${normalizedSlug}`);
            } catch (cleanupErr: any) {
                console.error(`[SuperAdmin] Failed to clean up platform DB records for failed tenant: ${normalizedSlug}`, cleanupErr.message);
            }

            return res.status(500).json({
                success: false,
                error: `Tenant creation failed: ${syncError.message}`
            });
        }
    } catch (error: any) {
        return res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * @route   PATCH /api/v1/superadmin/tenants/:id
 * @desc    Update tenant details
 */
router.patch('/tenants/:id', async (req, res) => {
    try {
        const { id } = req.params;
        const { name, slug, subdomain, customDomain, platformFeePercentage, serviceLocation, validUntil } = req.body;

        const existing = await platformDb.query.tenants.findFirst({
            where: eq(tenants.id, id)
        });
        if (!existing) {
            return res.status(404).json({ success: false, error: 'Tenant not found' });
        }

        // 1. Update platform DB fields (name, slug, subdomain, customDomain)
        const platformUpdates: Record<string, any> = { updatedAt: new Date().toISOString() };
        if (name !== undefined && name.trim()) platformUpdates.name = name.trim();
        
        if (slug !== undefined && slug.trim()) {
            const normalizedSlug = slug.trim().toLowerCase();
            if (!/^[a-z0-9-]+$/.test(normalizedSlug)) {
                return res.status(400).json({ success: false, error: 'Invalid slug. Only letters, numbers, and hyphens are allowed.' });
            }
            const conflict = await platformDb.query.tenants.findFirst({
                where: and(eq(tenants.slug, normalizedSlug), ne(tenants.id, id))
            });
            if (conflict) {
                return res.status(400).json({ success: false, error: 'Slug already in use' });
            }
            platformUpdates.slug = normalizedSlug;
        }

        if (subdomain !== undefined && subdomain.trim()) {
            const normalizedSubdomain = subdomain.trim().toLowerCase();
            if (!/^[a-z0-9-]+$/.test(normalizedSubdomain)) {
                return res.status(400).json({ success: false, error: 'Invalid subdomain. Only letters, numbers, and hyphens are allowed.' });
            }
            const RESERVED_SUBDOMAINS = new Set([
                'www', 'api', 'admin', 'superadmin', 'app', 'mail', 'cdn', 'static', 'auth', 'localhost', 'platform'
            ]);
            if (RESERVED_SUBDOMAINS.has(normalizedSubdomain)) {
                return res.status(400).json({ success: false, error: 'Subdomain is reserved' });
            }
            const conflict = await platformDb.query.tenants.findFirst({
                where: and(eq(tenants.subdomain, normalizedSubdomain), ne(tenants.id, id))
            });
            if (conflict) {
                return res.status(400).json({ success: false, error: 'Subdomain already in use' });
            }
            platformUpdates.subdomain = normalizedSubdomain;
        }

        if (customDomain !== undefined) {
            let normalizedCustomDomain = null;
            if (customDomain !== null && customDomain.trim()) {
                normalizedCustomDomain = customDomain.trim().toLowerCase();
                if (!/^[a-z0-9-.]+(:\d+)?$/.test(normalizedCustomDomain)) {
                    return res.status(400).json({ success: false, error: 'Invalid custom domain' });
                }
                const conflict = await platformDb.query.tenants.findFirst({
                    where: and(eq(tenants.customDomain, normalizedCustomDomain), ne(tenants.id, id))
                });
                if (conflict) {
                    return res.status(400).json({ success: false, error: 'Custom domain already in use' });
                }
            }
            platformUpdates.customDomain = normalizedCustomDomain;
        }

        await platformDb.update(tenants)
            .set(platformUpdates)
            .where(eq(tenants.id, id));

        // 2. Update subscription validUntil if provided
        if (validUntil) {
            const activeSub = await platformDb.query.subscriptions.findFirst({
                where: and(eq(subscriptions.tenantId, id), eq(subscriptions.status, 'ACTIVE'))
            });
            if (activeSub) {
                await platformDb.update(subscriptions)
                    .set({ validUntil: new Date(validUntil).toISOString(), updatedAt: new Date().toISOString() })
                    .where(eq(subscriptions.id, activeSub.id));
            }
        }

        // 3. Update tenant's own DB: platformFeePercentage & serviceLocation
        if (platformFeePercentage !== undefined || serviceLocation !== undefined) {
            try {
                const tenantDb = await getTenantDbClient(id);
                if (tenantDb) {
                    const tenantUpdates: Record<string, any> = { updatedAt: new Date().toISOString() };
                    if (platformFeePercentage !== undefined) {
                        tenantUpdates.platformFeePercentage = parseFloat(platformFeePercentage);
                    }
                    if (serviceLocation !== undefined) {
                        tenantUpdates.serviceLocation = serviceLocation;
                    }
                    await tenantDb.update(tenantTable)
                        .set(tenantUpdates)
                        .where(eq(tenantTable.id, id));
                }
            } catch (tenantErr: any) {
                console.error(`Failed to update tenant DB for ${id}:`, tenantErr.message);
                // Don't fail the whole request — platform update succeeded
            }
        }

        return res.json({
            success: true,
            message: 'Tenant details updated successfully'
        });
    } catch (error: any) {
        return res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * @route   PATCH /api/v1/superadmin/tenants/:id/toggle
 * @desc    Toggle tenant active status
 */
router.patch('/tenants/:id/toggle', async (req, res) => {
    try {
        const { id } = req.params;
        
        const tenantRecord = await platformDb.query.tenants.findFirst({
            where: eq(tenants.id, id)
        });
        if (!tenantRecord) {
            return res.status(404).json({ success: false, error: 'Tenant not found' });
        }

        const nextStatus = tenantRecord.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';

        await platformDb.update(tenants).set({
            status: nextStatus,
            updatedAt: new Date().toISOString()
        }).where(eq(tenants.id, id));

        return res.json({
            success: true,
            message: `Tenant status changed to ${nextStatus}`
        });
    } catch (error: any) {
        return res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * @route   POST /api/v1/superadmin/tenants/:id/extend
 * @desc    Extend tenant subscription
 */
router.post('/tenants/:id/extend', async (req, res) => {
    try {
        const { id } = req.params;
        const { days = 30 } = req.body;
        
        const tenantRecord = await platformDb.query.tenants.findFirst({
            where: eq(tenants.id, id)
        });
        if (!tenantRecord) {
            return res.status(404).json({ success: false, error: 'Tenant not found' });
        }

        const activeSub = await platformDb.query.subscriptions.findFirst({
            where: and(
                eq(subscriptions.tenantId, id),
                eq(subscriptions.status, 'ACTIVE')
            )
        });

        const currentExpiry = activeSub?.validUntil && new Date(activeSub.validUntil) > new Date() 
            ? new Date(activeSub.validUntil) 
            : new Date();
            
        const newExpiry = new Date(currentExpiry);
        newExpiry.setDate(newExpiry.getDate() + days);

        if (activeSub) {
            await platformDb.update(subscriptions).set({
                validUntil: newExpiry.toISOString(),
                updatedAt: new Date().toISOString()
            }).where(eq(subscriptions.id, activeSub.id));
        } else {
            await platformDb.insert(subscriptions).values({
                id: crypto.randomUUID(),
                tenantId: id,
                planId: 'plan-starter',
                status: 'ACTIVE',
                validUntil: newExpiry.toISOString(),
                updatedAt: new Date().toISOString()
            });
        }

        // Reactivate status if suspended
        if (tenantRecord.status === 'SUSPENDED') {
            await platformDb.update(tenants).set({
                status: 'ACTIVE',
                updatedAt: new Date().toISOString()
            }).where(eq(tenants.id, id));
        }

        return res.json({
            success: true,
            message: `Tenant subscription extended by ${days} days`
        });
    } catch (error: any) {
        return res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * @route   DELETE /api/v1/superadmin/tenants/:id
 * @desc    Permanently delete a tenant, their database, and their files
 */
router.delete('/tenants/:id', async (req, res) => {
    try {
        const { id } = req.params;
        
        const tenantRecord = await platformDb.query.tenants.findFirst({
            where: eq(tenants.id, id)
        });
        if (!tenantRecord) {
            return res.status(404).json({ success: false, error: 'Tenant not found' });
        }

        await TenantDeletionService.deleteTenant(id);

        return res.json({
            success: true,
            message: 'Tenant and all associated data deleted successfully'
        });
    } catch (error: any) {
        return res.status(500).json({ success: false, error: error.message });
    }
});

export default router;

