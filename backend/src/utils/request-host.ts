import { Request } from 'express';

export const getRequestHost = (req: Request): string => {
    const rawHost = (req.headers['x-forwarded-host'] as string) || req.headers.host || '';
    return rawHost.split(',')[0].trim().toLowerCase().split(':')[0];
};

export const isPlatformHost = (host: string): boolean => {
    const PLATFORM_HOSTS = ['localhost', 'admin.localhost', 'platform.gethelp.com', 'admin.gethelp.com'];
    return PLATFORM_HOSTS.includes(host);
};
