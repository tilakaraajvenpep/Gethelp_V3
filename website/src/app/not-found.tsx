'use client';

import Link from 'next/link';
import { Home, Search, MessageSquare, Wrench } from 'lucide-react';

export default function NotFound() {
    return (
        <div className="min-h-[85vh] bg-[#FAFAF8] text-[#1B2B4B] flex flex-col items-center justify-center px-4 sm:px-6 lg:px-8 py-16 relative overflow-hidden font-sans">
            {/* Soft Ambient Background Elements */}
            <div className="absolute top-[-10%] left-[-10%] w-[35vw] h-[35vw] rounded-full bg-[#F5A623]/5 blur-[120px] pointer-events-none" />
            <div className="absolute bottom-[-10%] right-[-10%] w-[35vw] h-[35vw] rounded-full bg-[#1B2B4B]/5 blur-[120px] pointer-events-none" />

            <div className="max-w-2xl w-full text-center space-y-8 relative z-10">
                {/* 404 Visual Illustration */}
                <div className="relative inline-block">
                    <div className="text-[120px] sm:text-[150px] font-extrabold tracking-tighter leading-none text-[#1B2B4B]/10 select-none font-serif">
                        404
                    </div>
                    {/* Floating Premium Utility Badge */}
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-20 h-20 rounded-2xl bg-white border border-[#E8EBF2] shadow-2xl flex items-center justify-center transform -rotate-12 hover:rotate-0 transition-transform duration-500 hover:scale-110">
                        <Wrench className="w-10 h-10 text-[#F5A623] animate-pulse" />
                    </div>
                </div>

                {/* Humanized Messaging */}
                <div className="space-y-3">
                    <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight font-serif text-[#1B2B4B]">
                        Looks like you're lost at home!
                    </h1>
                    <p className="text-sm sm:text-base text-gray-500 max-w-md mx-auto leading-relaxed font-medium">
                        The page you are looking for might have been removed, had its name changed, or is temporarily unavailable. Let us help you find your way back!
                    </p>
                </div>

                {/* Premium Navigation Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-xl mx-auto pt-4">
                    <Link
                        href="/"
                        className="bg-white border border-[#E8EBF2] hover:border-[#1B2B4B] rounded-2xl p-5 text-center cursor-pointer transition-all duration-300 hover:shadow-lg hover:-translate-y-1 group block"
                    >
                        <div className="w-10 h-10 rounded-xl bg-[#1B2B4B]/5 flex items-center justify-center mx-auto mb-3 group-hover:scale-110 transition-transform">
                            <Home className="w-5 h-5 text-[#1B2B4B]" />
                        </div>
                        <div className="font-bold text-xs text-[#1B2B4B]">Go Back Home</div>
                        <p className="text-[10px] text-gray-400 mt-1 font-semibold">Start from homepage</p>
                    </Link>

                    <Link
                        href="/services"
                        className="bg-white border border-[#E8EBF2] hover:border-[#1B2B4B] rounded-2xl p-5 text-center cursor-pointer transition-all duration-300 hover:shadow-lg hover:-translate-y-1 group block"
                    >
                        <div className="w-10 h-10 rounded-xl bg-[#F5A623]/10 flex items-center justify-center mx-auto mb-3 group-hover:scale-110 transition-transform">
                            <Search className="w-5 h-5 text-[#F5A623]" />
                        </div>
                        <div className="font-bold text-xs text-[#1B2B4B]">Explore Services</div>
                        <p className="text-[10px] text-gray-400 mt-1 font-semibold">Book experts instantly</p>
                    </Link>

                    <a
                        href="https://wa.me/919876543210"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="bg-white border border-[#E8EBF2] hover:border-[#25D366]/30 rounded-2xl p-5 text-center cursor-pointer transition-all duration-300 hover:shadow-lg hover:-translate-y-1 group block"
                    >
                        <div className="w-10 h-10 rounded-xl bg-[#25D366]/10 flex items-center justify-center mx-auto mb-3 group-hover:scale-110 transition-transform">
                            <MessageSquare className="w-5 h-5 text-[#25D366]" />
                        </div>
                        <div className="font-bold text-xs text-[#1B2B4B]">WhatsApp Support</div>
                        <p className="text-[10px] text-gray-400 mt-1 font-semibold">Get 24/7 direct help</p>
                    </a>
                </div>

                {/* Primary Call to Action */}
                <div className="pt-4">
                    <Link
                        href="/"
                        className="inline-flex items-center justify-center bg-[#1B2B4B] hover:bg-[#2B4080] text-white px-8 py-3.5 rounded-xl text-sm font-black transition-all shadow-lg active:scale-95 cursor-pointer"
                    >
                        Return to Dashboard
                    </Link>
                </div>
            </div>
        </div>
    );
}
