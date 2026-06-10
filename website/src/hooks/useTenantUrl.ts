'use client';

/**
 * Returns a function that builds clean URLs.
 * Since the tenant context is derived from the subdomain,
 * URLs are now pure pathnames without segment prefixes.
 *
 * Usage:
 *   const url = useTenantUrl();
 *   url()            → /
 *   url('services')  → /services
 *   url('bookings')  → /bookings
 *   url('profile')   → /profile
 */
export function useTenantUrl() {
    return (page?: string): string => {
        return page ? `/${page}` : '/';
    };
}
