'use client';

import React from 'react';
import { Headphones, Star, ShieldCheck, User } from 'lucide-react';

export default function HeroGraphic() {
    return (
        <div className="relative w-full lg:w-[540px] h-[540px] flex items-center justify-center select-none">
            {/* Custom keyframe styles for floating animations */}
            <style dangerouslySetInnerHTML={{ __html: `
                @keyframes float-card-1 {
                    0%, 100% { transform: translateY(0px) rotate(-0.5deg); }
                    50% { transform: translateY(-12px) rotate(0.5deg); }
                }
                @keyframes float-card-2 {
                    0%, 100% { transform: translateY(0px) rotate(0.8deg); }
                    50% { transform: translateY(-16px) rotate(-0.8deg); }
                }
                @keyframes float-card-3 {
                    0%, 100% { transform: translateY(0px) rotate(-1deg); }
                    50% { transform: translateY(-10px) rotate(0.2deg); }
                }
                @keyframes float-card-4 {
                    0%, 100% { transform: translateY(0px) rotate(0.5deg); }
                    50% { transform: translateY(-14px) rotate(-0.5deg); }
                }
                .animate-float-c1 {
                    animation: float-card-1 6.5s ease-in-out infinite;
                }
                .animate-float-c2 {
                    animation: float-card-2 8s ease-in-out infinite;
                }
                .animate-float-c3 {
                    animation: float-card-3 7s ease-in-out infinite;
                }
                .animate-float-c4 {
                    animation: float-card-4 7.5s ease-in-out infinite;
                }
            `}} />

            {/* Glowing Backdrop Orbs */}
            <div className="absolute top-[15%] left-[15%] w-[260px] h-[260px] bg-[#6C63FF] rounded-full blur-[90px] opacity-25 pointer-events-none"></div>
            <div className="absolute bottom-[15%] right-[15%] w-[220px] h-[220px] bg-[#FF6B6B] rounded-full blur-[90px] opacity-15 pointer-events-none"></div>

            {/* Main Premium 3D Illustration Graphic */}
            <div className="relative z-10 w-full max-w-[420px] aspect-square rounded-[40px] overflow-hidden flex items-center justify-center">
                <img 
                    src="/hero-service-graphic.jpg" 
                    alt="GetHelp Support illustration" 
                    className="w-full h-full object-contain drop-shadow-[0_25px_50px_rgba(0,0,0,0.35)] transition-transform duration-700 hover:scale-[1.03]"
                />
            </div>

            {/* Floating Card 1: 24/7 Support (Top Left) */}
            <div className="absolute top-[8%] -left-[6%] z-20 animate-float-c1 hidden sm:flex items-center gap-3.5 bg-white/95 backdrop-blur-md border border-white/20 rounded-2xl p-4 shadow-[0_20px_40px_rgba(0,0,0,0.12)] hover:scale-105 hover:shadow-indigo-500/25 transition-all duration-300 w-[240px]">
                <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 shadow-sm flex-shrink-0">
                    <Headphones className="w-5 h-5" />
                </div>
                <div>
                    <div className="flex items-center gap-2">
                        <h4 className="text-xs font-black text-slate-800">24/7 Support</h4>
                        <span className="flex h-2 w-2 relative">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                        </span>
                    </div>
                    <p className="text-[11px] font-bold text-slate-500 mt-1">We are here whenever you need.</p>
                </div>
            </div>

            {/* Floating Card 2: Expert Help (Top Right) */}
            <div className="absolute top-[16%] -right-[8%] z-20 animate-float-c2 hidden sm:flex items-center gap-3.5 bg-white/95 backdrop-blur-md border border-white/20 rounded-2xl p-4 shadow-[0_20px_40px_rgba(0,0,0,0.12)] hover:scale-105 hover:shadow-amber-500/25 transition-all duration-300 w-[240px]">
                <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center text-amber-500 shadow-sm flex-shrink-0">
                    <Star className="w-5 h-5 fill-amber-400 text-amber-500" />
                </div>
                <div>
                    <div className="flex items-center gap-0.5">
                        <h4 className="text-xs font-black text-slate-800">Expert Help</h4>
                        <div className="flex ml-1.5 gap-0.5">
                            {[...Array(5)].map((_, i) => (
                                <Star key={i} className="w-2.5 h-2.5 fill-amber-400 text-amber-400" />
                            ))}
                        </div>
                    </div>
                    <p className="text-[11px] font-bold text-slate-500 mt-1">Connect with verified experts.</p>
                </div>
            </div>

            {/* Floating Card 3: Trusted & Safe (Bottom Left) */}
            <div className="absolute bottom-[16%] -left-[8%] z-20 animate-float-c3 hidden sm:flex items-center gap-3.5 bg-white/95 backdrop-blur-md border border-white/20 rounded-2xl p-4 shadow-[0_20px_40px_rgba(0,0,0,0.12)] hover:scale-105 hover:shadow-blue-500/25 transition-all duration-300 w-[240px]">
                <div className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center text-blue-600 shadow-sm flex-shrink-0">
                    <ShieldCheck className="w-5 h-5 text-blue-600" />
                </div>
                <div>
                    <h4 className="text-xs font-black text-slate-800">Trusted & Safe</h4>
                    <p className="text-[11px] font-bold text-slate-500 mt-1">Your privacy is our priority.</p>
                </div>
            </div>

            {/* Floating Card 4: Personalized Support (Bottom Right) */}
            <div className="absolute bottom-[10%] -right-[6%] z-20 animate-float-c4 hidden sm:flex items-center gap-3.5 bg-white/95 backdrop-blur-md border border-white/20 rounded-2xl p-4 shadow-[0_20px_40px_rgba(0,0,0,0.12)] hover:scale-105 hover:shadow-emerald-500/25 transition-all duration-300 w-[240px]">
                <div className="w-10 h-10 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 shadow-sm flex-shrink-0">
                    <User className="w-5 h-5 text-emerald-600" />
                </div>
                <div>
                    <h4 className="text-xs font-black text-slate-800">Personalized</h4>
                    <p className="text-[11px] font-bold text-slate-500 mt-1">Solutions tailored for you.</p>
                </div>
            </div>
        </div>
    );
}
