import { Router, Response } from 'express';
import { body } from 'express-validator';
import crypto from 'crypto';
import { validate } from '../middleware/validator';
import { hashPassword } from '../utils/crypto';
import { generateAccessToken, generateRefreshToken, generateCsrfToken, verifyRefreshToken } from '../utils/jwt';
import { db, platformDb } from '../db';
import { users as userTable, tenants as tenantTable, userSessions } from '../db/platform-schema';
import { 
    customer as customerTable, 
    technician as technicianTable, 
    technicianAvailability as technicianAvailabilityTable 
} from '../db/schema';
import { eq, and, or, isNull, sql } from 'drizzle-orm';
import { comparePassword } from '../utils/crypto';
import { tenantMiddleware, TenantRequest } from '../middleware/tenant';
import { getRequestHost, isPlatformHost } from '../utils/request-host';
import { authenticate } from '../middleware/auth';

const router = Router();

const isProd = process.env.NODE_ENV === 'production';
const cookieOptions = {
    httpOnly: true,
    secure: isProd,
    sameSite: 'lax' as const,
    path: '/'
};

export const clearAuthCookies = (res: Response): void => {
    const isProd = process.env.NODE_ENV === 'production';
    const clearOptions = {
        httpOnly: true,
        secure: isProd,
        sameSite: 'lax' as const,
        path: '/'
    };
    // Clear customer, technician, and admin-namespaced cookie sets
    res.clearCookie('gh_access_token', clearOptions);
    res.clearCookie('gh_refresh_token', clearOptions);
    res.clearCookie('gh_tech_access_token', clearOptions);
    res.clearCookie('gh_tech_refresh_token', clearOptions);
    res.clearCookie('gh_admin_access_token', clearOptions);
    res.clearCookie('gh_admin_refresh_token', clearOptions);
};

export const revokeSession = async (sessionId: string, reason: string): Promise<void> => {
    await platformDb.update(userSessions)
        .set({ revokedAt: new Date().toISOString(), revokedReason: reason })
        .where(eq(userSessions.id, sessionId));
};

export const invalidateUserSessions = async (userId: string): Promise<void> => {
    await platformDb.execute(sql`
        UPDATE "UserSession" 
        SET "revokedAt" = NOW(), "revokedReason" = 'PASSWORD_CHANGE' 
        WHERE "userId" = ${userId} AND "revokedAt" IS NULL
    `);
};

const parseDeviceName = (userAgentStr: string): string => {
    if (!userAgentStr) return 'Unknown Device';
    if (userAgentStr.includes('Mobi')) {
        if (userAgentStr.includes('iPhone')) return 'iPhone';
        if (userAgentStr.includes('iPad')) return 'iPad';
        if (userAgentStr.includes('Android')) return 'Android Mobile';
        return 'Mobile Device';
    }
    if (userAgentStr.includes('Windows')) return 'Windows PC';
    if (userAgentStr.includes('Macintosh')) return 'Mac';
    if (userAgentStr.includes('Linux')) return 'Linux PC';
    return 'Desktop PC';
};

const isAreaAllowed = (cityOrLocation: string, tenant: any): { allowed: boolean; allowedListStr: string } => {
    const normalizedInput = (cityOrLocation || '').trim().toLowerCase();
    
    if (tenant.serviceAreas && Array.isArray(tenant.serviceAreas) && tenant.serviceAreas.length > 0) {
        const allowedAreas = tenant.serviceAreas.map((area: string) => area.trim().toLowerCase());
        const isAllowed = allowedAreas.includes(normalizedInput);
        return {
            allowed: isAllowed,
            allowedListStr: tenant.serviceAreas.join(', ')
        };
    }
    
    const normalizedLocation = (tenant.serviceLocation || '').trim().toLowerCase();
    const isAllowed = normalizedInput === normalizedLocation;
    return {
        allowed: isAllowed,
        allowedListStr: tenant.serviceLocation || ''
    };
};

export const createSessionAndSetCookies = async (
    res: Response,
    req: any,
    userId: string,
    tenantId: string,
    role: string,
    email: string
): Promise<{ csrfToken: string; accessToken: string; refreshToken: string }> => {
    const sessionId = crypto.randomUUID();
    const currentRefreshId = crypto.randomUUID();
    const sessionVersion = 1;

    const sessionExpiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(); // 30 days

    const userAgent = req.headers['user-agent'] || '';
    const deviceName = parseDeviceName(userAgent);
    const ipAddress = req.ip || req.socket.remoteAddress || '';

    // Save session in database
    await platformDb.insert(userSessions).values({
        id: sessionId,
        userId,
        tenantId: tenantId || null,
        role,
        currentRefreshId,
        sessionVersion,
        sessionExpiresAt,
        userAgent,
        deviceName,
        ipAddress,
        createdAt: new Date().toISOString(),
        lastUsedAt: new Date().toISOString()
    });

    const accessToken = generateAccessToken({
        userId,
        tenantId: tenantId || '',
        role,
        email,
        sessionId,
        sessionVersion,
        tokenType: 'access'
    });

    const refreshToken = generateRefreshToken({
        userId,
        tenantId: tenantId || '',
        role,
        email,
        sessionId,
        refreshId: currentRefreshId,
        sessionVersion,
        tokenType: 'refresh'
    });

    // Use namespaced cookie names for admin and technician roles to prevent collision with customer cookies
    // when multiple dashboards run on the same host (e.g. gog.localhost:3002 vs gog.localhost:3003)
    const isAdminRole = ['ADMIN', 'SUPER_ADMIN', 'MANAGER'].includes(role);
    const isTechRole = role === 'TECHNICIAN';
    const accessCookieName  = isAdminRole ? 'gh_admin_access_token'  : (isTechRole ? 'gh_tech_access_token' : 'gh_access_token');
    const refreshCookieName = isAdminRole ? 'gh_admin_refresh_token' : (isTechRole ? 'gh_tech_refresh_token' : 'gh_refresh_token');

    res.cookie(accessCookieName, accessToken, {
        ...cookieOptions,
        maxAge: 15 * 60 * 1000 // 15 mins
    });

    res.cookie(refreshCookieName, refreshToken, {
        ...cookieOptions,
        maxAge: 30 * 24 * 60 * 60 * 1000 // 30 days
    });

    const csrfToken = generateCsrfToken({
        userId,
        tenantId: tenantId || '',
        sessionId
    });

    return { csrfToken, accessToken, refreshToken };
};

