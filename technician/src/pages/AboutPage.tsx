import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTechnicianStore } from '../store/technicianStore';
import { Phone, Mail, Building2, ArrowRight, ShieldCheck, Zap, TrendingUp, Compass, User, UserPlus, LogIn } from 'lucide-react';
import apiClient from '../api/client';
import { getTenantFromHost } from '../utils/tenantResolver';

export default function AboutPage() {
    const [activeTab, setActiveTab] = useState<'login' | 'register'>('login');
    
    // Form fields
    const [slug, setSlug] = useState('');
    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [phone, setPhone] = useState('');
    const [email, setEmail] = useState('');
    const [location, setLocation] = useState('');
    const [tenantLocation, setTenantLocation] = useState('');
    const [tenantName, setTenantName] = useState('');
    const [tenantAreas, setTenantAreas] = useState<string[]>([]);
    
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    
    const login = useTechnicianStore((state) => state.login);
    const register = useTechnicianStore((state) => state.register);
    const navigate = useNavigate();

    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        const urlSlug = getTenantFromHost() || params.get('tenant') || params.get('slug');
        if (urlSlug) {
            setSlug(urlSlug.trim().toLowerCase());
        }
    }, []);

    useEffect(() => {
        const verifyTenant = async () => {
            if (!slug.trim()) {
                setTenantLocation('');
                setLocation('');
                setTenantName('');
                setTenantAreas([]);
                return;
            }
            try {
                const r = await apiClient.get(`/public/tenants/verify/${slug.trim().toLowerCase()}`);
                if (r.data.success && r.data.data) {
                    const loc = r.data.data.serviceLocation;
                    const name = r.data.data.name;
                    const areas = r.data.data.serviceAreas || [];
                    setTenantLocation(loc || '');
                    setTenantName(name || '');
                    setTenantAreas(areas);
                    
                    if (areas && areas.length > 0) {
                        setLocation(areas[0]);
                    } else if (loc) {
                        setLocation(loc);
                    } else {
                        setLocation('');
                    }
                } else {
                    setTenantLocation('');
                    setLocation('');
                    setTenantName('');
                    setTenantAreas([]);
                }
            } catch (err) {
                setTenantLocation('');
                setLocation('');
                setTenantName('');
                setTenantAreas([]);
            }
        };
        
        const timeoutId = setTimeout(verifyTenant, 400);
        return () => clearTimeout(timeoutId);
    }, [slug]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            if (activeTab === 'login') {
                await login(phone, email, slug.trim().toLowerCase());
            } else {
                await register(
                    slug.trim().toLowerCase(),
                    firstName.trim(),
                    lastName.trim(),
                    phone.trim(),
                    email.trim().toLowerCase(),
                    location.trim()
                );
            }

            // Redirect directly to dashboard (isolated by subdomain)
            navigate('/dashboard');
        } catch (err: any) {
            setError(err.message || 'Action failed. Please verify your inputs and try again.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/20 to-slate-100 text-slate-800 flex flex-col justify-between relative overflow-hidden font-sans selection:bg-blue-500 selection:text-white">
            {/* Soft high-end ambient glow background */}
            <div className="absolute top-[-20%] left-[-20%] w-[500px] h-[500px] bg-blue-500/5 rounded-full blur-[120px] pointer-events-none"></div>
            <div className="absolute bottom-[-20%] right-[-20%] w-[500px] h-[500px] bg-sky-500/5 rounded-full blur-[120px] pointer-events-none"></div>
            <div className="absolute top-[40%] right-[10%] w-[300px] h-[300px] bg-emerald-500/5 rounded-full blur-[100px] pointer-events-none"></div>

            {/* Header Navigation */}
            <header className="w-full max-w-7xl mx-auto px-6 pt-4 pb-0 flex items-center justify-between z-10">
                <div className="flex items-center gap-3">
                    <span className="text-xl font-bold tracking-tight bg-gradient-to-r from-slate-800 via-slate-900 to-slate-950 bg-clip-text text-transparent">
                        {tenantName ? tenantName : 'Partner Portal'}
                    </span>
                </div>
            </header>

            {/* Main Content Area */}
            <main className="w-full max-w-7xl mx-auto px-6 pt-2 pb-6 md:pt-4 md:pb-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center z-10 flex-grow">
                {/* Left Column: Platform Showcase */}
                <div className="lg:col-span-7 space-y-4 text-left">
                    <div className="space-y-2">
                        <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 border border-blue-100 text-[#1A56FF] text-xs font-bold uppercase tracking-wider shadow-sm">
                            <ShieldCheck className="w-3.5 h-3.5 text-[#1A56FF]" /> Trusted by Thousands of Professionals
                        </span>
                        <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight leading-tight text-slate-900">
                            The Smartest Way to Manage Your{' '}
                            <span className="bg-gradient-to-r from-[#1A56FF] via-[#6B9DFF] to-blue-700 bg-clip-text text-transparent">
                                {tenantName ? tenantName : 'Technician'} Business
                            </span>
                        </h1>
                        <p className="text-slate-500 text-lg leading-relaxed max-w-2xl font-medium">
                            {tenantName ? tenantName : 'Our platform'} matches you with local service jobs, processes secure cashless payouts, and gives you premium digital tools to scale your expertise. Access your specialized corporate tenant portal below.
                        </p>
                    </div>

                    {/* Features Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
                        <div className="p-3.5 rounded-xl bg-white/60 border border-slate-200/80 shadow-sm hover:shadow-md hover:border-indigo-500/20 hover:bg-white transition-all duration-300 group">
                            <div className="flex items-center gap-2.5 mb-2">
                                <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center text-indigo-600 shrink-0 group-hover:scale-110 transition-transform">
                                    <TrendingUp className="w-4 h-4" />
                                </div>
                                <h3 className="text-base font-bold text-slate-800">Track Earnings</h3>
                            </div>
                            <p className="text-slate-500 text-sm leading-relaxed">View job milestones, tip breakdowns, and deposit updates instantly.</p>
                        </div>

                        <div className="p-3.5 rounded-xl bg-white/60 border border-slate-200/80 shadow-sm hover:shadow-md hover:border-indigo-500/20 hover:bg-white transition-all duration-300 group">
                            <div className="flex items-center gap-2.5 mb-2">
                                <div className="w-8 h-8 rounded-lg bg-violet-50 flex items-center justify-center text-violet-600 shrink-0 group-hover:scale-110 transition-transform">
                                    <Compass className="w-4 h-4" />
                                </div>
                                <h3 className="text-base font-bold text-slate-800">Smart Routing</h3>
                            </div>
                            <p className="text-slate-500 text-sm leading-relaxed">Optimize your day with real-time location mapping and smart route guidance.</p>
                        </div>

                        <div className="p-3.5 rounded-xl bg-white/60 border border-slate-200/80 shadow-sm hover:shadow-md hover:border-blue-500/20 hover:bg-white transition-all duration-300 group">
                            <div className="flex items-center gap-2.5 mb-2">
                                <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center text-[#1A56FF] shrink-0 group-hover:scale-110 transition-transform">
                                    <Zap className="w-4 h-4" />
                                </div>
                                <h3 className="text-base font-bold text-slate-800">Instant Dispatch</h3>
                            </div>
                            <p className="text-slate-500 text-sm leading-relaxed">Receive job alerts, customer notes, and updates directly on WhatsApp.</p>
                        </div>

                        <div className="p-3.5 rounded-xl bg-white/60 border border-slate-200/80 shadow-sm hover:shadow-md hover:border-blue-500/20 hover:bg-white transition-all duration-300 group">
                            <div className="flex items-center gap-2.5 mb-2">
                                <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center text-[#1A56FF] shrink-0 group-hover:scale-110 transition-transform">
                                    <Building2 className="w-4 h-4" />
                                </div>
                                <h3 className="text-base font-bold text-slate-800">Corporate Portals</h3>
                            </div>
                            <p className="text-slate-500 text-sm leading-relaxed">Seamlessly log in or sign up under your designated partner company slug.</p>
                        </div>
                    </div>
                </div>

                {/* Right Column: Dynamic Tenant Login / Register Card */}
                <div className="lg:col-span-5 w-full">
                    <div className="bg-white/95 border border-slate-200/80 shadow-xl rounded-[28px] p-6 sm:p-8 backdrop-blur-xl relative">
                        {/* Soft glow accent inside the card */}
                        <div className="absolute top-0 right-0 w-24 h-24 bg-blue-500/5 rounded-full blur-2xl pointer-events-none"></div>

                        {/* Tabs Navigation */}
                        <div className="flex p-1 bg-slate-100 rounded-xl border border-slate-200/60 mb-4">
                            <button
                                type="button"
                                onClick={() => { setActiveTab('login'); setError(''); }}
                                className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-bold rounded-lg transition-all duration-300 cursor-pointer ${
                                    activeTab === 'login'
                                        ? 'bg-white text-[#1A56FF] shadow-sm border border-slate-200/30'
                                        : 'text-slate-500 hover:text-slate-700'
                                }`}
                            >
                                <LogIn className="w-3.5 h-3.5" />
                                Login Slug
                            </button>
                            <button
                                type="button"
                                onClick={() => { setActiveTab('register'); setError(''); }}
                                className={`flex-1 flex items-center justify-center gap-2 py-2 text-xs font-bold rounded-lg transition-all duration-300 cursor-pointer ${
                                    activeTab === 'register'
                                        ? 'bg-white text-[#1A56FF] shadow-sm border border-slate-200/30'
                                        : 'text-slate-500 hover:text-slate-700'
                                }`}
                            >
                                <UserPlus className="w-3.5 h-3.5" />
                                Create Account
                            </button>
                        </div>

                        <div className="text-center mb-4">
                            <h2 className="text-2xl font-bold text-slate-800">
                                {activeTab === 'login' ? 'Tenant Portal Login' : 'Partner Registration'}
                            </h2>
                            <p className="text-slate-500 text-xs mt-1 font-medium">
                                {activeTab === 'login'
                                    ? 'Specify your company slug and credentials to login'
                                    : 'Register as an authorized technician under your company'}
                            </p>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-4">
                             {/* Registration Fields (Only visible on Register tab) */}
                            {activeTab === 'register' && (
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5 pl-1">
                                            First Name
                                        </label>
                                        <div className="relative">
                                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                                <User className="h-4 w-4 text-[#1A56FF]" />
                                            </div>
                                            <input
                                                type="text"
                                                value={firstName}
                                                onChange={(e) => setFirstName(e.target.value)}
                                                placeholder="First Name"
                                                className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#1A56FF] focus:bg-white transition-all font-bold text-base"
                                                required
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5 pl-1">
                                            Last Name
                                        </label>
                                        <div className="relative">
                                            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                                <User className="h-4 w-4 text-[#1A56FF]" />
                                            </div>
                                            <input
                                                type="text"
                                                value={lastName}
                                                onChange={(e) => setLastName(e.target.value)}
                                                placeholder="Last Name"
                                                className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#1A56FF] focus:bg-white transition-all font-bold text-base"
                                                required
                                            />
                                        </div>
                                    </div>
                                </div>
                            )}

                            {/* Mobile Number Field */}
                            <div>
                                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5 pl-1">
                                    Mobile Number
                                </label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                        <Phone className="h-4 w-4 text-[#1A56FF]" />
                                    </div>
                                    <input
                                        type="tel"
                                        value={phone}
                                        onChange={(e) => setPhone(e.target.value)}
                                        placeholder="e.g. 9876543210"
                                        className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#1A56FF] focus:bg-white transition-all font-bold text-base"
                                        required
                                    />
                                </div>
                            </div>
 
                             {/* Email Address Field */}
                            <div>
                                <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5 pl-1">
                                    Email Address
                                </label>
                                <div className="relative">
                                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                        <Mail className="h-4 w-4 text-[#1A56FF]" />
                                    </div>
                                    <input
                                        type="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder="name@company.com"
                                        className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#1A56FF] focus:bg-white transition-all font-bold text-base"
                                        required
                                    />
                                </div>
                            </div>

                            {/* Service Location Field (Only visible on Register tab) */}
                            {activeTab === 'register' && (
                                <div>
                                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 mb-1.5 pl-1">
                                        Service Location
                                    </label>
                                    <div className="relative">
                                        <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                                            <Compass className="h-4 w-4 text-[#1A56FF]" />
                                        </div>
                                        <select
                                            value={location}
                                            onChange={(e) => setLocation(e.target.value)}
                                            className="w-full pl-11 pr-4 py-3 bg-slate-50 border border-slate-200 text-slate-900 placeholder-slate-400 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#1A56FF] focus:bg-white transition-all font-bold text-base appearance-none cursor-pointer"
                                            required
                                        >
                                            {tenantAreas && tenantAreas.length > 0 ? (
                                                tenantAreas.map(area => (
                                                    <option key={area} value={area}>{area}</option>
                                                ))
                                            ) : tenantLocation ? (
                                                <option value={tenantLocation}>{tenantLocation}</option>
                                            ) : (
                                                <option value="" disabled>Please enter a valid company slug first</option>
                                            )}
                                        </select>
                                    </div>
                                </div>
                            )}

                            {error && (
                                <div className="bg-red-50 border border-red-200 text-red-600 px-3.5 py-2.5 rounded-xl text-xs font-bold leading-relaxed">
                                    {error}
                                </div>
                            )}

                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full mt-2 py-3.5 bg-gradient-to-r from-[#1A56FF] to-[#3B82F6] hover:from-[#1040CC] hover:to-[#2563EB] text-white font-bold rounded-xl shadow-lg shadow-blue-600/10 hover:shadow-blue-600/20 hover:-translate-y-0.5 transition-all duration-300 flex items-center justify-center gap-2 group cursor-pointer border-none text-sm disabled:opacity-75 disabled:cursor-not-allowed"
                            >
                                {loading
                                    ? (activeTab === 'login' ? 'Logging in...' : 'Registering...')
                                    : (activeTab === 'login' ? 'Sign In as Technician' : 'Create Account & Onboard')}
                                {!loading && <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />}
                            </button>
                        </form>
                    </div>
                </div>
            </main>

            {/* Footer */}
            <footer className="w-full border-t border-slate-200/80 py-3 text-center z-10">
                <p className="text-slate-400 text-xs font-semibold">
                    &copy; {new Date().getFullYear()} {tenantName ? tenantName : 'Partner Platform'}. All rights reserved. Professional Network.
                </p>
            </footer>
        </div>
    );
}
