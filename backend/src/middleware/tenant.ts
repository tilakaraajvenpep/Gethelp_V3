import { Request, Response, NextFunction } from 'express';
import { platformDb } from '../db';
import { tenants, tenantDatabaseRegistry, subscriptions } from '../db/platform-schema';
import { connectionCacheManager } from '../db/connectionManager';
import { runWithTenantDb } from '../db/context';
import { eq, and, or } from 'drizzle-orm';
import logger from '../config/logger';
import { getRequestHost } from '../utils/request-host';

export interface TenantRequest extends Request {
    tenantId?: string;
    tenant?: any;
    db?: any;
}

const RESERVED_SUBDOMAINS = new Set([
    'www', 'api', 'admin', 'superadmin', 'app', 'mail', 'cdn', 'static', 'auth', 'localhost', 'platform'
]);

/**
 * Middleware to extract and validate tenant from request,
 * and scope the database connection pool using AsyncLocalStorage context.
 */
export const tenantMiddleware = async (
    req: TenantRequest,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        const host = getRequestHost(req);

        let tenant: any = null;

        // 1. Try Custom Domain Match
        if (host && !host.includes('localhost') && !host.includes('127.0.0.1')) {
            tenant = await platformDb.query.tenants.findFirst({
                where: eq(tenants.customDomain, host)
            });
        }

        // 2. Try Subdomain Match
        if (!tenant) {
            const hostParts = host.split('.');
            if (hostParts.length > 1) {
                const subdomain = hostParts[0];
                if (!RESERVED_SUBDOMAINS.has(subdomain)) {
                    tenant = await platformDb.query.tenants.findFirst({
                        where: eq(tenants.subdomain, subdomain)
                    });
                }
            }
        }

        // 3. Try Header Match (Fallback)
        if (!tenant) {
            const tenantIdOrSlug = (req.headers['x-tenant-id'] as string) || (req.headers['x-tenant-slug'] as string);
            if (tenantIdOrSlug) {
                tenant = await platformDb.query.tenants.findFirst({
                    where: or(
                        eq(tenants.id, tenantIdOrSlug.trim()),
                        eq(tenants.slug, tenantIdOrSlug.trim().toLowerCase()),
                        eq(tenants.subdomain, tenantIdOrSlug.trim().toLowerCase())
                    )
                });
            }
        }

        // Strict Rule: If no tenant is resolved, return 404
        if (!tenant) {
            res.status(404).json({
                success: false,
                error: 'Tenant not found',
            });
            return;
        }

        // Tenant Status Validation
        if (tenant.status === 'SUSPENDED') {
            res.status(403).json({
                success: false,
                error: 'Tenant account is suspended',
            });
            return;
        }

        if (tenant.status === 'MIGRATING') {
            res.status(503).json({
                success: false,
                error: 'Tenant database is being upgraded',
            });
            return;
        }

        if (tenant.status !== 'ACTIVE') {
            res.status(403).json({
                success: false,
                error: 'Tenant database is still provisioning',
            });
            return;
        }

        // Expiry check (validUntil)
        const activeSub = await platformDb.query.subscriptions.findFirst({
            where: and(
                eq(subscriptions.tenantId, tenant.id),
                eq(subscriptions.status, 'ACTIVE')
            )
        });

        if (activeSub && activeSub.validUntil && new Date(activeSub.validUntil) < new Date()) {
            res.status(403).json({
                success: false,
                error: 'Tenant license has expired',
            });
            return;
        }

        // Fetch database connection settings from the registry
        const registry = await platformDb.query.tenantDatabaseRegistry.findFirst({
            where: eq(tenantDatabaseRegistry.tenantId, tenant.id),
        });

        if (!registry) {
            res.status(500).json({
                success: false,
                error: 'Database settings registry lookup failed',
            });
            return;
        }

        // Resolve or establish connection pool client
        const tenantDb = await connectionCacheManager.getTenantDb(registry);
        req.db = tenantDb;
        req.tenant = tenant;
        req.tenantId = tenant.id;

        // Track concurrent active requests on this connection pool
        connectionCacheManager.incrementActiveRequest(tenant.id);

        // Decorate response finish/close event to decrement active request count
        const decrementCallback = () => {
            connectionCacheManager.decrementActiveRequest(tenant.id);
            res.removeListener('finish', decrementCallback);
            res.removeListener('close', decrementCallback);
        };
        res.on('finish', decrementCallback);
        res.on('close', decrementCallback);

        // Scope execution under AsyncLocalStorage
        runWithTenantDb(tenantDb, () => {
            next();
        });
    } catch (error) {
        logger.error('Tenant middleware error:', error);
        res.status(500).json({
            success: false,
            error: 'Failed to validate tenant',
        });
    }
};
