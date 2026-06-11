import request from 'supertest';
import app from '../src/index';
import { platformDb } from '../src/db';
import { tenants, userSessions, subscriptions, tenantDatabaseRegistry, users } from '../src/db/platform-schema';
import { eq } from 'drizzle-orm';
import { invalidateUserSessions } from '../src/routes/auth.routes';
import { encryptPassword, hashPassword } from '../src/utils/crypto';

// Helper to parse cookies from Set-Cookie header
function getCookies(res: any) {
    const setCookies = res.headers['set-cookie'] || [];
    let accessToken = '';
    let refreshToken = '';
    
    for (const cookie of setCookies) {
        if (cookie.startsWith('gh_access_token=') || cookie.startsWith('gh_admin_access_token=') || cookie.startsWith('gh_tech_access_token=')) {
            accessToken = cookie.split(';')[0];
        }
        if (cookie.startsWith('gh_refresh_token=') || cookie.startsWith('gh_admin_refresh_token=') || cookie.startsWith('gh_tech_refresh_token=')) {
            refreshToken = cookie.split(';')[0];
        }
    }
    
    return {
        accessToken,
        refreshToken,
        cookieHeader: [accessToken, refreshToken].filter(Boolean).join('; ')
    };
}

describe('Host-Scoped Authentication & Tenant Session Isolation Tests', () => {
    const platformHost = 'localhost';
    const gogHost = 'gog.localhost';
    const demoHost = 'demo.localhost';
    
    let originalGogStatus: 'PROVISIONING' | 'ACTIVE' | 'MIGRATING' | 'SUSPENDED' | 'PROVISIONING_FAILED' | 'DELETED' | 'MISSING' = 'MISSING';
    let didInsertGogUser = false;
    let didInsertGogSubscription = false;
    let didInsertMockRegistry = false;
    
    beforeAll(async () => {
        // Retrieve original gog tenant status
        const gogTenant = await platformDb.query.tenants.findFirst({
            where: eq(tenants.slug, 'gog')
        });
        if (gogTenant) {
            originalGogStatus = gogTenant.status;
            await platformDb.update(tenants)
                .set({ status: 'ACTIVE' })
                .where(eq(tenants.slug, 'gog'));
        } else {
            originalGogStatus = 'MISSING';
            await platformDb.insert(tenants).values({
                id: '3d641766-3bda-477c-b18f-c1ee5b5195e8',
                name: 'Global Enterprise',
                slug: 'gog',
                subdomain: 'gog',
                status: 'ACTIVE',
                updatedAt: new Date().toISOString()
            });
        }

        // Ensure GOG Admin User exists
        const gogUser = await platformDb.query.users.findFirst({
            where: eq(users.email, 'admin@gog.com')
        });
        if (!gogUser) {
            const adminPasswordHash = await hashPassword('admin123');
            await platformDb.insert(users).values({
                id: 'mock-gog-admin-uuid',
                email: 'admin@gog.com',
                passwordHash: adminPasswordHash,
                firstName: 'Gog',
                lastName: 'Admin',
                role: 'ADMIN',
                tenantId: '3d641766-3bda-477c-b18f-c1ee5b5195e8',
                isActive: true,
                updatedAt: new Date().toISOString()
            });
            didInsertGogUser = true;
        }

        // Check if registry entry exists for gog
        const registry = await platformDb.query.tenantDatabaseRegistry.findFirst({
            where: eq(tenantDatabaseRegistry.tenantId, '3d641766-3bda-477c-b18f-c1ee5b5195e8')
        });

        if (!registry) {
            await platformDb.insert(tenantDatabaseRegistry).values({
                id: 'mock-gog-registry-uuid',
                tenantId: '3d641766-3bda-477c-b18f-c1ee5b5195e8',
                host: 'localhost',
                port: 5432,
                databaseName: 'gethelp_tenant_gog',
                username: 'postgres',
                encryptedPassword: encryptPassword('password'),
                sslEnabled: false,
                updatedAt: new Date().toISOString()
            });
            didInsertMockRegistry = true;
        }

        // Ensure databases are seeded (already done by setup-platform.ts, but let's make sure GOG is ACTIVE)
        await platformDb.update(tenants)
            .set({ status: 'ACTIVE' })
            .where(eq(tenants.slug, 'demo'));

        // Extend subscription validity to prevent license expiration issues during tests
        const farFuture = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
        
        const activeSub = await platformDb.query.subscriptions.findFirst({
            where: eq(subscriptions.tenantId, '3d641766-3bda-477c-b18f-c1ee5b5195e8')
        });
        if (activeSub) {
            await platformDb.update(subscriptions)
                .set({ validUntil: farFuture })
                .where(eq(subscriptions.tenantId, '3d641766-3bda-477c-b18f-c1ee5b5195e8'));
        } else {
            await platformDb.insert(subscriptions).values({
                id: 'mock-gog-subscription-uuid',
                tenantId: '3d641766-3bda-477c-b18f-c1ee5b5195e8',
                planId: 'plan-starter',
                status: 'ACTIVE',
                validUntil: farFuture,
                updatedAt: new Date().toISOString()
            });
            didInsertGogSubscription = true;
        }

        await platformDb.update(subscriptions)
            .set({ validUntil: farFuture })
            .where(eq(subscriptions.tenantId, 'demo-tenant-uuid'));
    });

    describe('1. Super Admin Host Restrictions', () => {
        it('should allow Super Admin to login on platform host', async () => {
            const res = await request(app)
                .post('/api/v1/auth/superadmin/login')
                .set('Host', platformHost)
                .send({
                    email: 'superadmin@gethelp.com',
                    password: 'admin123'
                });
                
            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.data.user.role).toBe('SUPER_ADMIN');
            expect(res.body.data.csrfToken).toBeDefined();
            
            const cookies = getCookies(res);
            expect(cookies.accessToken).toBeTruthy();
            expect(cookies.refreshToken).toBeTruthy();
        });

        it('should block Super Admin login on tenant subdomain', async () => {
            const res = await request(app)
                .post('/api/v1/auth/superadmin/login')
                .set('Host', gogHost)
                .send({
                    email: 'superadmin@gethelp.com',
                    password: 'admin123'
                });
                
            expect(res.status).toBe(401);
            expect(res.body.success).toBe(false);
            expect(res.body.error).toContain('Super Admin users can only authenticate on the platform domain');
        });
    });

    describe('2. Tenant Admin Host Restrictions', () => {
        it('should block Tenant Admin login on platform host', async () => {
            const res = await request(app)
                .post('/api/v1/auth/login')
                .set('Host', platformHost)
                .send({
                    email: 'admin@gog.com',
                    password: 'admin123'
                });
                
            expect(res.status).toBe(401);
            expect(res.body.success).toBe(false);
            expect(res.body.error).toContain('Tenant users must authenticate on their respective company subdomains');
        });

        it('should allow Tenant Admin to login on correct tenant subdomain', async () => {
            const res = await request(app)
                .post('/api/v1/auth/login')
                .set('Host', gogHost)
                .send({
                    email: 'admin@gog.com',
                    password: 'admin123'
                });
                
            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.data.user.role).toBe('ADMIN');
            expect(res.body.data.user.email).toBe('admin@gog.com');
            
            const cookies = getCookies(res);
            expect(cookies.accessToken).toBeTruthy();
            expect(cookies.refreshToken).toBeTruthy();
        });
        
        it('should block Tenant Admin from logging into a different tenant subdomain', async () => {
            const res = await request(app)
                .post('/api/v1/auth/login')
                .set('Host', demoHost)
                .send({
                    email: 'admin@gog.com',
                    password: 'admin123'
                });
                
            expect(res.status).toBe(401);
            expect(res.body.success).toBe(false);
            expect(res.body.error).toContain('This account does not belong to this company subdomain');
        });
    });

    describe('3. Tenant Session Scoping & Isolation', () => {
        let gogCookies = '';
        
        beforeAll(async () => {
            const res = await request(app)
                .post('/api/v1/auth/login')
                .set('Host', gogHost)
                .send({
                    email: 'admin@gog.com',
                    password: 'admin123'
                });
            gogCookies = getCookies(res).cookieHeader;
        });

        it('should allow accessing profile (/auth/me) on correct tenant host', async () => {
            const res = await request(app)
                .get('/api/v1/auth/me')
                .set('Host', gogHost)
                .set('Cookie', gogCookies);
                
            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.data.user.email).toBe('admin@gog.com');
        });

        it('should block profile access if session cookies are sent to a different tenant subdomain', async () => {
            const res = await request(app)
                .get('/api/v1/auth/me')
                .set('Host', demoHost)
                .set('Cookie', gogCookies);
                
            expect(res.status).toBe(401);
            expect(res.body.success).toBe(false);
            expect(res.body.error).toContain('Session does not belong to this tenant.');
        });
    });

    describe('4. Token Expiration and Refresh Flow', () => {
        let gogRefreshTokenCookie = '';
        
        beforeAll(async () => {
            const res = await request(app)
                .post('/api/v1/auth/login')
                .set('Host', gogHost)
                .send({
                    email: 'admin@gog.com',
                    password: 'admin123'
                });
            const cookies = getCookies(res);
            gogRefreshTokenCookie = cookies.refreshToken;
        });

        it('should fail /auth/me when access token is missing', async () => {
            const res = await request(app)
                .get('/api/v1/auth/me')
                .set('Host', gogHost)
                .set('Cookie', gogRefreshTokenCookie); // send only refresh cookie
                
            expect(res.status).toBe(401);
            expect(res.body.error).toContain('No token provided');
        });

        it('should refresh access token using valid refresh token', async () => {
            const res = await request(app)
                .post('/api/v1/auth/refresh')
                .set('Host', gogHost)
                .set('Cookie', gogRefreshTokenCookie);
                
            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
            expect(res.body.csrfToken).toBeDefined();
            
            const newCookies = getCookies(res);
            expect(newCookies.accessToken).toBeTruthy();
            expect(newCookies.refreshToken).toBeTruthy();
            
            // Verify new access token works for /auth/me
            const meRes = await request(app)
                .get('/api/v1/auth/me')
                .set('Host', gogHost)
                .set('Cookie', newCookies.cookieHeader);
                
            expect(meRes.status).toBe(200);
            expect(meRes.body.data.user.email).toBe('admin@gog.com');
        });
    });

    describe('5. Concurrent Refresh & Grace Period (Session Rotation)', () => {
        let originalRefreshToken = '';
        
        beforeEach(async () => {
            const res = await request(app)
                .post('/api/v1/auth/login')
                .set('Host', gogHost)
                .send({
                    email: 'admin@gog.com',
                    password: 'admin123'
                });
            originalRefreshToken = getCookies(res).refreshToken;
        });

        it('should allow concurrent refresh within 10s grace period and return requiresRetry', async () => {
            // First refresh request
            const res1 = await request(app)
                .post('/api/v1/auth/refresh')
                .set('Host', gogHost)
                .set('Cookie', originalRefreshToken);
                
            expect(res1.status).toBe(200);
            getCookies(res1);
            
            // Second refresh request using the SAME old refresh token (within grace period)
            const res2 = await request(app)
                .post('/api/v1/auth/refresh')
                .set('Host', gogHost)
                .set('Cookie', originalRefreshToken);
                
            expect(res2.status).toBe(200);
            expect(res2.body.success).toBe(true);
            expect(res2.body.requiresRetry).toBe(true);
        });
    });

    describe('6. Replay Attack Detection', () => {
        it('should soft-revoke session when an old refresh token is reused outside grace period', async () => {
            const res = await request(app)
                .post('/api/v1/auth/login')
                .set('Host', gogHost)
                .send({
                    email: 'admin@gog.com',
                    password: 'admin123'
                });
            const cookies = getCookies(res);
            const initialRefreshToken = cookies.refreshToken;
            
            // Perform 1st refresh to rotate token
            const res1 = await request(app)
                .post('/api/v1/auth/refresh')
                .set('Host', gogHost)
                .set('Cookie', initialRefreshToken);
            expect(res1.status).toBe(200);
            const rotatedCookies = getCookies(res1);
            
            // Manually modify rotatedAt in database to mock expiration of grace period (> 10s ago)
            const token = initialRefreshToken.split('=')[1].split(';')[0];
            const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64').toString('utf-8'));
            const sessionId = payload.sessionId;
            
            const sessions = await platformDb.select().from(userSessions)
                .where(eq(userSessions.id, sessionId));
            
            if (sessions.length > 0) {
                const session = sessions[0];
                const olderRotatedAt = new Date(Date.now() - 15000).toISOString(); // 15 seconds ago
                await platformDb.update(userSessions)
                    .set({ rotatedAt: olderRotatedAt })
                    .where(eq(userSessions.id, session.id));
            }
            
            // Try to refresh again using the initial (now stale) refresh token outside grace period
            const res2 = await request(app)
                .post('/api/v1/auth/refresh')
                .set('Host', gogHost)
                .set('Cookie', initialRefreshToken);
                
            expect(res2.status).toBe(401);
            expect(res2.body.error).toContain('Session revoked due to replay attack');
            
            // Verify session is revoked in database
            if (sessions.length > 0) {
                const updatedSessions = await platformDb.select().from(userSessions)
                    .where(eq(userSessions.id, sessions[0].id));
                expect(updatedSessions[0].revokedAt).toBeTruthy();
                expect(updatedSessions[0].revokedReason).toBe('REPLAY_ATTACK');
            }
            
            // Verify that the new rotated token is now also invalid
            const res3 = await request(app)
                .post('/api/v1/auth/refresh')
                .set('Host', gogHost)
                .set('Cookie', rotatedCookies.refreshToken);
            expect(res3.status).toBe(401);
        });
    });

    describe('7. Tenant Suspension', () => {
        let gogCookies = '';
        let gogRefreshToken = '';
        
        beforeAll(async () => {
            const res = await request(app)
                .post('/api/v1/auth/login')
                .set('Host', gogHost)
                .send({
                    email: 'admin@gog.com',
                    password: 'admin123'
                });
            const parsed = getCookies(res);
            gogCookies = parsed.cookieHeader;
            gogRefreshToken = parsed.refreshToken;
        });
        
        afterAll(async () => {
            // Restore tenant to ACTIVE
            await platformDb.update(tenants)
                .set({ status: 'ACTIVE' })
                .where(eq(tenants.slug, 'gog'));
        });

        it('should return 403 Forbidden for suspended tenants on /auth/me and /auth/refresh', async () => {
            // Suspend the GOG tenant
            await platformDb.update(tenants)
                .set({ status: 'SUSPENDED' })
                .where(eq(tenants.slug, 'gog'));
                
            // Check profile endpoint
            const meRes = await request(app)
                .get('/api/v1/auth/me')
                .set('Host', gogHost)
                .set('Cookie', gogCookies);
                
            expect(meRes.status).toBe(403);
            const meError = meRes.body.error || meRes.body.message || '';
            expect(meError.toLowerCase()).toContain('suspended');
            
            // Check refresh token endpoint
            const refreshRes = await request(app)
                .post('/api/v1/auth/refresh')
                .set('Host', gogHost)
                .set('Cookie', gogRefreshToken);
                
            expect(refreshRes.status).toBe(403);
            const refreshError = refreshRes.body.error || refreshRes.body.message || '';
            expect(refreshError.toLowerCase()).toContain('suspended');
        });
    });

    describe('8. CSRF Validation', () => {
        let gogCookies = '';
        let csrfToken = '';
        
        beforeAll(async () => {
            const res = await request(app)
                .post('/api/v1/auth/login')
                .set('Host', gogHost)
                .send({
                    email: 'admin@gog.com',
                    password: 'admin123'
                });
            gogCookies = getCookies(res).cookieHeader;
            csrfToken = res.body.data.csrfToken;
        });

        it('should fail state-changing POST requests if CSRF header is missing', async () => {
            const res = await request(app)
                .post('/api/v1/auth/logout')
                .set('Host', gogHost)
                .set('Cookie', gogCookies); // No X-CSRF-Token header
                
            expect(res.status).toBe(403);
            expect(res.body.error).toBe('CSRF token missing');
        });

        it('should fail state-changing POST requests with invalid CSRF token', async () => {
            const res = await request(app)
                .post('/api/v1/auth/logout')
                .set('Host', gogHost)
                .set('Cookie', gogCookies)
                .set('X-CSRF-Token', 'invalid-token-here');
                
            expect(res.status).toBe(403);
        });

        it('should allow state-changing POST requests with a valid CSRF token', async () => {
            const res = await request(app)
                .post('/api/v1/auth/logout')
                .set('Host', gogHost)
                .set('Cookie', gogCookies)
                .set('X-CSRF-Token', csrfToken);
                
            expect(res.status).toBe(200);
            expect(res.body.success).toBe(true);
        });
    });

    describe('9. Logout and Revocation', () => {
        it('should revoke session when logged out', async () => {
            const res = await request(app)
                .post('/api/v1/auth/login')
                .set('Host', gogHost)
                .send({
                    email: 'admin@gog.com',
                    password: 'admin123'
                });
            const cookies = getCookies(res);
            const csrfToken = res.body.data.csrfToken;
            
            // Logout
            const logoutRes = await request(app)
                .post('/api/v1/auth/logout')
                .set('Host', gogHost)
                .set('Cookie', cookies.cookieHeader)
                .set('X-CSRF-Token', csrfToken);
                
            expect(logoutRes.status).toBe(200);
            
            // Verify access to profile fails
            const loggedOutCookies = getCookies(logoutRes).cookieHeader;
            const meRes = await request(app)
                .get('/api/v1/auth/me')
                .set('Host', gogHost)
                .set('Cookie', loggedOutCookies);
            expect(meRes.status).toBe(401);
            
            // Verify refresh fails
            const refreshRes = await request(app)
                .post('/api/v1/auth/refresh')
                .set('Host', gogHost)
                .set('Cookie', cookies.refreshToken);
            expect(refreshRes.status).toBe(401);
            expect(refreshRes.body.error).toBe('Session revoked');
        });
    });

    describe('10. Password Reset & Versioning (Security Events)', () => {
        it('should revoke all user sessions when invalidateUserSessions is called', async () => {
            const res = await request(app)
                .post('/api/v1/auth/login')
                .set('Host', gogHost)
                .send({
                    email: 'admin@gog.com',
                    password: 'admin123'
                });
            const cookies = getCookies(res);
            const userId = res.body.data.user.id;
            
            // Call session invalidation helper (simulating password change)
            await invalidateUserSessions(userId);
            
            // Verify refresh fails
            const refreshRes = await request(app)
                .post('/api/v1/auth/refresh')
                .set('Host', gogHost)
                .set('Cookie', cookies.refreshToken);
                
            expect(refreshRes.status).toBe(401);
            expect(refreshRes.body.error).toBe('Session revoked');
        });
    });

    afterAll(async () => {
        // 1. Delete mock registry entry if we inserted it
        if (didInsertMockRegistry) {
            await platformDb.delete(tenantDatabaseRegistry)
                .where(eq(tenantDatabaseRegistry.tenantId, '3d641766-3bda-477c-b18f-c1ee5b5195e8'));
        }

        // 2. Delete mock subscription entry if we inserted it
        if (didInsertGogSubscription) {
            await platformDb.delete(subscriptions)
                .where(eq(subscriptions.tenantId, '3d641766-3bda-477c-b18f-c1ee5b5195e8'));
        }

        // 3. Delete mock user entry if we inserted it
        if (didInsertGogUser) {
            await platformDb.delete(users)
                .where(eq(users.email, 'admin@gog.com'));
        }

        // 4. Restore or delete gog tenant
        if (originalGogStatus === 'MISSING') {
            await platformDb.delete(tenants)
                .where(eq(tenants.slug, 'gog'));
        } else {
            await platformDb.update(tenants)
                .set({ status: originalGogStatus })
                .where(eq(tenants.slug, 'gog'));
        }
    });
});
