import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTechnicianStore } from '../store/technicianStore';
import { Phone, Mail, ArrowRight } from 'lucide-react';

export default function LoginPage() {
    const [phone, setPhone] = useState('');
    const [email, setEmail] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const login = useTechnicianStore((state) => state.login);
    const navigate = useNavigate();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            await login(phone, email);
            navigate('/dashboard');
        } catch (err: any) {
            setError(err.message || 'Login failed');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 via-slate-100 to-slate-200 flex flex-col justify-center px-6 py-4 relative overflow-hidden">
            {/* Background elements */}
            <div className="absolute top-[-10%] left-[-10%] w-96 h-96 bg-[#1A56FF]/5 rounded-full blur-[100px] pointer-events-none"></div>
            <div className="absolute bottom-[-10%] right-[-10%] w-96 h-96 bg-[#6B9DFF]/4 rounded-full blur-[100px] pointer-events-none"></div>
            
            <div className="mb-4 text-center z-10 animate-fade-in">
                <h1 className="text-3xl font-bold text-slate-900 tracking-tight">Technician App</h1>
                <p className="text-sm text-slate-500 mt-1">Sign in with your credentials</p>
            </div>

            <div className="bg-white/95 border border-slate-200 shadow-xl rounded-[24px] p-6 sm:p-8 w-full max-w-md mx-auto z-10 backdrop-blur-xl">
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-1">
                            Registered Mobile Number
                        </label>
                        <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                <Phone className="h-5 w-5 text-slate-400" />
                            </div>
                            <input
                                type="tel"
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                placeholder="e.g. 9876543210"
                                className="w-full pl-12 pr-4 py-4 bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1A56FF]/30 focus:border-[#1A56FF] transition-all font-semibold"
                                required
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-semibold text-slate-600 mb-1">
                            Registered Email Address
                        </label>
                        <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                                <Mail className="h-5 w-5 text-slate-400" />
                            </div>
                            <input
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder="name@example.com"
                                className="w-full pl-12 pr-4 py-4 bg-slate-50 border border-slate-200 text-slate-800 placeholder-slate-400 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1A56FF]/30 focus:border-[#1A56FF] transition-all font-semibold"
                                required
                            />
                        </div>
                    </div>

                    {error && (
                        <div className="bg-red-50 border border-red-200 text-red-600 px-4 py-3 rounded-lg text-sm font-semibold">
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full btn-primary py-4 text-lg flex items-center justify-center gap-2 group cursor-pointer border-none"
                    >
                        {loading ? 'Verifying...' : 'Continue'}
                        {!loading && <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />}
                    </button>
                </form>
                
                <div className="mt-4 pt-4 border-t border-slate-100 text-center">
                    <button
                        type="button"
                        onClick={() => navigate('/about')}
                        className="text-sm font-semibold text-[#1A56FF] hover:text-[#1040CC] transition-colors cursor-pointer bg-transparent border-none outline-none"
                    >
                        Looking for a specific company? Access Tenant Portal
                    </button>
                </div>
            </div>
        </div>
    );
}
