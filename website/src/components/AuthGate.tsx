'use client';

import { useState, useEffect } from 'react';
import { useCustomerAuth } from '@/hooks/useCustomerAuth';
import { Shield, Sparkles, Building2, Mail, Lock, Phone, ArrowRight, ChevronLeft, LogIn, Award, Heart, Star } from 'lucide-react';
import api from '@/api/client';
import { getTenantFromHost } from '../utils/tenantResolver';

interface TenantInfo {
    id: string;
    name: string;
    slug: string;
    serviceLocation?: string;
    serviceAreas?: string[];
}

export default function AuthGate({ children }: { children: React.ReactNode }) {
    const { isAuthenticated, login, isInitialized, initializeAuth } = useCustomerAuth();

    const [mounted, setMounted] = useState(false);
    const [step, setStep] = useState<1 | 2>(2);
    const [slug, setSlug] = useState('');
    const [tenant, setTenant] = useState<TenantInfo | null>(null);
    const [isLogin, setIsLogin] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const [locations, setLocations] = useState<string[]>([]);

    const [formData, setFormData] = useState({
        email: '',
        password: '',
        firstName: '',
        lastName: '',
        phone: '',
        whatsappNumber: '',
        city: ''
    });

    useEffect(() => {
        setMounted(true);
        initializeAuth();

        // Fetch available service locations as a broad fallback
        api.get('/public/locations')
            .then(res => {
                if (res.data.success && res.data.data.length > 0) {
                    setLocations(res.data.data);
                    setFormData(prev => ({ ...prev, city: res.data.data[0] }));
                }
            })
            .catch(() => {});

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

                    // Override location dropdown list with specific tenant's service coverage areas
                    if (verifiedTenant.serviceAreas && Array.isArray(verifiedTenant.serviceAreas) && verifiedTenant.serviceAreas.length > 0) {
                        setLocations(verifiedTenant.serviceAreas);
                        setFormData(prev => ({ ...prev, city: verifiedTenant.serviceAreas[0] }));
                    } else if (verifiedTenant.serviceLocation) {
                        setLocations([verifiedTenant.serviceLocation]);
                        setFormData(prev => ({ ...prev, city: verifiedTenant.serviceLocation }));
                    }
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
    }, [initializeAuth]);

    const isPublicPath = () => {
        if (typeof window === 'undefined') return true;
        const pathname = window.location.pathname.toLowerCase();
        
        // Root path is public
        if (pathname === '/') return true;
        
        // Exact public pages
        if (['/about', '/services', '/service', '/login'].includes(pathname)) return true;
        
        // Nested services (e.g. /services/cleaning-service-id) are public
        if (pathname.startsWith('/services/') || pathname.startsWith('/service/')) return true;
        
        return false;
    };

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

    // ── Handlers ──────────────────────────────────────────────────────────────

    const handleAuth = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setLoading(true);
        if (!tenant) {
            setError('Tenant information is missing.');
            setLoading(false);
            return;
        }
        try {
            document.cookie = `tenant-slug=${tenant.slug}; path=/; max-age=31536000; SameSite=Lax`;
            let response;
            if (isLogin) {
                response = await api.post(
                    '/auth/customer/login-email',
                    { email: formData.email, password: formData.password, city: formData.city }
                );
            } else {
                response = await api.post(
                    '/auth/customer/register',
                    {
                        email: formData.email || undefined,
                        password: formData.password,
                        firstName: formData.firstName,
                        lastName: formData.lastName,
                        phone: formData.phone,
                        whatsappNumber: formData.whatsappNumber || undefined,
                        city: formData.city
                    }
                );
            }
            if (response.data.success) {
                const customer = response.data.data.customer;
                login(customer);
                // Redirect to root page on current subdomain
                window.location.href = '/';

            } else {
                setError(response.data.error || 'Authentication failed');
            }
        } catch (err: any) {
            setError(err.response?.data?.error || 'Authentication failed. Please verify your credentials.');
        } finally {
            setLoading(false);
        }
    };

    // ── Login Gate UI ─────────────────────────────────────────────────────────

    return (
        <div className="min-h-screen bg-gradient-to-br from-[#F8FAFC] via-[#F1F5F9] to-[#E2E8F0] flex items-center justify-center py-6 px-4 sm:px-6 lg:px-8 relative overflow-hidden font-sans text-slate-800">

            {/* Ambient glows */}
            <div className="absolute top-[-10%] left-[-10%] w-[45vw] h-[45vw] rounded-full bg-[#6C63FF]/5 blur-[130px] pointer-events-none" />
            <div className="absolute bottom-[-10%] right-[-10%] w-[45vw] h-[45vw] rounded-full bg-[#FF6B6B]/4 blur-[130px] pointer-events-none" />

            <div className="max-w-6xl w-full grid grid-cols-1 lg:grid-cols-12 gap-12 items-center relative z-10 py-4">

                {/* ── LEFT: Marketing Column ── */}
                <div className="lg:col-span-7 space-y-8 text-left lg:pr-6">
                    <div className="inline-flex items-center gap-2 bg-[#6C63FF]/10 border border-[#6C63FF]/20 rounded-full px-4 py-1.5 text-xs font-semibold text-[#6C63FF]">
                        <Sparkles className="w-3.5 h-3.5 text-[#6C63FF]" /> Voted #1 Home Service Platform
                    </div>

                    <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-tight font-serif text-slate-900">
                        The Home Care <br />
                        You Deserve, <br />
                        <span className="text-[#6C63FF]">Delivered with Love.</span>
                    </h1>

                    <p className="text-base text-slate-600 max-w-xl leading-relaxed">
                        Our platform connects you with handpicked, vetted, and highly qualified household professionals. From deep cleaning and prompt plumbing to certified electrics and home salon wellness.
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-4 border-t border-slate-200">
                        <div className="flex gap-3">
                            <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-emerald-600 shadow-sm">
                                <Shield className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="text-sm font-bold text-slate-800">Fully Vetted Pros</h3>
                                <p className="text-xs text-slate-500 mt-0.5">Strict background checks and skills screening.</p>
                            </div>
                        </div>
                        <div className="flex gap-3">
                            <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-amber-500 shadow-sm">
                                <Star className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="text-sm font-bold text-slate-800">4.9★ Average Rating</h3>
                                <p className="text-xs text-slate-500 mt-0.5">Highly rated for safety, efficiency, and quality.</p>
                            </div>
                        </div>
                        <div className="flex gap-3">
                            <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-[#6C63FF] shadow-sm">
                                <Award className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="text-sm font-bold text-slate-800">Service Guarantee</h3>
                                <p className="text-xs text-slate-500 mt-0.5">We stand by our work. Complete satisfaction or free fix.</p>
                            </div>
                        </div>
                        <div className="flex gap-3">
                            <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 flex items-center justify-center text-pink-500 shadow-sm">
                                <Heart className="w-5 h-5" />
                            </div>
                            <div>
                                <h3 className="text-sm font-bold text-slate-800">Built for Comfort</h3>
                                <p className="text-xs text-slate-500 mt-0.5">Book and manage at your absolute convenience.</p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* ── RIGHT: Auth Card ── */}
                <div className="lg:col-span-5 w-full">
                    <div className="text-center mb-6 lg:hidden">
                        <h1 className="text-3xl font-black text-slate-900">{tenant?.name ? tenant.name : 'Service Portal'}</h1>
                    </div>

                    <div className="bg-white border border-slate-200/80 shadow-2xl rounded-[32px] p-8 md:p-10 relative overflow-hidden">

                        {error && (
                            <div className="bg-red-50 border border-red-200 text-red-700 text-xs font-semibold p-4 rounded-2xl mb-6 flex items-start gap-2.5">
                                <span className="text-sm">⚠️</span>
                                <p className="leading-normal">{error}</p>
                            </div>
                        )}

                        {/* ── Login / Register ── */}
                        <div className="space-y-6">
                            {/* Header */}
                            <div className="flex items-center justify-end pb-4 border-b border-slate-100">
                                <span className="text-[9px] font-black tracking-widest uppercase bg-[#6C63FF]/10 text-[#6C63FF] px-2.5 py-0.5 rounded-full border border-[#6C63FF]/20">
                                    🏢 {tenant?.name || 'Verified'}
                                </span>
                            </div>

                            <div className="space-y-1">
                                <h2 className="text-xl font-bold tracking-tight text-slate-800">
                                    {isLogin ? 'Welcome Back' : 'Create Account'}
                                </h2>
                                <p className="text-xs text-slate-500 leading-normal">
                                    {isLogin
                                        ? `Log in to access your dashboard at ${tenant?.name}.`
                                        : `Sign up today to book verified pros at ${tenant?.name}.`
                                    }
                                </p>
                            </div>

                            <form onSubmit={handleAuth} className="space-y-4">
                                {/* Name fields – register only */}
                                {!isLogin && (
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">First Name <span className="text-red-500">*</span></label>
                                            <input
                                                type="text" required placeholder="John"
                                                value={formData.firstName}
                                                onChange={e => setFormData({ ...formData, firstName: e.target.value })}
                                                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#6C63FF]/30 focus:border-[#6C63FF] transition-all text-slate-800 placeholder-slate-400 text-xs font-semibold"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">Last Name</label>
                                            <input
                                                type="text" placeholder="Doe"
                                                value={formData.lastName}
                                                onChange={e => setFormData({ ...formData, lastName: e.target.value })}
                                                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#6C63FF]/30 focus:border-[#6C63FF] transition-all text-slate-800 placeholder-slate-400 text-xs font-semibold"
                                            />
                                        </div>
                                    </div>
                                )}

                                {/* Phone – register only */}
                                {!isLogin && (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">Phone Number <span className="text-red-500">*</span></label>
                                            <div className="relative">
                                                <input
                                                    type="tel" required placeholder="+91 98765 43210"
                                                    value={formData.phone}
                                                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                                                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#6C63FF]/30 focus:border-[#6C63FF] transition-all text-slate-800 placeholder-slate-400 text-xs font-semibold pl-10"
                                                />
                                                <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                            </div>
                                        </div>
                                        <div>
                                            <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">WhatsApp Number</label>
                                            <div className="relative">
                                                <input
                                                    type="tel" placeholder="+91 98765 43210"
                                                    value={formData.whatsappNumber || ''}
                                                    onChange={e => setFormData({ ...formData, whatsappNumber: e.target.value })}
                                                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#6C63FF]/30 focus:border-[#6C63FF] transition-all text-slate-800 placeholder-slate-400 text-xs font-semibold pl-10"
                                                />
                                                <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                            </div>
                                        </div>
                                    </div>
                                )}

                                {/* Email */}
                                <div>
                                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">Email Address {isLogin && <span className="text-red-500">*</span>}</label>
                                    <div className="relative">
                                        <input
                                            type="email" placeholder="john@example.com"
                                            value={formData.email}
                                            onChange={e => setFormData({ ...formData, email: e.target.value })}
                                            className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#6C63FF]/30 focus:border-[#6C63FF] transition-all text-slate-800 placeholder-slate-400 text-xs font-semibold pl-10"
                                        />
                                        <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                    </div>
                                </div>

                                {/* Password */}
                                <div>
                                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">Password <span className="text-red-500">*</span></label>
                                    <div className="relative">
                                        <input
                                            type="password" required placeholder="••••••••"
                                            value={formData.password}
                                            onChange={e => setFormData({ ...formData, password: e.target.value })}
                                            className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#6C63FF]/30 focus:border-[#6C63FF] transition-all text-slate-800 placeholder-slate-400 text-xs font-semibold pl-10"
                                        />
                                        <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                                    </div>
                                </div>

                                {/* City / Location */}
                                <div>
                                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 mb-1.5">Your City <span className="text-red-500">*</span></label>
                                    <div className="relative">
                                        <select
                                            required
                                            value={formData.city}
                                            onChange={e => setFormData({ ...formData, city: e.target.value })}
                                            className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#6C63FF]/30 focus:border-[#6C63FF] transition-all text-slate-800 text-xs font-semibold cursor-pointer pl-10 appearance-none"
                                        >
                                            {locations.length === 0 ? (
                                                <option value="">Loading locations...</option>
                                            ) : (
                                                locations.map(loc => (
                                                    <option key={loc} value={loc}>{loc}</option>
                                                ))
                                            )}
                                        </select>
                                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm pointer-events-none">📍</span>
                                        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none text-[10px]">▼</span>
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full bg-[#6C63FF] hover:bg-[#5b54e5] text-white py-4 rounded-2xl text-sm font-black shadow-lg shadow-[#6C63FF]/30 disabled:opacity-50 transition-all flex items-center justify-center gap-2 active:scale-95 cursor-pointer border-none mt-2"
                                >
                                    {loading ? 'Processing...' : (
                                        <><LogIn className="w-4 h-4" /> {isLogin ? 'Sign In' : 'Create Account'}</>
                                    )}
                                </button>
                            </form>

                            <div className="text-center pt-2">
                                <p className="text-xs text-slate-500">
                                    {isLogin ? "Don't have an account? " : "Already have an account? "}
                                    <button
                                        type="button"
                                        onClick={() => { setIsLogin(!isLogin); setError(null); }}
                                        className="font-black text-[#6C63FF] hover:text-[#5b54e5] bg-transparent border-none transition cursor-pointer"
                                    >
                                        {isLogin ? 'Create Account' : 'Sign in here'}
                                    </button>
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
