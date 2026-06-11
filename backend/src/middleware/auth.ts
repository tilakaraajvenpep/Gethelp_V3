import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, verifyCsrfToken, JwtPayload } from '../utils/jwt';
import logger from '../config/logger';
import { getRequestHost, isPlatformHost } from '../utils/request-host';

export interface AuthRequest extends Request {
    user?: JwtPayload;
    tenantId?: string;
}

/**
 * Middleware to authenticate JWT tokens from cookies
 */
export const authenticate = async (
    req: AuthRequest,
    res: Response,
    next: NextFunction
): Promise<void> => {
    try {
        // Prioritize Authorization: Bearer header over cookie (avoids port/cookie collision on localhost)
        let token;
        const authHeader = req.headers.authorization;
        if (authHeader?.startsWith('Bearer ')) {
            token = authHeader.slice(7);
        }
        if (!token) {
            // Determine expected token namespace based on request path and host/port
            const url = req.originalUrl || req.url || '';
            const rawHost = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
            
            const isAdminPath = url.includes('/api/v1/admin') || url.includes('/api/v1/superadmin');
            const isAdminHost = rawHost.includes('admin') || rawHost.endsWith(':3001');
            const isTechPath = url.includes('/api/v1/technicians');
            const isTechHost = rawHost.includes('technician') || rawHost.endsWith(':3003');

            if (isAdminPath || (url.includes('/api/v1/auth/') && isAdminHost)) {
                token = req.cookies?.gh_admin_access_token || req.cookies?.gh_tech_access_token || req.cookies?.gh_access_token;
            } else if (isTechPath || (url.includes('/api/v1/auth/') && isTechHost)) {
                token = req.cookies?.gh_tech_access_token || req.cookies?.gh_access_token || req.cookies?.gh_admin_access_token;
            } else {
                token = req.cookies?.gh_access_token || req.cookies?.gh_tech_access_token || req.cookies?.gh_admin_access_token;
            }
        }
        
        const tokenSource = authHeader?.startsWith('Bearer ') 
            ? 'header' 
            : (token === req.cookies?.gh_admin_access_token 
                ? 'gh_admin_access_token cookie' 
                : (token === req.cookies?.gh_tech_access_token 
                    ? 'gh_tech_access_token cookie' 
                    : (token === req.cookies?.gh_access_token ? 'gh_access_token cookie' : 'none')));

        logger.info(`[Auth Middleware] URL: ${req.originalUrl || req.url}, Host: ${req.headers.host}, X-Forwarded-Host: ${req.headers['x-forwarded-host']}, Cookies: ${JSON.stringify(req.cookies)}, authHeader: ${authHeader ? 'present' : 'absent'}, resolvedTokenSource: ${tokenSource}, TenantID: ${req.tenantId}`);

        if (!token) {
            logger.warn(`[Auth Middleware] No token resolved for URL: ${req.originalUrl || req.url}`);
            res.status(401).json({
                success: false,
                error: 'No token provided',
            });
            return;
        }

        try {
            const decoded = verifyAccessToken(token);
            logger.info(`[Auth Middleware] Token verified. UserID: ${decoded.userId}, Role: ${decoded.role}, TenantID: ${decoded.tenantId}`);

            // Validate token type claim
            if (decoded.tokenType !== 'access') {
                res.status(401).json({
                    success: false,
                    error: 'Invalid token type',
                });
                return;
            }

            // Validate Super Admin platform hostname requirement
            const host = getRequestHost(req);
            if (decoded.role === 'SUPER_ADMIN') {
                if (!isPlatformHost(host)) {
                    res.status(401).json({
                        success: false,
                        error: 'Unauthorized: Super Admin access restricted to platform hostnames',
                    });
                    return;
                }
            } else {
                // Non-super admin tenant validation
                if (req.tenantId && decoded.tenantId !== req.tenantId) {
                    res.status(401).json({
                        success: false,
                        error: 'Session does not belong to this tenant.',
                    });
                    return;
                }
            }

            req.user = decoded;
            next();
        } catch (error) {
            logger.error('Token verification failed:', error);
            res.status(401).json({
                success: false,
                error: 'Invalid or expired token',
            });
        }
    } catch (error) {
        logger.error('Authentication error:', error);
        res.status(500).json({
            success: false,
            error: 'Authentication failed',
        });
    }
};

