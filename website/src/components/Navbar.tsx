'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { User } from 'lucide-react';
import { useCustomerAuth } from '@/hooks/useCustomerAuth';
import { useTenantUrl } from '@/hooks/useTenantUrl';
import { useEffect, useState } from 'react';
import api from '@/api/client';
import { getTenantFromHost } from '@/utils/tenantResolver';

export default function Navbar() {
    const pathname = usePathname();
    const { customer, isAuthenticated } = useCustomerAuth();
    const url = useTenantUrl();
    const [tenantName, setTenantName] = useState<string | null>(null);
    const [logoUrl, setLogoUrl] = useState<string | null>(null);

    useEffect(() => {
        // Resolve tenant name from subdomain/host first, then fallback to cookie
        const hostSlug = getTenantFromHost();
        const match = document.cookie.match(/(?:^| )tenant-slug=([^;]+)/);
        const cookieSlug = match ? match[1] : null;
        const slug = hostSlug || cookieSlug || 'demo';

        if (slug === 'demo') {
            setTenantName('Home Services');
            setLogoUrl(null);
            return;
        }

        api.get(`/public/tenants/verify/${slug}`)
            .then(res => {
                if (res.data.success && res.data.data) {
                    const name = res.data.data.name;
                    const logo = res.data.data.logoUrl;
                    setTenantName(name);

                    if (logo) {
                        // URL Normalization
                        if (logo.startsWith('http://') || logo.startsWith('https://') || logo.startsWith('data:')) {
                            setLogoUrl(logo);
                        } else {
                            setLogoUrl(`http://localhost:3000${logo.startsWith('/') ? '' : '/'}${logo}`);
                        }
                    } else {
                        setLogoUrl(null);
                    }

                    if (name) {
                        document.title = `${name} - Vetted Professionals & Home Services`;
                    }
                }
            })
            .catch(() => {});
    }, []);

    const tabs = [
        { name: 'Home',       path: url(),             internal: '/'         },
        { name: 'Services',   path: url('services'),   internal: '/services' },
        { name: 'Bookings',   path: url('bookings'),   internal: '/bookings' },
    ];

    return (
        <header className="glass-nav">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
                <div className="flex justify-between items-center">
                    <Link href={url()} className="flex items-center gap-3 group">
                        {logoUrl ? (
                            <img
                                src={logoUrl}
                                alt={tenantName || 'Tenant Logo'}
                                className="w-8 h-8 rounded-lg object-cover border border-gray-200/80 shadow-sm transition-transform duration-300 group-hover:scale-105"
                            />
                        ) : tenantName && tenantName !== 'Home Services' ? (
                            <div className="w-8 h-8 rounded-lg bg-[#6C63FF]/10 text-[#6C63FF] flex items-center justify-center font-bold text-sm transition-transform duration-300 group-hover:scale-105">
                                {tenantName[0].toUpperCase()}
                            </div>
                        ) : null}
                        <span className="text-xl font-bold text-gray-900 tracking-tight transition-colors group-hover:text-gray-700">
                            {tenantName || 'Home Services'}
                        </span>
                    </Link>

                    <nav className="hidden md:flex items-center space-x-8">
                        {tabs
                            .filter(tab => isAuthenticated || tab.internal !== '/bookings')
                            .map(tab => (
                                <Link
                                    key={tab.name}
                                    href={tab.path}
                                    className={`text-sm font-medium transition ${
                                        pathname === tab.internal
                                            ? 'text-[#6C63FF]'
                                            : 'text-gray-600 hover:text-gray-900'
                                    }`}
                                >
                                    {tab.name}
                                </Link>
                            ))}

                        {isAuthenticated ? (
                            <Link
                                href={url('profile')}
                                className="flex items-center gap-2 bg-gray-100 hover:bg-gray-200 px-4 py-2 rounded-full transition"
                            >
                                <User className="w-4 h-4 text-[#6C63FF]" />
                                <span className="text-sm font-semibold text-gray-700">
                                    {customer?.firstName || 'Profile'}
                                </span>
                            </Link>
                        ) : (
                            <Link
                                href={url('login')}
                                className="flex items-center gap-2 bg-[#6C63FF] hover:bg-[#5b54e5] text-white px-5 py-2 rounded-full font-semibold transition"
                            >
                                <User className="w-4 h-4" />
                                <span className="text-sm">Sign In</span>
                            </Link>
                        )}
                    </nav>
                </div>
            </div>
        </header>
    );
}
