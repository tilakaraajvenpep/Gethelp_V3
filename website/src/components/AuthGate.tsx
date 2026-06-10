'use client';

import { useState, useEffect } from 'react';
import { useCustomerAuth } from '@/hooks/useCustomerAuth';
import api from '@/api/client';
import { getTenantFromHost } from '../utils/tenantResolver';
import { useRouter, usePathname } from 'next/navigation';

interface TenantInfo {
    id: string;
    name: string;
    slug: string;
    serviceLocation?: string;
    serviceAreas?: string[];
}

export default function AuthGate({ children }: { children: React.ReactNode }) {
    const { isAuthenticated, isInitialized, initializeAuth } = useCustomerAuth();
    const router = useRouter();
    const pathname = usePathname();

    const [mounted, setMounted] = useState(false);
    const [slug, setSlug] = useState('');
    const [tenant, setTenant] = useState<TenantInfo | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        setMounted(true);
        initializeAuth();

        // Resolve tenant slug from subdomain, query, or cookie
        const params = new URLSearchParams(window.location.search);
        let currentSlug = getTenantFromHost() || params.get('tenant') || params.get('slug');

        if (!currentSlug) {
            const match = document.cookie.match(new RegExp('(^| )tenant-slug=([^;]+)'));
            if (match) {
                currentSlug = match[2];
            }
        }

        if (!currentSlug) {
            currentSlug = process.env.NEXT_PUBLIC_TENANT_ID || 'demo';
        }

        const trimmedSlug = currentSlug.trim().toLowerCase();
        setSlug(trimmedSlug);
        setLoading(true);

        api.get(`/public/tenants/verify/${trimmedSlug}`)
            .then(res => {
                if (res.data.success) {
                    const verifiedTenant = res.data.data;
                    setTenant(verifiedTenant);
                    document.cookie = `tenant-slug=${trimmedSlug}; path=/; max-age=31536000; SameSite=Lax`;
                } else {
                    setError(res.data.error || `Failed to verify tenant: ${trimmedSlug}`);
                }
            })
            .catch(err => {
                console.error('Auto verification failed', err);
                setError(err.response?.data?.error || `Company "${trimmedSlug}" not found. Please verify the URL.`);
            })
            .finally(() => {
                setLoading(false);
            });
    }, []); // eslint-disable-line react-hooks/exhaustive-deps -- initializeAuth is idempotent and should only run once on mount

    const isPublicPath = () => {
        const path = pathname.toLowerCase();
        
        // Root path is public
        if (path === '/') return true;
        
        // Exact public pages
        if (['/about', '/services', '/service', '/login'].includes(path)) return true;
        
        // Nested services (e.g. /services/cleaning-service-id) are public
        if (path.startsWith('/services/') || path.startsWith('/service/')) return true;
        
        return false;
    };

    // Redirect to home page if not authenticated and trying to access a protected page
    useEffect(() => {
        if (mounted && isInitialized && !isAuthenticated && !isPublicPath()) {
            router.replace('/');
        }
    }, [mounted, isInitialized, isAuthenticated, pathname, router]);

    // KEY FIX: before mount (SSR) or when checking auth, show spinner
    if (!mounted || !isInitialized) {
        return (
            <div className="min-h-screen bg-slate-900 flex items-center justify-center py-6 px-4 sm:px-6 lg:px-8 relative overflow-hidden font-sans text-slate-100">
                <div className="text-center space-y-4">
                    <div className="w-12 h-12 border-4 border-[#6C63FF] border-t-transparent rounded-full animate-spin mx-auto"></div>
                    <p className="text-sm font-semibold text-slate-400">Initializing session...</p>
                </div>
            </div>
        );
    }

    if (isAuthenticated || isPublicPath()) {
        return <>{children}</>;
    }

    if (loading && !tenant) {
        return (
            <div className="min-h-screen bg-gradient-to-br from-[#F8FAFC] via-[#F1F5F9] to-[#E2E8F0] flex items-center justify-center py-6 px-4 sm:px-6 lg:px-8 relative overflow-hidden font-sans text-slate-800">
                <div className="text-center space-y-4">
                    <div className="w-12 h-12 border-4 border-[#6C63FF] border-t-transparent rounded-full animate-spin mx-auto"></div>
                    <p className="text-sm font-semibold text-slate-600">Verifying company details...</p>
                </div>
            </div>
        );
    }

    if (error && !tenant) {
        return (
            <div className="min-h-screen bg-gradient-to-br from-[#F8FAFC] via-[#F1F5F9] to-[#E2E8F0] flex items-center justify-center py-6 px-4 sm:px-6 lg:px-8 relative overflow-hidden font-sans text-slate-800">
                <div className="max-w-md w-full bg-white border border-slate-200 shadow-2xl rounded-[32px] p-8 text-center space-y-6">
                    <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto text-red-600 text-2xl">⚠️</div>
                    <h2 className="text-xl font-bold text-slate-800">Invalid Service Link</h2>
                    <p className="text-sm text-slate-500 leading-normal">{error}</p>
                    <p className="text-xs text-slate-400">Please check the link provided by your administrator.</p>
                </div>
            </div>
        );
    }

    // While redirecting
    return null;
}