/**
 * Middleware to check if user has required role
 */
export const authorize = (...roles: string[]) => {
    return (req: AuthRequest, res: Response, next: NextFunction): void => {
        if (!req.user) {
            res.status(401).json({
                success: false,
                error: 'Unauthorized',
            });
            return;
        }

        if (!roles.includes(req.user.role)) {
            res.status(403).json({
                success: false,
                error: 'Forbidden: Insufficient permissions',
            });
            return;
        }

        next();
    };
};

/**
 * Middleware to authenticate API key (for WhatsApp bot)
 */
export const authenticateApiKey = (req: Request, res: Response, next: NextFunction): void => {
    const apiKey = req.headers['x-api-key'] as string;

    if (!apiKey) {
        res.status(401).json({
            success: false,
            error: 'API key required',
        });
        return;
    }

    if (!apiKey.startsWith('sk_')) {
        res.status(401).json({
            success: false,
            error: 'Invalid API key',
        });
        return;
    }

    next();
};

/**
 * Middleware to validate CSRF tokens for state-changing requests
 */
export const validateCsrf = (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
        return next();
    }

    const path = req.originalUrl || req.path || '';
    if (
        path.includes('/login') ||
        path.includes('/register') ||
        path.endsWith('/auth/refresh') ||
        path.endsWith('/auth/csrf-token')
    ) {
        return next();
    }

    // Prioritize Authorization: Bearer header over cookie (avoids port/cookie collision on localhost)
    let token;
    const authHeader = req.headers.authorization;
    if (authHeader?.startsWith('Bearer ')) {
        token = authHeader.slice(7);
    }
    if (!token) {
        const url = req.originalUrl || req.url || '';
        const rawHost = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
        const isAdminPath = url.includes('/api/v1/admin') || url.includes('/api/v1/superadmin');
        const isAdminHost = rawHost.includes('admin') || rawHost.endsWith(':3001');
        const isTechPath = url.includes('/api/v1/technicians');
        const isTechHost = rawHost.includes('technician') || rawHost.endsWith(':3003');

        if (isAdminPath || (url.includes('/api/v1/auth/') && isAdminHost)) {
            token = req.cookies?.gh_admin_access_token || req.cookies?.gh_tech_access_token || req.cookies?.gh_access_token;
        } else if (isTechPath || (url.includes('/api/v1/auth/') && isTechHost)) {
            token = req.cookies?.gh_tech_access_token || req.cookies?.gh_access_token || req.cookies?.gh_admin_access_token;
        } else {
            token = req.cookies?.gh_access_token || req.cookies?.gh_tech_access_token || req.cookies?.gh_admin_access_token;
        }
    }

    if (!token) {
        // If there's no auth token, there's no session to hijack, so we skip CSRF check
        return next();
    }

    let decoded;
    try {
        decoded = verifyAccessToken(token);
    } catch (error) {
        // If access token is invalid or expired, proceed and let authenticate middleware handle 401 later
        return next();
    }

    const csrfToken = req.headers['x-csrf-token'] as string;
    if (!csrfToken) {
        res.status(403).json({
            success: false,
            error: 'CSRF token missing',
        });
        return;
    }

    try {
        const decodedCsrf = verifyCsrfToken(csrfToken);

        if (decodedCsrf.sessionId !== decoded.sessionId || decodedCsrf.userId !== decoded.userId) {
            res.status(403).json({
                success: false,
                error: 'Invalid CSRF token: Session or User mismatch',
            });
            return;
        }
    } catch (error) {
        res.status(403).json({
            success: false,
            error: 'Invalid CSRF token signature',
        });
        return;
    }

    next();
};

