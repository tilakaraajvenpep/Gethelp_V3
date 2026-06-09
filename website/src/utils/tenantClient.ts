export function getTenantSlugClient(): string {
    if (typeof window !== 'undefined') {
        const host = window.location.hostname;
        const hostParts = host.split('.');
        if (hostParts.length > 1) {
            const potentialSubdomain = hostParts[0].toLowerCase();
            const RESERVED = ['localhost', 'www', 'api', 'admin', 'superadmin', 'app', 'platform'];
            if (!RESERVED.includes(potentialSubdomain)) {
                return potentialSubdomain;
            }
        }

        const match = document.cookie.match(new RegExp('(^| )tenant-slug=([^;]+)'));
        if (match) {
            return match[2];
        }
    }
    return process.env.NEXT_PUBLIC_TENANT_ID || 'demo';
}
