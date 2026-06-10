'use client';

import { useState } from 'react';
import { IndianRupee, Clock, CheckCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useBookingStore } from '../../store/useBookingStore';
import { useCustomerAuth } from '@/hooks/useCustomerAuth';

interface ServiceDetailBookingProps {
    serviceId: string;
    basePrice: number;
    baseDuration: number;
    addons: any[];
}

export default function ServiceDetailBooking({ serviceId, basePrice, baseDuration, addons }: ServiceDetailBookingProps) {
    const [selectedAddonIds, setSelectedAddonIds] = useState<string[]>([]);

    const toggleAddon = (addonId: string) => {
        setSelectedAddonIds(prev => 
            prev.includes(addonId) 
                ? prev.filter(id => id !== addonId) 
                : [...prev, addonId]
        );
    };

    const totalAddonPrice = addons
        .filter(a => selectedAddonIds.includes(a.id))
        .reduce((sum, a) => sum + a.price, 0);

    const totalPrice = basePrice + totalAddonPrice;

    const totalAddonDuration = addons
        .filter(a => selectedAddonIds.includes(a.id))
        .reduce((sum, a) => sum + (a.duration || 0), 0);

    const totalDuration = baseDuration + totalAddonDuration;

    const formatDuration = (mins: number) => {
        const hrs = Math.floor(mins / 60);
        const remMins = mins % 60;
        if (hrs > 0) {
            return `${hrs} hr${hrs > 1 ? 's' : ''}${remMins > 0 ? ` ${remMins} min${remMins > 1 ? 's' : ''}` : ''}`;
        }
        return `${mins} min${mins > 1 ? 's' : ''}`;
    };

    const router = useRouter();
    const { setSelectedService, setSelectedAddons } = useBookingStore();
    const { isAuthenticated } = useCustomerAuth();

    return (
        <div className="p-8 sm:p-12 bg-white">
            {/* Price & Duration Row */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-12">
                <div className="flex items-start gap-4">
                    <div className="p-3 bg-[#6C63FF]/10 rounded-xl">
                        <IndianRupee className="w-6 h-6 text-[#6C63FF]" />
                    </div>
                    <div>
                        <p className="text-sm text-gray-500 mb-1 font-medium">Price per hour</p>
                        <p className="text-2xl font-bold text-slate-900">₹{basePrice}</p>
                    </div>
                </div>
                
                <div className="flex items-start gap-4">
                    <div className="p-3 bg-[#6C63FF]/10 rounded-xl">
                        <Clock className="w-6 h-6 text-[#6C63FF]" />
                    </div>
                    <div>
                        <p className="text-sm text-gray-500 mb-1 font-medium">Minimum Duration</p>
                        <p className="text-2xl font-bold text-slate-900">{baseDuration} mins</p>
                    </div>
                </div>
            </div>

            {/* Add-ons Section */}
            {addons && addons.length > 0 && (
                <div className="mb-12">
                    <h3 className="text-xl font-bold text-slate-900 mb-6">
                        Available Add-ons
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {addons.map((addon) => {
                            const isSelected = selectedAddonIds.includes(addon.id);
                            return (
                                <button 
                                    key={addon.id} 
                                    onClick={() => toggleAddon(addon.id)}
                                    className={`p-4 border rounded-2xl flex justify-between items-center group transition-all text-left ${
                                        isSelected
                                            ? 'bg-[#6C63FF]/5 border-[#6C63FF] shadow-sm shadow-[#6C63FF]/10 scale-[1.01]'
                                            : 'bg-slate-50 border-slate-200/80 hover:bg-slate-100/60 hover:border-slate-300'
                                    }`}
                                >
                                     <div>
                                         <p className={`font-semibold mb-1 ${isSelected ? 'text-[#6C63FF]' : 'text-slate-800'}`}>
                                             {addon.name}
                                         </p>
                                         <p className="text-xs text-gray-500">{addon.description}</p>
                                     </div>
                                     <div className="text-right ml-4 flex-shrink-0 space-y-1">
                                         <p className="text-lg font-bold text-[#6C63FF]">₹{addon.price}</p>
                                         {addon.duration > 0 && (
                                             <p className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">+{addon.duration} min</p>
                                         )}
                                     </div>
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* Price Summary & Book Actions */}
            <div className="border-t border-slate-100 pt-8 mt-8 flex flex-col sm:flex-row items-center justify-between gap-6">
                <div className="flex flex-col">
                    <div className="flex items-center gap-2 text-slate-700 mb-1.5">
                        <CheckCircle className="w-5 h-5 text-emerald-500" />
                        <span className="font-semibold text-sm">100% Satisfaction Guarantee</span>
                    </div>
                    {selectedAddonIds.length > 0 && (
                        <div className="space-y-1 ml-7">
                            <p className="text-xs text-gray-500 font-medium">
                                Base: ₹{basePrice} + Add-ons: ₹{totalAddonPrice}
                            </p>
                            <p className="text-xs text-[#6C63FF] font-bold">
                                Estimated Time: {formatDuration(totalDuration)} ({baseDuration}m base + {totalAddonDuration}m extensions)
                            </p>
                        </div>
                    )}
                </div>
                
                <div className="flex flex-col sm:items-end gap-4 w-full sm:w-auto">
                    <div className="text-right">
                        <p className="text-xs text-gray-500 uppercase tracking-wider font-bold">Total Price</p>
                        <p className="text-3xl font-black text-slate-900">₹{totalPrice}</p>
                    </div>
                    <button 
                        onClick={() => {
                            setSelectedService(serviceId);
                            setSelectedAddons(selectedAddonIds);
                            if (!isAuthenticated) {
                                const addonsQuery = selectedAddonIds.length > 0 ? `&addons=${selectedAddonIds.join(',')}` : '';
                                const redirectUrl = `/book?serviceId=${serviceId}${addonsQuery}`;
                                router.push(`/login?redirect=${encodeURIComponent(redirectUrl)}`);
                                return;
                            }
                            router.push('/book');
                        }}
                        className="w-full sm:w-auto btn-primary py-4 px-12 text-lg font-bold rounded-xl text-center shadow-lg shadow-[#6C63FF]/20 hover:shadow-[#6C63FF]/40 hover:scale-[1.02] active:scale-[0.98] transition-all cursor-pointer border-none"
                    >
                        Book Now
                    </button>
                </div>
            </div>
        </div>
    );
}
