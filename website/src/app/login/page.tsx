'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useCustomerAuth } from '@/hooks/useCustomerAuth';
import api from '@/api/client';
import { getTenantFromHost } from '../../utils/tenantResolver';
import { getTenantSlugClient } from '../../utils/tenantClient';

// Save tenant slug to cookie so all subsequent requests use the right tenant
const saveTenantCookie = (slug: string) => {
    if (slug) {
        const expires = new Date();
        expires.setDate(expires.getDate() + 30);
        document.cookie = `tenant-slug=${slug}; path=/; expires=${expires.toUTCString()}`;
    }
};

export default function LoginPage() {
    const [isLogin, setIsLogin] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);
    const { login, isAuthenticated } = useCustomerAuth();
    const router = useRouter();

    const [formData, setFormData] = useState({
        email: '',
        password: '',
        firstName: '',
        lastName: '',
        phone: '',
        whatsappNumber: '',
        city: '',
        tenantSlug: ''
    });

    const [locations, setLocations] = useState<string[]>([]);

    // Redirect if already logged in
    useEffect(() => {
        if (isAuthenticated) {
            router.push('/');
        }
    }, [isAuthenticated, router]);

    // Fetch available cities from tenants
    useEffect(() => {
        const fetchLocations = async () => {
            try {
                const response = await api.get('/public/locations');
                if (response.data.success) {
                    const fetchedCities = response.data.data;
                    setLocations(fetchedCities);
                }
            } catch (err) {
                console.error('Failed to fetch active cities', err);
            }
        };
        fetchLocations();

        // Check subdomain or query parameters for tenant slug
        const params = new URLSearchParams(window.location.search);
        const urlSlug = getTenantFromHost() || params.get('tenant') || params.get('slug') || getTenantSlugClient();
        if (urlSlug) {
            const cleanSlug = urlSlug.trim().toLowerCase();
            setFormData(prev => ({ ...prev, tenantSlug: cleanSlug }));
            saveTenantCookie(cleanSlug);
        }
    }, []);

    if (isAuthenticated) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError(null);
        setLoading(true);

        try {
            if (isLogin) {
                const response = await api.post('/auth/customer/login-email', {
                    email: formData.email,
                    password: formData.password,
                    city: formData.city
                });
                saveTenantCookie(formData.tenantSlug);
                login(response.data.data.customer);
            } else {
                const response = await api.post('/auth/customer/register', {
                    email: formData.email || undefined,
                    password: formData.password,
                    firstName: formData.firstName,
                    lastName: formData.lastName,
                    phone: formData.phone,
                    whatsappNumber: formData.whatsappNumber || undefined,
                    city: formData.city
                });
                saveTenantCookie(formData.tenantSlug);
                login(response.data.data.customer);
            }
            const params = new URLSearchParams(window.location.search);
            const redirectTo = params.get('redirect') || '/';
            router.push(redirectTo);
        } catch (err: any) {
            setError(err.response?.data?.error || 'Authentication failed');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8 bg-gray-50">
            <div className="max-w-md w-full space-y-8 glass-card p-10 bg-white shadow-2xl rounded-3xl border border-white/20">
                <div>
                    <h2 className="mt-2 text-center text-4xl font-extrabold text-gray-900 tracking-tight">
                        {isLogin ? 'Welcome Back' : 'Create Account'}
                    </h2>
                    <p className="mt-4 text-center text-sm text-gray-600">
                        {isLogin ? 'Don\'t have an account? ' : 'Already have an account? '}
                        <button
                            onClick={() => {
                                setIsLogin(!isLogin);
                                setError(null);
                            }}
                            className="text-base font-extrabold text-[#6C63FF] hover:text-[#5b54e5] transition-colors ml-1"
                        >
                            {isLogin ? 'Sign up here' : 'Sign in here'}
                        </button>
                    </p>
                </div>

                {error && (
                    <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-md">
                        <p className="text-sm text-red-700">{error}</p>
                    </div>
                )}

                <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
                    <div className="space-y-4">
                        {!isLogin && (
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">First Name <span className="text-red-500">*</span></label>
                                    <input required type="text" placeholder="John" className="appearance-none block w-full px-4 py-3.5 text-lg font-medium border border-gray-200 rounded-xl focus:outline-none focus:ring-4 focus:ring-[#6C63FF]/20 focus:border-[#6C63FF] transition-all bg-gray-50/50"
                                        value={formData.firstName} onChange={e => setFormData({ ...formData, firstName: e.target.value })} />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Last Name</label>
                                    <input type="text" placeholder="Doe" className="appearance-none block w-full px-4 py-3.5 text-lg font-medium border border-gray-200 rounded-xl focus:outline-none focus:ring-4 focus:ring-[#6C63FF]/20 focus:border-[#6C63FF] transition-all bg-gray-50/50"
                                        value={formData.lastName} onChange={e => setFormData({ ...formData, lastName: e.target.value })} />
                                </div>
                            </div>
                        )}

                        {!isLogin && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Phone Number <span className="text-red-500">*</span></label>
                                    <input required type="tel" placeholder="+91 98765 43210" className="appearance-none block w-full px-4 py-3.5 text-lg font-medium border border-gray-200 rounded-xl focus:outline-none focus:ring-4 focus:ring-[#6C63FF]/20 focus:border-[#6C63FF] transition-all bg-gray-50/50"
                                        value={formData.phone} onChange={e => setFormData({ ...formData, phone: e.target.value })} />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">WhatsApp</label>
                                    <input type="tel" placeholder="+91 98765 43210" className="appearance-none block w-full px-4 py-3.5 text-lg font-medium border border-gray-200 rounded-xl focus:outline-none focus:ring-4 focus:ring-[#6C63FF]/20 focus:border-[#6C63FF] transition-all bg-gray-50/50"
                                        value={formData.whatsappNumber || ''} onChange={e => setFormData({ ...formData, whatsappNumber: e.target.value })} />
                                </div>
                            </div>
                        )}

                        <div>
                            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Email Address {isLogin && <span className="text-red-500">*</span>}</label>
                            <input type="email" placeholder="email@example.com" className="appearance-none block w-full px-4 py-3.5 text-lg font-medium border border-gray-200 rounded-xl focus:outline-none focus:ring-4 focus:ring-[#6C63FF]/20 focus:border-[#6C63FF] transition-all bg-gray-50/50"
                                value={formData.email} onChange={e => setFormData({ ...formData, email: e.target.value })} />
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Password <span className="text-red-500">*</span></label>
                            <input required type="password" placeholder="••••••••" className="appearance-none block w-full px-4 py-3.5 text-lg font-medium border border-gray-200 rounded-xl focus:outline-none focus:ring-4 focus:ring-[#6C63FF]/20 focus:border-[#6C63FF] transition-all bg-gray-50/50"
                                value={formData.password} onChange={e => setFormData({ ...formData, password: e.target.value })} />
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-gray-500 uppercase mb-1">Your City <span className="text-red-500">*</span></label>
                            <select 
                                required 
                                className="appearance-none block w-full px-4 py-3.5 text-lg font-medium border border-gray-200 rounded-xl focus:outline-none focus:ring-4 focus:ring-[#6C63FF]/20 focus:border-[#6C63FF] transition-all bg-gray-50/50 cursor-pointer"
                                value={formData.city} 
                                onChange={e => setFormData({ ...formData, city: e.target.value })}
                            >
                                <option value="">Select City</option>
                                {locations.length === 0 ? (
                                    <option value="" disabled>Loading locations...</option>
                                ) : (
                                    locations.map((loc) => (
                                        <option key={loc} value={loc}>
                                            {loc}
                                        </option>
                                    ))
                                )}
                            </select>
                        </div>

                    </div>

                    <div>
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full btn-primary flex justify-center py-4 rounded-2xl text-lg font-bold shadow-xl disabled:opacity-50 disabled:cursor-not-allowed transition-all hover:scale-[1.02] active:scale-[0.98]"
                        >
                            {loading ? (
                                <span className="flex items-center gap-2">
                                    <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                                    </svg>
                                    Processing...
                                </span>
                            ) : (isLogin ? 'Sign In' : 'Create Account')}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
