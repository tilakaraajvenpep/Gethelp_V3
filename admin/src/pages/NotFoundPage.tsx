import { Link } from 'react-router-dom'
import { ShieldAlert, ArrowLeft, LayoutDashboard, Settings } from 'lucide-react'

export default function NotFoundPage() {
    return (
        <div className="min-h-[80vh] flex flex-col items-center justify-center px-4 py-16 bg-[#F8FAFC] text-slate-800 font-sans relative overflow-hidden">
            {/* Background elements */}
            <div className="absolute top-[-10%] left-[-10%] w-[30vw] h-[30vw] rounded-full bg-[#6C63FF]/5 blur-[120px] pointer-events-none" />
            <div className="absolute bottom-[-10%] right-[-10%] w-[30vw] h-[30vw] rounded-full bg-slate-300/20 blur-[120px] pointer-events-none" />

            <div className="max-w-md w-full text-center space-y-8 relative z-10">
                {/* Admin Warning Badge */}
                <div className="inline-flex items-center gap-2 bg-[#6C63FF]/10 border border-[#6C63FF]/20 rounded-full px-4.5 py-1.5 text-xs font-semibold text-[#6C63FF] shadow-sm animate-pulse">
                    <ShieldAlert className="w-4 h-4" /> System Warning: 404
                </div>

                {/* Big Visual */}
                <div className="relative">
                    <h1 className="text-[120px] font-black tracking-tighter leading-none text-slate-900/5 select-none">
                        404
                    </h1>
                    <div className="absolute inset-0 flex items-center justify-center">
                        <span className="text-xl font-bold tracking-widest text-[#6C63FF]/80 uppercase">
                            Route Not Found
                        </span>
                    </div>
                </div>

                {/* Message */}
                <div className="space-y-2">
                    <h2 className="text-2xl font-extrabold text-slate-900 tracking-tight">
                        Invalid Console Request
                    </h2>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed font-semibold">
                        The administrator panel path you attempted to access is invalid, restricted, or has been relocated. Please verify the URL or request help.
                    </p>
                </div>

                {/* Dashboard Nav Actions */}
                <div className="grid grid-cols-2 gap-4 max-w-sm mx-auto">
                    <Link
                        to="/"
                        className="flex items-center justify-center gap-2 bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-3.5 text-xs font-bold text-slate-700 hover:text-slate-900 transition hover:shadow-sm active:scale-95 group"
                    >
                        <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:-translate-x-0.5 transition-transform" />
                        Go Back
                    </Link>

                    <Link
                        to="/"
                        className="flex items-center justify-center gap-2 bg-[#6C63FF] hover:bg-[#5b54e5] text-white rounded-xl p-3.5 text-xs font-bold shadow-lg shadow-[#6C63FF]/20 transition active:scale-95"
                    >
                        <LayoutDashboard className="w-4 h-4" />
                        Dashboard
                    </Link>
                </div>

                {/* Footer status link */}
                <div className="pt-6 border-t border-slate-100 flex items-center justify-center gap-1.5 text-[11px] font-bold text-slate-400">
                    <Settings className="w-3.5 h-3.5 animate-spin-slow" />
                    <span>GetHelp Platform Version 1.0.0 (Stable)</span>
                </div>
            </div>
        </div>
    )
}
