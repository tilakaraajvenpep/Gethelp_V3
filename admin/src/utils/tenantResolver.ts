export function getTenantFromHost(): string | null {
    if (typeof window === 'undefined') return null;
    const host = window.location.hostname.toLowerCase();
    
    const PLATFORM_HOSTS = [
        'gethelp.com',
        'www.gethelp.com',
        'admin.gethelp.com',
        'api.gethelp.com',
        'platform.gethelp.com',
        'localhost',
        '127.0.0.1'
    ];
    
    if (PLATFORM_HOSTS.includes(host)) {
        return null;
    }
    
    // Check if it ends with platform suffixes -> subdomain extraction
    const platformSuffixes = ['.gethelp.com', '.localhost'];
    for (const suffix of platformSuffixes) {
        if (host.endsWith(suffix)) {
            const subdomain = host.slice(0, -suffix.length);
            const RESERVED = ['www', 'api', 'admin', 'superadmin', 'app', 'platform'];
            if (!RESERVED.includes(subdomain) && !subdomain.includes('.')) {
                return subdomain;
            }
        }
    }
    
    // Treat custom domain hostnames as the tenant identifier
    return host;
}
