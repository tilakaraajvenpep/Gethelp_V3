import { Link } from 'react-router-dom';
import { ArrowLeft, HardHat, LayoutDashboard, Wrench } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center px-4 py-16 bg-slate-50 text-slate-800 font-sans relative overflow-hidden">
      {/* Background gradients */}
      <div className="absolute top-[-10%] left-[-10%] w-[35vw] h-[35vw] rounded-full bg-blue-500/5 blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[35vw] h-[35vw] rounded-full bg-emerald-500/5 blur-[120px] pointer-events-none" />

      <div className="max-w-md w-full text-center space-y-8 relative z-10">
        {/* Floating Utility Icon Grid */}
        <div className="relative inline-block">
          <div className="text-[120px] sm:text-[140px] font-black tracking-tighter leading-none text-slate-200 select-none">
            404
          </div>
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-16 h-16 rounded-2xl bg-white border border-slate-100 shadow-xl flex items-center justify-center transform -rotate-6 hover:rotate-0 transition-transform duration-300">
            <HardHat className="w-9 h-9 text-blue-600 animate-bounce" />
          </div>
        </div>

        {/* Messaging */}
        <div className="space-y-2">
          <h1 className="text-2xl font-black text-slate-900 tracking-tight">
            Off the Service Map!
          </h1>
          <p className="text-sm text-slate-500 max-w-xs mx-auto leading-relaxed font-semibold">
            This booking path or job route does not exist. Let's redirect you back to your active shift!
          </p>
        </div>

        {/* Navigation Action Buttons */}
        <div className="grid grid-cols-2 gap-4 max-w-xs mx-auto">
          <Link
            to="/dashboard"
            className="flex items-center justify-center gap-2 bg-white border border-slate-200 hover:border-slate-300 rounded-xl p-3.5 text-xs font-bold text-slate-700 transition hover:shadow-sm active:scale-95 group"
          >
            <ArrowLeft className="w-4 h-4 text-slate-400 group-hover:-translate-x-0.5 transition-transform" />
            Go Back
          </Link>

          <Link
            to="/dashboard"
            className="flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl p-3.5 text-xs font-bold shadow-lg shadow-blue-600/20 transition active:scale-95"
          >
            <LayoutDashboard className="w-4 h-4" />
            Dashboard
          </Link>
        </div>

        {/* Dynamic micro-details banner */}
        <div className="pt-6 border-t border-slate-100 flex items-center justify-center gap-2 text-xs font-bold text-slate-400">
          <Wrench className="w-4 h-4 text-blue-500" />
          <span>GetHelp Pro Network • Provider Support</span>
        </div>
      </div>
    </div>
  );
}
