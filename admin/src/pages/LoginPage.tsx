import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import api, { setTokens } from '../api/client'
import { User as UserIcon, Lock, ArrowRight, Loader2 } from 'lucide-react'
import { getTenantFromHost } from '../utils/tenantResolver'

export default function LoginPage() {
    const navigate = useNavigate()
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const { login } = useAuth()

    const [tenantName, setTenantName] = useState<string | null>(null)
    const [verifyingTenant, setVerifyingTenant] = useState(false)
    const [tenantError, setTenantError] = useState<string | null>(null)

    useEffect(() => {
        const slug = getTenantFromHost();
        if (slug) {
            setVerifyingTenant(true);
            api.get(`/public/tenants/verify/${slug}`)
                .then(res => {
                    if (res.data.success && res.data.data) {
                        setTenantName(res.data.data.name);
                    }
                })
                .catch(err => {
                    setTenantError(err.response?.data?.error || `Company "${slug}" not found or inactive.`);
                })
                .finally(() => {
                    setVerifyingTenant(false);
                });
        }
    }, []);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setLoading(true)
        setError('')

        try {
            const response = await api.post('/auth/login', { email, password })
            const { user, accessToken, refreshToken } = response.data.data
            // Store tokens for header-based auth (cookies may be blocked on localhost subdomains)
            if (accessToken) {
                setTokens(accessToken, refreshToken || null)
            }
            login(user)
            // Redirect to root route (both Super Admin and Tenant Admin are isolated by domain)
            navigate('/')
        } catch (err: any) {
            const errorData = err.response?.data;
            if (errorData?.redirectTo) {
                setError('Redirecting to your company workspace login...');
                setTimeout(() => {
                    window.location.href = errorData.redirectTo;
                }, 1500);
            } else {
                setError(errorData?.error || 'Login failed. Please check your credentials.');
            }
        } finally {
            setLoading(false)
        }
    }

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 via-slate-100 to-slate-200 flex items-center justify-center p-6 relative overflow-hidden">
            {/* Background decorative elements */}
            <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
                <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-blue-600/5 rounded-full blur-[120px]"></div>
                <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-red-600/5 rounded-full blur-[120px]"></div>
            </div>

            <div className="w-full max-w-[440px] relative z-10 animate-fade-in">
                <div className="bg-white/95 backdrop-blur-2xl border border-slate-200 rounded-[32px] shadow-2xl p-10">
                    <div className="text-center mb-10">
                        {verifyingTenant ? (
                            <div className="w-20 h-20 mx-auto rounded-3xl flex items-center justify-center mb-6 shadow-2xl bg-slate-100">
                                <Loader2 className="w-10 h-10 text-blue-600 animate-spin" />
                            </div>
                        ) : (
                            <div className="w-20 h-20 mx-auto rounded-3xl flex items-center justify-center mb-6 shadow-2xl bg-blue-600 shadow-blue-600/20">
                                <UserIcon className="text-white w-10 h-10" />
                            </div>
                        )}
                        <h1 className="text-3xl font-black text-slate-900 tracking-tight mb-2">
                            {verifyingTenant ? 'Verifying Workspace' : tenantName ? tenantName : 'GetHelp Admin'}
                        </h1>
                        <p className="text-slate-500 font-medium italic">
                            {tenantName ? 'Dedicated Tenant Portal' : 'Control your service platform with precision'}
                        </p>
                        {tenantError && (
                            <div className="mt-4 bg-red-500/10 border border-red-500/20 text-red-600 px-4 py-2 rounded-xl text-xs font-bold animate-shake">
                                {tenantError}
                            </div>
                        )}
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-5" autoComplete="off">
                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">
                                Email Address
                            </label>
                            <div className="relative group">
                                <UserIcon className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl pl-12 pr-4 py-4 text-slate-800 placeholder:text-slate-400 outline-none transition-all font-bold focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                                    placeholder="name@company.com"
                                    autoComplete="off"
                                    required
                                />
                            </div>
                        </div>

                        <div className="space-y-2">
                            <label className="text-[10px] font-black text-slate-500 uppercase tracking-widest ml-1">
                                Password
                            </label>
                            <div className="relative group">
                                <Lock className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
                                <input
                                    type="password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl pl-12 pr-4 py-4 text-slate-800 placeholder:text-slate-400 outline-none transition-all font-bold focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600"
                                    placeholder="••••••••"
                                    autoComplete="new-password"
                                    required
                                />
                            </div>
                        </div>

                        {error && (
                            <div className="bg-red-500/10 border border-red-500/20 text-red-600 px-4 py-3 rounded-xl text-xs font-bold text-center animate-shake">
                                {error}
                            </div>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className={`w-full group flex items-center justify-center gap-3 py-4 rounded-2xl text-white font-black uppercase tracking-widest transition-all duration-300 shadow-2xl active:scale-95 cursor-pointer border-none ${
                                loading 
                                    ? 'bg-slate-300 cursor-not-allowed' 
                                    : 'bg-blue-600 hover:bg-blue-700 shadow-blue-600/20'
                            }`}
                        >
                            {loading ? (
                                <Loader2 className="w-5 h-5 animate-spin" />
                            ) : (
                                <>
                                    <span>Sign In Now</span>
                                    <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
                                </>
                            )}
                        </button>
                    </form>
                </div>

                <p className="mt-8 text-center text-slate-500 text-xs font-medium">
                    &copy; 2026 GetHelp Platform. All rights reserved.
                </p>
            </div>
        </div>
    )
}
