'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Loader2 } from 'lucide-react';
import { useBookingStore } from '../../store/useBookingStore';
import api from '../../api/client';
import BookingWizard from '../../components/booking/BookingWizard';

export default function BookPage() {
    const router = useRouter();
    const { selectedServiceId, selectedAddonIds } = useBookingStore();
    const [triggerFetch, setTriggerFetch] = useState(0);
    const [service, setService] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');

    useEffect(() => {
        let currentServiceId = selectedServiceId;

        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            const queryServiceId = params.get('serviceId');
            const queryAddons = params.get('addons');

            if (queryServiceId) {
                useBookingStore.getState().setSelectedService(queryServiceId);
                const addonIds = queryAddons ? queryAddons.split(',') : [];
                useBookingStore.getState().setSelectedAddons(addonIds);
                currentServiceId = queryServiceId;
                
                // Clean the URL immediately without query parameters
                window.history.replaceState({}, '', '/book');
                setTriggerFetch(prev => prev + 1);
            }
        }

        if (!currentServiceId) {
            router.replace('/services');
            return;
        }

        async function fetchService() {
            try {
                setLoading(true);
                const response = await api.get(`/services/${currentServiceId}`);
                if (response.data.success) {
                    setService(response.data.data);
                } else {
                    setError('Failed to load service details.');
                }
            } catch (err: any) {
                console.error('Failed to load service details:', err);
                setError(err.response?.data?.error || 'Failed to load service details.');
            } finally {
                setLoading(false);
            }
        }

        fetchService();
    }, [selectedServiceId, router, triggerFetch]);

    if (!selectedServiceId) {
        return null;
    }

    if (loading) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center space-y-4 bg-gray-50">
                <Loader2 className="w-12 h-12 text-[#6C63FF] animate-spin" />
                <p className="text-gray-500 font-semibold">Preparing your booking details...</p>
            </div>
        );
    }

    if (error || !service) {
        return (
            <div className="min-h-screen flex flex-col items-center justify-center space-y-4 bg-gray-50">
                <p className="text-red-500 font-bold text-lg">{error || 'Service not found.'}</p>
                <button 
                    onClick={() => router.replace('/services')}
                    className="px-6 py-2.5 bg-[#6C63FF] text-white font-bold rounded-xl shadow-lg shadow-[#6C63FF]/20"
                >
                    Back to Services
                </button>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-[#F8FAFC] pt-24 pb-12 relative overflow-hidden">
            {/* Background Blurs for premium Light Theme */}
            <div className="absolute top-[10%] right-[-10%] w-[500px] h-[500px] bg-[#6C63FF]/5 rounded-full blur-[120px] pointer-events-none"></div>
            <div className="absolute bottom-[-10%] left-[-10%] w-[400px] h-[400px] bg-[#FF6B6B]/5 rounded-full blur-[120px] pointer-events-none"></div>

            <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
                <Link href={`/services/${service.slug}`} className="inline-flex items-center text-gray-500 hover:text-slate-900 mb-8 font-semibold transition-colors">
                    <ArrowLeft className="w-5 h-5 mr-2" />
                    Back to Service Details
                </Link>

                <div className="mb-8">
                    <h1 className="text-3xl sm:text-4xl font-bold text-slate-900 mb-2">Complete Your Booking</h1>
                    <p className="text-gray-600">You're booking: <span className="text-slate-950 font-bold">{service.name}</span></p>
                </div>

                <BookingWizard 
                    serviceId={service.id} 
                    serviceName={service.name} 
                    basePrice={service.basePrice} 
                    baseDuration={service.baseDuration}
                    addons={service.addons}
                    initialAddonIds={selectedAddonIds}
                />
            </div>
        </div>
    );
}
