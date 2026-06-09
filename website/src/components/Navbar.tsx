'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { User } from 'lucide-react';
import { useCustomerAuth } from '@/hooks/useCustomerAuth';
import { useTenantUrl } from '@/hooks/useTenantUrl';
import { useEffect, useState } from 'react';
import axios from 'axios';

export default function Navbar() {
    const pathname = usePathname();
    const { customer, isAuthenticated } = useCustomerAuth();
    const url = useTenantUrl();
    const [tenantName, setTenantName] = useState<string | null>(null);

    useEffect(() => {
        // Resolve tenant name from cookie or URL
        const match = document.cookie.match(/(?:^| )tenant-slug=([^;]+)/);
        const slug = match ? match[1] : null;
        if (!slug || slug === 'demo') return;
        axios.get(`http://localhost:3000/api/v1/public/tenants/verify/${slug}`)
            .then(res => {
                if (res.data.success && res.data.data?.name) {
                    setTenantName(res.data.data.name);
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
                    <Link href={url()} className="flex items-center gap-2.5">
                        <span className="text-xl font-bold text-gray-900 tracking-tight">
                            {tenantName ? tenantName : 'Home Services'}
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
