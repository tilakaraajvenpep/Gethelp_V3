import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

export function middleware(request: NextRequest) {
    const host = request.headers.get('host') || '';
    
    // Parse subdomain from host
    const hostParts = host.split('.');
    let tenantSlug = 'demo';
    if (hostParts.length > 1) {
        const potentialSubdomain = hostParts[0].toLowerCase();
        const RESERVED = ['localhost', 'www', 'api', 'admin', 'superadmin', 'app', 'platform'];
        if (!RESERVED.includes(potentialSubdomain)) {
            tenantSlug = potentialSubdomain;
        }
    }

    // Set tenant-slug cookie so backend API client can read it
    const response = NextResponse.next();
    response.cookies.set('tenant-slug', tenantSlug, {
        path: '/',
        maxAge: 31536000,
        sameSite: 'lax',
    });
    return response;
}

export const config = {
    // Match all request paths except static assets
    matcher: ['/((?!_next/static|_next/image|images|assets|[^/]+\\.[^/]+$).*)'],
};
