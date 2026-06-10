import { headers, cookies } from 'next/headers';

export function getTenantSlugServer(): string {
    try {
        const headersList = headers();
        const host = headersList.get('host') || '';
        const hostParts = host.split('.');
        if (hostParts.length > 1) {
            const potentialSubdomain = hostParts[0].toLowerCase();
            const RESERVED = ['localhost', 'www', 'api', 'admin', 'superadmin', 'app', 'platform'];
            if (!RESERVED.includes(potentialSubdomain)) {
                return potentialSubdomain;
            }
        }
    } catch (e) {
        // Fallback if headers() cannot be called
    }

    try {
        const cookieStore = cookies();
        const cookieSlug = cookieStore.get('tenant-slug')?.value;
        if (cookieSlug) {
            return cookieSlug;
        }
    } catch (e) {
        // Fallback if cookies() cannot be called
    }

    // Fallback: use the tenant slug configured in .env.local
    const envTenant = process.env.NEXT_PUBLIC_TENANT_ID;
    if (envTenant) {
        return envTenant;
    }

    return 'demo';
}