const refreshRateLimitStore = new Map<string, { count: number; resetAt: number }>();

const isRefreshRateLimited = (sessionId: string): boolean => {
    const now = Date.now();
    const record = refreshRateLimitStore.get(sessionId);

    if (!record || now > record.resetAt) {
        refreshRateLimitStore.set(sessionId, {
            count: 1,
            resetAt: now + 60 * 1000 // 1 minute
        });
        return false;
    }

    record.count += 1;
    if (record.count > 10) {
        return true;
    }
    return false;
};


/**
 * @route   POST /api/v1/auth/login
 * @desc    Admin login
 * @access  Public
 */
router.post(
    '/login',
    validate([
        body('email').isEmail().withMessage('Valid email required'),
        body('password').notEmpty().withMessage('Password required'),
    ]),
    async (req, res) => {
        try {
            const { email, password } = req.body;

            const users = await platformDb.select({
                id: userTable.id,
                tenantId: userTable.tenantId,
                email: userTable.email,
                passwordHash: userTable.passwordHash,
                firstName: userTable.firstName,
                lastName: userTable.lastName,
                role: userTable.role,
                isActive: userTable.isActive,
                createdAt: userTable.createdAt,
                updatedAt: userTable.updatedAt,
                tenant: {
                    id: tenantTable.id,
                    name: tenantTable.name,
                    slug: tenantTable.slug,
                    subdomain: tenantTable.subdomain,
                    customDomain: tenantTable.customDomain,
                    status: tenantTable.status
                }
            })
            .from(userTable)
            .leftJoin(tenantTable, eq(userTable.tenantId, tenantTable.id))
            .where(and(
                eq(userTable.email, email),
                eq(userTable.isActive, true),
                or(
                    eq(tenantTable.status, 'ACTIVE'),
                    eq(userTable.role, 'SUPER_ADMIN')
                )
            ))
            .limit(1);

            const user = users[0] ? {
                ...users[0],
                tenant: users[0].tenant
            } : null;

            if (!user || (user.tenant?.status !== 'ACTIVE' && user.role !== 'SUPER_ADMIN')) {
                res.status(401).json({
                    success: false,
                    error: 'Invalid credentials or tenant inactive',
                });
                return;
            }

            // Secure subdomain and custom domain validation
            const rawHost = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
            const host = rawHost.split(',')[0].trim().toLowerCase().split(':')[0];

            let hostTenant = null;
            if (host && !host.includes('localhost') && !host.includes('127.0.0.1')) {
                hostTenant = await platformDb.query.tenants.findFirst({
                    where: eq(tenantTable.customDomain, host)
                });
            }

            let resolvedSubdomain = '';
            const RESERVED_SUBDOMAINS = new Set([
                'www', 'api', 'admin', 'superadmin', 'app', 'mail', 'cdn', 'static', 'auth', 'localhost', 'platform'
            ]);
            const hostParts = host.split('.');
            if (!hostTenant && hostParts.length > 1) {
                const sub = hostParts[0];
                if (!RESERVED_SUBDOMAINS.has(sub)) {
                    resolvedSubdomain = sub;
                }
            }

            const isPlatformDomain = !hostTenant && !resolvedSubdomain;

            if (user.role === 'SUPER_ADMIN') {
                if (!isPlatformDomain) {
                    res.status(401).json({
                        success: false,
                        error: 'Super Admin users can only authenticate on the platform domain.',
                    });
                    return;
                }
            } else {
                if (isPlatformDomain) {
                    const tenantSubdomain = user.tenant?.subdomain || user.tenant?.slug || '';
                    const customDomain = user.tenant?.customDomain;
                    
                    let redirectUrl = '';
                    const isLocal = rawHost.includes('localhost') || rawHost.includes('127.0.0.1') || !!(req.headers.referer && (req.headers.referer.includes('localhost') || req.headers.referer.includes('127.0.0.1')));
                    if (isLocal) {
                        let clientPort = '3001';
                        const referer = req.headers.referer;
                        if (referer) {
                            try {
                                const refererUrl = new URL(referer);
                                if (refererUrl.port) {
                                    clientPort = refererUrl.port;
                                }
                            } catch (_) {}
                        } else {
                            const port = rawHost.split(':')[1];
                            if (port && port !== '3000') {
                                clientPort = port;
                            }
                        }
                        redirectUrl = `http://${tenantSubdomain}.localhost:${clientPort}/login`;
                    } else if (customDomain) {
                        redirectUrl = `https://${customDomain}/login`;
                    } else {
                        redirectUrl = `https://${tenantSubdomain}.gethelp.com/login`;
                    }

                    res.status(401).json({
                        success: false,
                        error: 'Tenant users must authenticate on their respective company subdomains or custom domains.',
                        redirectTo: redirectUrl
                    });
                    return;
                }

                if (hostTenant) {
                    if (user.tenantId !== hostTenant.id) {
                        res.status(401).json({
                            success: false,
                            error: 'This account does not belong to this custom domain.',
                        });
                        return;
                    }
                } else {
                    const userTenantSubdomain = user.tenant?.subdomain || user.tenant?.slug || '';
                    if (userTenantSubdomain !== resolvedSubdomain) {
                        res.status(401).json({
                            success: false,
                            error: 'This account does not belong to this company subdomain.',
                        });
                        return;
                    }
                }
            }

            const isValidPassword = await comparePassword(password, user.passwordHash);

            if (!isValidPassword) {
                res.status(401).json({
                    success: false,
                    error: 'Invalid credentials',
                });
                return;
            }

            const { csrfToken, accessToken, refreshToken } = await createSessionAndSetCookies(
                res,
                req,
                user.id,
                user.tenantId || '',
                user.role,
                user.email
            );

            await platformDb.update(userTable).set({
                updatedAt: new Date().toISOString()
            }).where(eq(userTable.id, user.id));

            res.json({
                success: true,
                data: {
                    user: {
                        id: user.id,
                        email: user.email,
                        firstName: user.firstName,
                        lastName: user.lastName,
                        role: user.role,
                        tenantId: user.tenantId,
                        tenantSlug: user.tenant?.subdomain || user.tenant?.slug,
                    },
                    csrfToken,
                    accessToken,
                    refreshToken,
                },
            });
        } catch (error: any) {
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }
);

/**
 * @route   POST /api/v1/auth/customer/send-otp
 * @desc    Send OTP to customer phone for login
 * @access  Public
 */
router.post(
    '/customer/send-otp',
    tenantMiddleware,
    validate([
        body('phone').matches(/^\+?[1-9]\d{1,14}$/).withMessage('Valid phone number required'),
    ]),
    async (req: TenantRequest, res) => {
        try {
            const { phone } = req.body;

            // Find or create customer
            let customer = await db.query.customer.findFirst({
                where: eq(customerTable.phone, phone),
            });

            if (customer && customer.isBlocked) {
                res.status(403).json({
                    success: false,
                    error: 'Your account has been suspended/blocked. Please contact customer support.',
                });
                return;
            }

            if (!customer) {
                // Create new customer with minimal info
                const whatsappNumber = phone.startsWith('+') ? phone : `+91${phone}`;
                const newCustomerId = crypto.randomUUID();
                const [newCustomer] = await db.insert(customerTable).values({
                    id: newCustomerId,
                    firstName: 'Customer',
                    phone,
                    whatsappNumber,
                    updatedAt: new Date().toISOString()
                }).returning();
                customer = newCustomer;
            }

            // Generate OTP (reuse OTP service logic)
            const otp = Math.floor(100000 + Math.random() * 900000).toString();

            // Update to keep updatedAt in sync
            await db.update(customerTable).set({
                updatedAt: new Date().toISOString()
            }).where(eq(customerTable.id, customer.id));

            // TODO: Send OTP via SMS/WhatsApp
            console.log(`[Customer OTP] Phone: ${phone}, OTP: ${otp}`);

            res.json({
                success: true,
                message: 'OTP sent successfully',
                data: {
                    customerId: customer.id,
                    // Include OTP in response for development
                    otp: process.env.NODE_ENV === 'development' ? otp : undefined,
                },
            });
        } catch (error: any) {
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }
);

/**
 * @route   POST /api/v1/auth/customer/verify-otp
 * @desc    Verify OTP and login customer
 * @access  Public
 */
router.post(
    '/customer/verify-otp',
    tenantMiddleware,
    validate([
        body('phone').matches(/^\+?[1-9]\d{1,14}$/).withMessage('Valid phone number required'),
        body('otp').isLength({ min: 6, max: 6 }).withMessage('Valid 6-digit OTP required'),
    ]),
    async (req: TenantRequest, res) => {
        try {
            const { phone, otp } = req.body;

            const customer = await db.query.customer.findFirst({
                where: eq(customerTable.phone, phone),
            });

            if (!customer) {
                res.status(401).json({
                    success: false,
                    error: 'Invalid credentials',
                });
                return;
            }

            if (customer.isBlocked) {
                res.status(403).json({
                    success: false,
                    error: 'Your account has been suspended/blocked. Please contact customer support.',
                });
                return;
            }

            // For MVP, accept any 6-digit OTP in development
            // In production, verify against stored hash
            if (process.env.NODE_ENV !== 'development' && otp !== '123456') {
                res.status(401).json({
                    success: false,
                    error: 'Invalid OTP',
                });
                return;
            }

            const { csrfToken, accessToken, refreshToken } = await createSessionAndSetCookies(
                res,
                req,
                customer.id,
                req.tenantId!,
                'CUSTOMER',
                customer.email || customer.phone
            );

            res.json({
                success: true,
                data: {
                    customer: {
                        id: customer.id,
                        firstName: customer.firstName,
                        lastName: customer.lastName,
                        phone: customer.phone,
                        email: customer.email,
                    },
                    csrfToken,
                    accessToken,
                    refreshToken,
                },
            });
        } catch (error: any) {
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }
);

/**
 * @route   POST /api/v1/auth/technician/login
 * @desc    Technician login with email and password
 * @access  Public
 */
router.post(
    '/technician/login',
    tenantMiddleware,
    validate([
        body('email').isEmail().withMessage('Valid email required'),
        body('password').notEmpty().withMessage('Password required'),
    ]),
    async (req: TenantRequest, res) => {
        try {
            const { email, password } = req.body;

            const technician = await db.query.technician.findFirst({
                where: and(
                    eq(technicianTable.email, email),
                    eq(technicianTable.status, 'ACTIVE')
                ),
            });

            if (!technician) {
                res.status(401).json({
                    success: false,
                    error: 'Invalid credentials',
                });
                return;
            }

            // For MVP, use a simple password check
            // In production, technicians should have passwordHash field
            // For now, accept default password 'tech123'
            if (password !== 'tech123') {
                res.status(401).json({
                    success: false,
                    error: 'Invalid credentials',
                });
                return;
            }

            const { csrfToken, accessToken, refreshToken } = await createSessionAndSetCookies(
                res,
                req,
                technician.id,
                req.tenantId!,
                'TECHNICIAN',
                technician.email || technician.phone
            );

            res.json({
                success: true,
                data: {
                    technician: {
                        ...technician,
                        tenant: req.tenant
                    },
                    csrfToken,
                    accessToken,
                    refreshToken,
                },
            });
        } catch (error: any) {
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }
);

/**
 * @route   POST /api/v1/auth/technician/login-simple
 * @desc    Technician login with phone number AND email
 * @access  Public
 */
router.post(
    '/technician/login-simple',
    tenantMiddleware,
    validate([
        body('phone').notEmpty().withMessage('Phone number required'),
        body('email').isEmail().withMessage('Valid email required'),
    ]),
    async (req: TenantRequest, res) => {
        try {
            const { phone, email } = req.body;

            const technician = await db.query.technician.findFirst({
                where: and(
                    eq(technicianTable.phone, phone),
                    eq(technicianTable.email, email),
                    eq(technicianTable.status, 'ACTIVE')
                ),
            });

            if (!technician) {
                res.status(401).json({
                    success: false,
                    error: 'Technician not found with these credentials or is inactive',
                });
                return;
            }

            const { csrfToken, accessToken, refreshToken } = await createSessionAndSetCookies(
                res,
                req,
                technician.id,
                req.tenantId!,
                'TECHNICIAN',
                technician.email || technician.phone
            );

            res.json({
                success: true,
                data: {
                    technician: {
                        ...technician,
                        tenant: req.tenant
                    },
                    csrfToken,
                    accessToken,
                    refreshToken,
                },
            });
        } catch (error: any) {
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }
);

/**
 * @route   POST /api/v1/auth/superadmin/login
 * @desc    Super Admin login
 * @access  Public
 */
router.post(
    '/superadmin/login',
    validate([
        body('email').isEmail().withMessage('Valid email required'),
        body('password').notEmpty().withMessage('Password required'),
    ]),
    async (req, res) => {
        try {
            const host = getRequestHost(req);
            if (!isPlatformHost(host)) {
                return res.status(401).json({
                    success: false,
                    error: 'Super Admin users can only authenticate on the platform domain.',
                });
            }

            const { email, password } = req.body;

            const user = await platformDb.query.users.findFirst({
                where: and(
                    eq(userTable.email, email),
                    eq(userTable.isActive, true),
                    eq(userTable.role, 'SUPER_ADMIN')
                ),
            });

            if (!user) {
                return res.status(401).json({ success: false, error: 'Invalid credentials' });
            }

            const isValidPassword = await comparePassword(password, user.passwordHash);
            if (!isValidPassword) {
                return res.status(401).json({ success: false, error: 'Invalid credentials' });
            }

            const { csrfToken, accessToken, refreshToken } = await createSessionAndSetCookies(
                res,
                req,
                user.id,
                user.tenantId || '',
                user.role,
                user.email
            );

            await platformDb.update(userTable).set({
                updatedAt: new Date().toISOString()
            }).where(eq(userTable.id, user.id));

            return res.json({
                success: true,
                data: {
                    user: {
                        id: user.id,
                        email: user.email,
                        firstName: user.firstName,
                        lastName: user.lastName,
                        role: user.role,
                        tenantId: user.tenantId,
                    },
                    csrfToken,
                    accessToken,
                    refreshToken,
                },
            });
        } catch (error: any) {
            return res.status(500).json({ success: false, error: error.message });
        }
    }
);

/**
 * @route   POST /api/v1/auth/customer/register
 * @desc    Customer register with email
 * @access  Public
 */
router.post(
    '/customer/register',
    tenantMiddleware,
    validate([
        body('email').optional({ checkFalsy: true }).isEmail().withMessage('Valid email required'),
        body('firstName').notEmpty().withMessage('First name required'),
        body('phone').notEmpty().withMessage('Phone required'),
        body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
        body('whatsappNumber').optional({ checkFalsy: true }).isString().withMessage('WhatsApp number must be a string'),
    ]),
    async (req: TenantRequest, res) => {
        try {
            const { email, firstName, lastName, phone, password, city, whatsappNumber } = req.body;

            // Fetch tenant settings to verify serviceLocation
            const tenant = await db.query.tenant.findFirst();

            if (!tenant) {
                return res.status(404).json({ success: false, error: 'Tenant settings not found' });
            }

            // Enforce city check
            const { allowed, allowedListStr } = isAreaAllowed(city, tenant);

            if (!allowedListStr) {
                return res.status(400).json({
                    success: false,
                    error: `Registration rejected. Company "${tenant.name}" has not defined its service location yet. Please contact the administrator.`
                });
            }

            if (!allowed) {
                const operateMsg = tenant.serviceAreas && tenant.serviceAreas.length > 0
                    ? `We currently operate in: ${allowedListStr}.`
                    : `We only operate in "${tenant.serviceLocation}".`;
                return res.status(400).json({
                    success: false,
                    error: `Registration rejected. Services are not available in your location ("${city}"). ${operateMsg}`
                });
            }

            if (email && email.trim() !== '') {
                const existingCustomer = await db.query.customer.findFirst({
                    where: eq(customerTable.email, email)
                });

                if (existingCustomer) {
                    return res.status(400).json({ success: false, error: 'Email already registered' });
                }
            }

            const existingCustomerPhone = await db.query.customer.findFirst({
                where: eq(customerTable.phone, phone)
            });

            if (existingCustomerPhone) {
                return res.status(400).json({ success: false, error: 'Phone number already registered' });
            }

            const passwordHash = await hashPassword(password);
            
            const newCustomerId = crypto.randomUUID();
            const [newCustomer] = await db.insert(customerTable).values({
                id: newCustomerId,
                email: email || null,
                firstName,
                lastName: lastName || null,
                phone,
                city: city || null,
                whatsappNumber: whatsappNumber || (phone.startsWith('+') ? phone : `+91${phone}`),
                passwordHash,
                updatedAt: new Date().toISOString()
            }).returning();

            const { csrfToken, accessToken, refreshToken } = await createSessionAndSetCookies(
                res,
                req,
                newCustomer.id,
                req.tenantId!,
                'CUSTOMER',
                newCustomer.email || newCustomer.phone
            );

            return res.status(201).json({
                success: true,
                data: {
                    customer: {
                        id: newCustomer.id,
                        firstName: newCustomer.firstName,
                        lastName: newCustomer.lastName,
                        email: newCustomer.email,
                        phone: newCustomer.phone,
                        tenantId: req.tenantId!
                    },
                    csrfToken,
                    accessToken,
                    refreshToken,
                }
            });
        } catch (error: any) {
            return res.status(500).json({ success: false, error: error.message });
        }
    }
);

/**
 * @route   POST /api/v1/auth/customer/login-email
 * @desc    Customer login with email
 * @access  Public
 */
router.post(
    '/customer/login-email',
    tenantMiddleware,
    validate([
        body('email').isEmail().withMessage('Valid email required'),
        body('password').notEmpty().withMessage('Password required'),
    ]),
    async (req: TenantRequest, res) => {
        try {
            const { email, password, city } = req.body;

            const customer = await db.query.customer.findFirst({
                where: eq(customerTable.email, email),
            });

            const tenant = await db.query.tenant.findFirst();

            if (!customer || !customer.passwordHash || !tenant) {
                return res.status(401).json({ success: false, error: 'Invalid credentials' });
            }

            // Enforce city check
            const { allowed, allowedListStr } = isAreaAllowed(city, tenant);

            if (!allowedListStr) {
                return res.status(400).json({
                    success: false,
                    error: `Login rejected. Company has not defined its service location yet. Please contact the administrator.`
                });
            }

            if (!allowed) {
                const operateMsg = tenant.serviceAreas && tenant.serviceAreas.length > 0
                    ? `We currently operate in: ${allowedListStr}.`
                    : `We only operate in "${tenant.serviceLocation}".`;
                return res.status(400).json({
                    success: false,
                    error: `Login rejected. Services are not available in your location ("${city}"). ${operateMsg}`
                });
            }

            if (customer.isBlocked) {
                return res.status(403).json({
                    success: false,
                    error: 'Your account has been suspended/blocked. Please contact customer support.'
                });
            }

            const isValidPassword = await comparePassword(password, customer.passwordHash);
            if (!isValidPassword) {
                return res.status(401).json({ success: false, error: 'Invalid credentials' });
            }

            const { csrfToken, accessToken, refreshToken } = await createSessionAndSetCookies(
                res,
                req,
                customer.id,
                req.tenantId!,
                'CUSTOMER',
                customer.email || customer.phone
            );

            return res.json({
                success: true,
                data: {
                    customer: {
                        id: customer.id,
                        firstName: customer.firstName,
                        lastName: customer.lastName,
                        email: customer.email,
                        phone: customer.phone,
                        tenantId: req.tenantId!
                    },
                    csrfToken,
                    accessToken,
                    refreshToken,
                }
            });
        } catch (error: any) {
            return res.status(500).json({ success: false, error: error.message });
        }
    }
);

/**
 * @route   POST /api/v1/auth/technician/register
 * @desc    Technician self-registration under a specific tenant slug
 * @access  Public
 */
router.post(
    '/technician/register',
    tenantMiddleware,
    validate([
        body('tenantSlug').notEmpty().withMessage('Company slug is required'),
        body('firstName').notEmpty().withMessage('First name is required'),
        body('lastName').notEmpty().withMessage('Last name is required'),
        body('phone').notEmpty().withMessage('Phone number is required'),
        body('email').isEmail().withMessage('Valid email required'),
        body('location').notEmpty().withMessage('Service location is required'),
    ]),
    async (req: TenantRequest, res) => {
        try {
            const { firstName, lastName, phone, email, location } = req.body;

            const tenantSettings = await db.query.tenant.findFirst();

            if (!tenantSettings) {
                res.status(404).json({
                    success: false,
                    error: `Tenant settings not found.`,
                });
                return;
            }

            // Verify if the technician's location matches the tenant's serviceLocation
            const { allowed, allowedListStr } = isAreaAllowed(location, tenantSettings);

            if (!allowedListStr) {
                res.status(400).json({
                    success: false,
                    error: `Registration rejected. Company has not defined its service location yet. Please contact the administrator.`,
                });
                return;
            }

            if (!allowed) {
                const operateMsg = tenantSettings.serviceAreas && tenantSettings.serviceAreas.length > 0
                    ? `designated service areas: "${allowedListStr}"`
                    : `designated service location: "${tenantSettings.serviceLocation}"`;
                res.status(400).json({
                    success: false,
                    error: `Registration rejected. Your location "${location}" does not match the company's ${operateMsg}.`,
                });
                return;
            }

            if (!tenantSettings.isActive) {
                res.status(400).json({
                    success: false,
                    error: `Company "${tenantSettings.name}" is inactive.`,
                });
                return;
            }

            // Check if technician already exists for this tenant
            const existingTech = await db.query.technician.findFirst({
                where: or(
                    eq(technicianTable.phone, phone),
                    eq(technicianTable.email, email)
                )
            });

            if (existingTech) {
                res.status(400).json({
                    success: false,
                    error: 'A technician with this phone number or email is already registered under this company.',
                });
                return;
            }

            // Create technician
            const newTechId = crypto.randomUUID();
            const [technician] = await db.insert(technicianTable).values({
                id: newTechId,
                firstName,
                lastName,
                phone,
                email,
                whatsappNumber: phone,
                status: 'ACTIVE', // Active by default for instant onboarding in dev
                isAvailable: true,
                isVerified: true,
                updatedAt: new Date().toISOString()
            }).returning();

            // Create default availability (Mon-Sun, 08:00 - 20:00)
            const days = [0, 1, 2, 3, 4, 5, 6];
            await db.insert(technicianAvailabilityTable).values(
                days.map(day => ({
                    id: crypto.randomUUID(),
                    technicianId: technician.id,
                    dayOfWeek: day,
                    startTime: '08:00',
                    endTime: '20:00',
                    isActive: true,
                    updatedAt: new Date().toISOString()
                }))
            );

            // Generate tokens so they are logged in immediately upon registration!
            const { csrfToken, accessToken, refreshToken } = await createSessionAndSetCookies(
                res,
                req,
                technician.id,
                req.tenantId!,
                'TECHNICIAN',
                technician.email || technician.phone
            );

            res.status(201).json({
                success: true,
                message: 'Technician registered successfully!',
                data: {
                    technician: {
                        ...technician,
                        tenant: req.tenant
                    },
                    csrfToken,
                    accessToken,
                    refreshToken,
                }
            });
        } catch (error: any) {
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }
);

/**
 * @route   POST /api/v1/auth/logout
 * @desc    Logout user, revoke current session
 * @access  Private
 */
router.post('/logout', authenticate, async (req: any, res) => {
    try {
        const userPayload = req.user;
        if (!userPayload) {
            return res.status(401).json({ success: false, error: 'Unauthorized' });
        }
        await revokeSession(userPayload.sessionId, 'USER_LOGOUT');
        clearAuthCookies(res);
        return res.json({ success: true, message: 'Logged out successfully' });
    } catch (error: any) {
        return res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * @route   POST /api/v1/auth/logout-all
 * @desc    Logout from all devices / sessions
 * @access  Private
 */
router.post('/logout-all', authenticate, async (req: any, res) => {
    try {
        const userPayload = req.user;
        if (!userPayload) {
            return res.status(401).json({ success: false, error: 'Unauthorized' });
        }

        if (userPayload.role === 'SUPER_ADMIN') {
            await platformDb.update(userSessions)
                .set({ revokedAt: new Date().toISOString(), revokedReason: 'SUPER_LOGOUT_ALL' })
                .where(and(
                    eq(userSessions.userId, userPayload.userId),
                    isNull(userSessions.revokedAt)
                ));
        } else {
            await platformDb.update(userSessions)
                .set({ revokedAt: new Date().toISOString(), revokedReason: 'LOGOUT_ALL' })
                .where(and(
                    eq(userSessions.userId, userPayload.userId),
                    eq(userSessions.tenantId, userPayload.tenantId),
                    isNull(userSessions.revokedAt)
                ));
        }

        clearAuthCookies(res);
        return res.json({ success: true, message: 'Logged out from all devices successfully' });
    } catch (error: any) {
        return res.status(500).json({ success: false, error: error.message });
    }
});

const parseDbTimestamp = (str: string | null): number => {
    if (!str) return 0;
    if (str.includes('Z') || str.includes('+') || (str.includes('T') && !str.includes(' '))) {
        return new Date(str).getTime();
    }
    return new Date(str.replace(' ', 'T') + 'Z').getTime();
};

/**
 * @route   POST /api/v1/auth/refresh
 * @desc    Refresh access token using refresh cookie
 * @access  Public
 */
router.post('/refresh', async (req, res) => {
    try {
        // Prioritize X-Refresh-Token header over cookie (avoids port/cookie collision on localhost)
        // Match namespace based on expected host/port
        const rawHost = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
        const isAdminHost = rawHost.includes('admin') || rawHost.endsWith(':3001');

        let token = req.headers['x-refresh-token'] as string;
        if (!token) {
            const isTechHost = rawHost.includes('technician') || rawHost.endsWith(':3003');
            if (isAdminHost) {
                token = req.cookies?.gh_admin_refresh_token || req.cookies?.gh_tech_refresh_token || req.cookies?.gh_refresh_token;
            } else if (isTechHost) {
                token = req.cookies?.gh_tech_refresh_token || req.cookies?.gh_refresh_token || req.cookies?.gh_admin_refresh_token;
            } else {
                token = req.cookies?.gh_refresh_token || req.cookies?.gh_tech_refresh_token || req.cookies?.gh_admin_refresh_token;
            }
        }
        if (!token) {
            return res.status(401).json({ success: false, error: 'No refresh token provided' });
        }

        let decoded;
        try {
            decoded = verifyRefreshToken(token);
        } catch (error) {
            return res.status(401).json({ success: false, error: 'Invalid refresh token signature' });
        }

        if (decoded.tokenType !== 'refresh') {
            return res.status(401).json({ success: false, error: 'Invalid token type' });
        }

        // Host resolution and tenant checks
        const host = getRequestHost(req);
        const isPlatform = isPlatformHost(host);

        if (decoded.role === 'SUPER_ADMIN') {
            if (!isPlatform) {
                return res.status(401).json({ success: false, error: 'Unauthorized: Super Admin access restricted to platform hostnames' });
            }
        } else {
            // Verify session tenant matches request host tenant
            let targetTenant = null;
            if (host && !host.includes('localhost') && !host.includes('127.0.0.1')) {
                targetTenant = await platformDb.query.tenants.findFirst({
                    where: eq(tenantTable.customDomain, host)
                });
            }
            if (!targetTenant) {
                const hostParts = host.split('.');
                if (hostParts.length > 1) {
                    const subdomain = hostParts[0];
                    const RESERVED_SUBDOMAINS = new Set([
                        'www', 'api', 'admin', 'superadmin', 'app', 'mail', 'cdn', 'static', 'auth', 'localhost', 'platform'
                    ]);
                    if (!RESERVED_SUBDOMAINS.has(subdomain)) {
                        targetTenant = await platformDb.query.tenants.findFirst({
                            where: eq(tenantTable.subdomain, subdomain)
                        });
                    }
                }
            }

            if (!targetTenant || decoded.tenantId !== targetTenant.id) {
                return res.status(401).json({ success: false, error: 'Session does not belong to this tenant.' });
            }

            if (targetTenant.status !== 'ACTIVE') {
                return res.status(403).json({ success: false, message: 'Tenant is suspended.' });
            }
        }

        // Lock session row in transaction
        const result = await platformDb.transaction(async (tx) => {
            const sessions = await tx.select().from(userSessions)
                .where(eq(userSessions.id, decoded.sessionId))
                .for('update');
            
            const session = sessions[0];
            if (!session) {
                return { status: 401, error: 'Session not found' };
            }

            if (isRefreshRateLimited(session.id)) {
                return { status: 429, error: 'Too many refresh attempts. Please try again later.' };
            }

            const expiresAtMs = parseDbTimestamp(session.sessionExpiresAt);
            if (expiresAtMs < Date.now()) {
                return { status: 401, error: 'Session expired' };
            }

            if (session.revokedAt) {
                return { status: 401, error: 'Session revoked' };
            }

            if (
                session.userId !== decoded.userId ||
                session.role !== decoded.role ||
                session.tenantId !== decoded.tenantId ||
                session.sessionVersion !== decoded.sessionVersion
            ) {
                return { status: 401, error: 'Session claims mismatch' };
            }

            // Case A: Standard case
            if (decoded.refreshId === session.currentRefreshId) {
                const newRefreshId = crypto.randomUUID();
                
                await tx.update(userSessions).set({
                    previousRefreshId: session.currentRefreshId,
                    currentRefreshId: newRefreshId,
                    rotatedAt: new Date().toISOString(),
                    lastUsedAt: new Date().toISOString(),
                    userAgent: req.headers['user-agent'] || session.userAgent,
                    ipAddress: req.ip || req.socket.remoteAddress || session.ipAddress
                }).where(eq(userSessions.id, session.id));

                return { status: 200, session, newRefreshId };
            }

            // Case B: Race condition case (within 10s of rotation)
            if (
                decoded.refreshId === session.previousRefreshId &&
                session.rotatedAt &&
                (Date.now() - parseDbTimestamp(session.rotatedAt)) < 10000
            ) {
                return { status: 200, requiresRetry: true };
            }

            // Case C: Replay Attack Case
            await tx.update(userSessions).set({
                revokedAt: new Date().toISOString(),
                revokedReason: 'REPLAY_ATTACK'
            }).where(eq(userSessions.id, session.id));

            return { status: 401, error: 'Session revoked due to replay attack', clearCookies: true };
        });

        if (result.status !== 200) {
            if (result.clearCookies) {
                clearAuthCookies(res);
            }
            return res.status(result.status).json({ success: false, error: result.error });
        }

        if (result.requiresRetry) {
            return res.json({ success: true, requiresRetry: true });
        }

        const session = result.session!;
        const newRefreshId = result.newRefreshId!;

        const accessToken = generateAccessToken({
            userId: session.userId,
            tenantId: session.tenantId || '',
            role: session.role,
            email: decoded.email,
            sessionId: session.id,
            sessionVersion: session.sessionVersion,
            tokenType: 'access'
        });

        const refreshToken = generateRefreshToken({
            userId: session.userId,
            tenantId: session.tenantId || '',
            role: session.role,
            email: decoded.email,
            sessionId: session.id,
            refreshId: newRefreshId,
            sessionVersion: session.sessionVersion,
            tokenType: 'refresh'
        });

        // Refresh: preserve the same cookie namespace as the original session
        const isAdminRefreshRole = ['ADMIN', 'SUPER_ADMIN', 'MANAGER'].includes(session.role);
        const isTechRefreshRole = session.role === 'TECHNICIAN';
        const accessCookieName  = isAdminRefreshRole ? 'gh_admin_access_token'  : (isTechRefreshRole ? 'gh_tech_access_token' : 'gh_access_token');
        const refreshCookieName = isAdminRefreshRole ? 'gh_admin_refresh_token' : (isTechRefreshRole ? 'gh_tech_refresh_token' : 'gh_refresh_token');

        res.cookie(accessCookieName, accessToken, {
            ...cookieOptions,
            maxAge: 15 * 60 * 1000
        });

        res.cookie(refreshCookieName, refreshToken, {
            ...cookieOptions,
            maxAge: 30 * 24 * 60 * 60 * 1000
        });

        const csrfToken = generateCsrfToken({
            userId: session.userId,
            tenantId: session.tenantId || '',
            sessionId: session.id
        });

        return res.json({
            success: true,
            csrfToken,
            accessToken,
            refreshToken,
        });
    } catch (error: any) {
        return res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * @route   GET /api/v1/auth/me
 * @desc    Get current user profile
 * @access  Private
 */
router.get('/me', (req, res, next) => {
    const host = getRequestHost(req);
    if (!isPlatformHost(host)) {
        tenantMiddleware(req, res, next);
        return;
    }
    next();
}, authenticate, async (req: any, res) => {
    try {
        const userPayload = req.user;
        if (!userPayload) {
            return res.status(401).json({ success: false, error: 'Unauthorized' });
        }

        if (userPayload.role !== 'SUPER_ADMIN') {
            const tenant = await platformDb.query.tenants.findFirst({
                where: eq(tenantTable.id, userPayload.tenantId)
            });

            if (!tenant) {
                return res.status(404).json({ success: false, error: 'Tenant not found' });
            }

            if (tenant.status !== 'ACTIVE') {
                return res.status(403).json({ success: false, message: 'Tenant is suspended.' });
            }
        }

        let profile: any = null;
        if (userPayload.role === 'SUPER_ADMIN' || userPayload.role === 'ADMIN') {
            const user = await platformDb.query.users.findFirst({
                where: eq(userTable.id, userPayload.userId)
            });
            if (user) {
                profile = {
                    id: user.id,
                    email: user.email,
                    firstName: user.firstName,
                    lastName: user.lastName,
                    role: user.role,
                    tenantId: user.tenantId
                };
            }
        } else if (userPayload.role === 'CUSTOMER') {
            const customer = await req.db.query.customer.findFirst({
                where: eq(customerTable.id, userPayload.userId)
            });
            if (customer) {
                profile = {
                    id: customer.id,
                    email: customer.email,
                    firstName: customer.firstName,
                    lastName: customer.lastName,
                    phone: customer.phone,
                    role: 'CUSTOMER',
                    tenantId: userPayload.tenantId
                };
            }
        } else if (userPayload.role === 'TECHNICIAN') {
            const technician = await req.db.query.technician.findFirst({
                where: eq(technicianTable.id, userPayload.userId)
            });
            if (technician) {
                profile = {
                    ...technician,
                    role: 'TECHNICIAN',
                    tenantId: userPayload.tenantId
                };
            }
        }

        if (!profile) {
            return res.status(404).json({ success: false, error: 'Profile not found' });
        }

        const rawHost = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
        const isAdminHost = rawHost.includes('admin') || rawHost.endsWith(':3001');

        let accessToken;
        if (req.headers.authorization?.startsWith('Bearer ')) {
            accessToken = req.headers.authorization.slice(7);
        } else {
            if (isAdminHost) {
                accessToken = req.cookies?.gh_admin_access_token || req.cookies?.gh_access_token;
            } else {
                accessToken = req.cookies?.gh_access_token || req.cookies?.gh_admin_access_token;
            }
        }
        return res.json({
            success: true,
            data: {
                user: profile,
                accessToken
            }
        });

    } catch (error: any) {
        return res.status(500).json({ success: false, error: error.message });
    }
});

/**
 * @route   GET /api/v1/auth/csrf-token
 * @desc    Get fresh CSRF token for the authenticated session
 * @access  Private
 */
router.get('/csrf-token', authenticate, async (req: any, res) => {
    try {
        const userPayload = req.user;
        if (!userPayload) {
            return res.status(401).json({ success: false, error: 'Unauthorized' });
        }
        const csrfToken = generateCsrfToken({
            userId: userPayload.userId,
            tenantId: userPayload.tenantId,
            sessionId: userPayload.sessionId
        });
        return res.json({
            success: true,
            csrfToken
        });
    } catch (error: any) {
        return res.status(500).json({ success: false, error: error.message });
    }
});

export default router;
