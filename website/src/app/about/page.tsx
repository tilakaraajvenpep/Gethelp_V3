'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useTenantUrl } from '@/hooks/useTenantUrl';
import { ArrowLeft, CheckCircle, Users, Shield, Clock } from 'lucide-react';
import api from '@/api/client';

import { getTenantFromHost } from '@/utils/tenantResolver';

function getTenantSlugFromCookie(): string {
    if (typeof document === 'undefined') return 'demo';
    const match = document.cookie.match(new RegExp('(^| )tenant-slug=([^;]+)'));
    return match ? match[2] : 'demo';
}

export default function AboutPage() {
    const url = useTenantUrl();
    const [tenantName, setTenantName] = useState<string | null>(null);
    const [logoUrl, setLogoUrl] = useState<string | null>(null);

    useEffect(() => {
        const hostSlug = getTenantFromHost();
        const cookieSlug = getTenantSlugFromCookie();
        const slug = hostSlug || cookieSlug;
        if (!slug || slug === 'demo') return;
        api.get(`/public/tenants/verify/${slug}`)
            .then(res => {
                if (res.data.success && res.data.data) {
                    const name = res.data.data.name;
                    const logo = res.data.data.logoUrl;
                    setTenantName(name);
                    if (logo) {
                        if (logo.startsWith('http://') || logo.startsWith('https://') || logo.startsWith('data:')) {
                            setLogoUrl(logo);
                        } else {
                            setLogoUrl(`http://localhost:3000${logo.startsWith('/') ? '' : '/'}${logo}`);
                        }
                    } else {
                        setLogoUrl(null);
                    }
                }
            })
            .catch(() => {});
    }, []);

    const name = tenantName || 'Service Platform';

    return (
        <div className="min-h-screen bg-white">
            {/* Header */}
            <header className="bg-white shadow-sm sticky top-0 z-50">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
                    <div className="flex justify-between items-center">
                        <Link href={url()} className="flex items-center gap-2 text-gray-700 hover:text-blue-600">
                            <ArrowLeft className="w-5 h-5" />
                            Back to Home
                        </Link>
                        <div className="flex items-center space-x-2">
                            {logoUrl && (
                                <img
                                    src={logoUrl}
                                    alt={name}
                                    className="w-8 h-8 rounded-lg object-cover border border-gray-200/80 shadow-sm"
                                />
                            )}
                            <span className="text-xl font-bold text-gray-900">{name}</span>
                        </div>
                    </div>
                </div>
            </header>

            {/* Hero Section */}
            <section className="bg-blue-50 py-20">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
                    <h1 className="text-4xl md:text-5xl font-bold text-gray-900 mb-6">
                        About {name}
                    </h1>
                    <p className="text-xl text-gray-600 max-w-2xl mx-auto">
                        We're on a mission to make home services reliable, affordable, and accessible to everyone.
                    </p>
                </div>
            </section>

            {/* Story Section */}
            <section className="py-16">
                <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
                    <h2 className="text-3xl font-bold text-gray-900 mb-6">Our Story</h2>
                    <div className="prose prose-lg text-gray-600">
                        <p className="mb-4">
                            Founded in 2024, {name} started with a simple observation: finding a reliable plumber or electrician shouldn't be a hassle. We saw people struggling with unverified technicians, opaque pricing, and scheduling conflicts.
                        </p>
                        <p className="mb-4">
                            We built {name} to bridge the gap between skilled professionals and homeowners who need their expertise. By leveraging technology, we ensure fair pricing for customers and consistent work for technicians.
                        </p>
                        <p>
                            Today, we serve thousands of customers with a network of verified professionals across plumbing, electrical, appliance repair, and beauty services.
                        </p>
                    </div>
                </div>
            </section>

            {/* Values Section */}
            <section className="bg-gray-50 py-16">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                    <h2 className="text-3xl font-bold text-gray-900 text-center mb-12">Why Choose Us</h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                        <div className="bg-white p-6 rounded-xl shadow-sm">
                            <div className="w-12 h-12 bg-blue-100 rounded-lg flex items-center justify-center mb-4">
                                <Shield className="w-6 h-6 text-blue-600" />
                            </div>
                            <h3 className="text-xl font-bold text-gray-900 mb-2">Verified Experts</h3>
                            <p className="text-gray-600">Every professional undergoes a strict background check and skill assessment.</p>
                        </div>
                        <div className="bg-white p-6 rounded-xl shadow-sm">
                            <div className="w-12 h-12 bg-green-100 rounded-lg flex items-center justify-center mb-4">
                                <CheckCircle className="w-6 h-6 text-green-600" />
                            </div>
                            <h3 className="text-xl font-bold text-gray-900 mb-2">Quality Guarantee</h3>
                            <p className="text-gray-600">We stand by our work. If you're not satisfied, we'll make it right.</p>
                        </div>
                        <div className="bg-white p-6 rounded-xl shadow-sm">
                            <div className="w-12 h-12 bg-purple-100 rounded-lg flex items-center justify-center mb-4">
                                <Users className="w-6 h-6 text-purple-600" />
                            </div>
                            <h3 className="text-xl font-bold text-gray-900 mb-2">Customer First</h3>
                            <p className="text-gray-600">Our support team is available 7 days a week to assist you.</p>
                        </div>
                        <div className="bg-white p-6 rounded-xl shadow-sm">
                            <div className="w-12 h-12 bg-yellow-100 rounded-lg flex items-center justify-center mb-4">
                                <Clock className="w-6 h-6 text-yellow-600" />
                            </div>
                            <h3 className="text-xl font-bold text-gray-900 mb-2">On-Time Service</h3>
                            <p className="text-gray-600">We respect your time. Our professionals arrive as scheduled.</p>
                        </div>
                    </div>
                </div>
            </section>
        </div>
    );
}
