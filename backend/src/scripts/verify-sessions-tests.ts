import * as dotenv from 'dotenv';
import path from 'path';
dotenv.config({ path: path.join(__dirname, '../../.env') });

import axios from 'axios';
import { Pool } from 'pg';

const API_URL = 'http://localhost:3000/api/v1/auth';
const dbUrl = process.env.DATABASE_URL!;
const pool = new Pool({ connectionString: dbUrl });

// Helper to parse cookies from Set-Cookie header
function parseCookies(headers: any): { accessToken?: string; refreshToken?: string; cookieHeader: string } {
    const setCookies = headers['set-cookie'] || [];
    let accessToken = '';
    let refreshToken = '';
    const cookies: string[] = [];

    for (const cookieStr of setCookies) {
        const parts = cookieStr.split(';');
        const firstPart = parts[0];
        const [name, val] = firstPart.split('=');
        if (name === 'gh_access_token' || name === 'gh_admin_access_token' || name === 'gh_tech_access_token') accessToken = val;
        if (name === 'gh_refresh_token' || name === 'gh_admin_refresh_token' || name === 'gh_tech_refresh_token') refreshToken = val;
        cookies.push(firstPart);
    }

    return {
        accessToken,
        refreshToken,
        cookieHeader: cookies.join('; ')
    };
}

async function runTests() {
    console.log('=== Starting Automated Verification of Host-Scoped Sessions ===\n');

    let gogCookies = '';
    let gogCsrf = '';

    // Test 1: Super Admin login on platform domain
    try {
        console.log('Test 1: Super Admin login on platform domain (localhost)...');
        const res = await axios.post(`${API_URL}/superadmin/login`, {
            email: 'superadmin@gethelp.com',
            password: 'admin123'
        }, {
            headers: { Host: 'localhost:3000' }
        });

        console.log('  Response status:', res.status);
        console.log('  Response data:', JSON.stringify(res.data));
        console.log('  Response headers:', JSON.stringify(res.headers));

        const parsed = parseCookies(res.headers);

        if (res.data.success && parsed.accessToken && parsed.refreshToken && res.data.data.csrfToken) {
            console.log('  ✔ SUCCESS: Logged in as Super Admin. Received cookies and CSRF token.');
        } else {
            console.log('  ❌ FAIL: Login returned success but missing cookies or token. Parsed cookies:', parsed);
        }
    } catch (err: any) {
        console.log('  ❌ FAIL:', err.response?.status, JSON.stringify(err.response?.data) || err.message);
    }

    // Test 2: Super Admin login restriction on tenant subdomain
    try {
        console.log('\nTest 2: Super Admin login restriction on tenant subdomain (gog.localhost)...');
        const res = await axios.post(`${API_URL}/superadmin/login`, {
            email: 'superadmin@gethelp.com',
            password: 'admin123'
        }, {
            headers: { Host: 'gog.localhost:3000' }
        });
        console.log('  ❌ FAIL: Super Admin was allowed to log in on a tenant subdomain. Status:', res.status);
    } catch (err: any) {
        if (err.response?.status === 401 && err.response?.data?.error?.includes('Super Admin users can only authenticate')) {
            console.log('  ✔ SUCCESS: Correctly blocked Super Admin login on tenant subdomain (401). Error:', JSON.stringify(err.response?.data));
        } else {
            console.log('  ❌ FAIL: Unexpected error:', err.response?.status, JSON.stringify(err.response?.data) || err.message);
        }
    }

    // Test 3: Tenant Admin login restriction on platform domain
    try {
        console.log('\nTest 3: Tenant Admin login restriction on platform domain (localhost)...');
        await axios.post(`${API_URL}/login`, {
            email: 'admin@gog.com',
            password: 'admin123'
        }, {
            headers: { Host: 'localhost:3000' }
        });
        console.log('  ❌ FAIL: Tenant Admin was allowed to log in on platform domain.');
    } catch (err: any) {
        if (err.response?.status === 401 && err.response?.data?.error?.includes('Tenant users must authenticate')) {
            console.log('  ✔ SUCCESS: Correctly blocked Tenant Admin login on platform domain (401). Error:', JSON.stringify(err.response?.data));
        } else {
            console.log('  ❌ FAIL: Unexpected error:', err.response?.status, JSON.stringify(err.response?.data) || err.message);
        }
    }

    // Test 4: Tenant Admin login on correct tenant subdomain
    try {
        console.log('\nTest 4: Tenant Admin login on correct tenant subdomain (gog.localhost)...');
        const res = await axios.post(`${API_URL}/login`, {
            email: 'admin@gog.com',
            password: 'admin123'
        }, {
            headers: { Host: 'gog.localhost:3000' }
        });

        console.log('  Response status:', res.status);
        console.log('  Response data:', JSON.stringify(res.data));
        console.log('  Response headers:', JSON.stringify(res.headers));

        const parsed = parseCookies(res.headers);
        gogCookies = parsed.cookieHeader;
        gogCsrf = res.data.data.csrfToken;

        if (res.data.success && parsed.accessToken && parsed.refreshToken && gogCsrf) {
            console.log('  ✔ SUCCESS: Logged in as Gog Admin on gog.localhost.');
        } else {
            console.log('  ❌ FAIL: Missing cookies or CSRF. Parsed cookies:', parsed);
        }
    } catch (err: any) {
        console.log('  ❌ FAIL:', err.response?.status, JSON.stringify(err.response?.data) || err.message);
    }

    // Test 5: Tenant isolation - call GOG me on DEMO subdomain
    try {
        console.log('\nTest 5: Tenant Scoping check - call GOG profile using demo.localhost...');
        const res = await axios.get(`${API_URL}/me`, {
            headers: {
                Host: 'demo.localhost:3000',
                Cookie: gogCookies
            }
        });
        console.log('  ❌ FAIL: Accessed GOG session on demo.localhost. Status:', res.status);
    } catch (err: any) {
        console.log('  Response status:', err.response?.status);
        console.log('  Response data:', JSON.stringify(err.response?.data));
        if (err.response?.status === 401 && err.response?.data?.error?.includes('Session does not belong to this tenant')) {
            console.log('  ✔ SUCCESS: Correctly rejected session scoping mismatch (401).');
        } else {
            console.log('  ❌ FAIL: Unexpected response:', err.response?.status, err.response?.data || err.message);
        }
    }

    // Test 6: Verify /auth/me profile resolution
    try {
        console.log('\nTest 6: Verify profile resolution on /auth/me on correct subdomain...');
        const res = await axios.get(`${API_URL}/me`, {
            headers: {
                Host: 'gog.localhost:3000',
                Cookie: gogCookies
            }
        });
        if (res.data.success && res.data.data.user.email === 'admin@gog.com') {
            console.log('  ✔ SUCCESS: Correctly resolved user profile.');
        } else {
            console.log('  ❌ FAIL: Profile mismatches or request failed. Status:', res.status, JSON.stringify(res.data));
        }
    } catch (err: any) {
        console.log('  ❌ FAIL:', err.response?.status, JSON.stringify(err.response?.data) || err.message);
    }

    await pool.end();
}

runTests().catch(async (e) => {
    console.error('Critical failure in tests:', e);
    await pool.end();
});
