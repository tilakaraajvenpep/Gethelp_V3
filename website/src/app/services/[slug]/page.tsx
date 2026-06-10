import Link from 'next/link';
import { cookies } from 'next/headers';
import { ArrowLeft, Clock, MapPin, IndianRupee, Sparkles, CheckCircle } from 'lucide-react';
import { notFound, redirect } from 'next/navigation';

import ServiceDetailBooking from '../../../components/service/ServiceDetailBooking';

import { getTenantSlugServer } from '../../../utils/tenantServer';

async function getService(slug: string, tenantId: string) {
    try {
        const res = await fetch(`http://localhost:3000/api/v1/services/${slug}`, {
            headers: {
                'x-tenant-id': tenantId,
                'x-api-key': 'sk_test_key'
            },
            cache: 'no-store'
        });
        
        if (!res.ok) {
            return null;
        }
        
        const data = await res.json();
        return data.success ? data.data : null;
    } catch (error) {
        console.error('Failed to fetch service details:', error);
        return null;
    }
}

export default async function ServiceDetailsPage({ params }: { params: { slug: string } }) {
    const tenantSlug = getTenantSlugServer();
    const service = await getService(params.slug, tenantSlug);

    const cookieStore = cookies();
    const userId = cookieStore.get('customer-id')?.value || '';
    const buildUrl = (page?: string) => {
        if (page === 'service') {
            return '/services';
        }
        return page ? `/${page}` : '/';
    };

    if (!service) {
        notFound();
    }

    if (params.slug !== service.slug) {
        redirect(`/services/${service.slug}`);
    }

    return (
        <div className="min-h-screen bg-[#F8FAFC] pt-24 pb-12 relative overflow-hidden">
            {/* Background Blurs suited for premium Light Theme */}
            <div className="absolute top-0 left-[-10%] w-[500px] h-[500px] bg-[#6C63FF]/5 rounded-full blur-[120px] pointer-events-none"></div>
            <div className="absolute bottom-0 right-[-10%] w-[400px] h-[400px] bg-[#FF6B6B]/5 rounded-full blur-[120px] pointer-events-none"></div>

            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
                <Link href={buildUrl('service')} className="inline-flex items-center text-gray-500 hover:text-gray-900 mb-8 font-semibold transition-colors">
                    <ArrowLeft className="w-5 h-5 mr-2" />
                    Back to Services
                </Link>

                <div className="bg-white border border-slate-100 rounded-3xl overflow-hidden shadow-xl shadow-slate-100/50 backdrop-blur-xl">
                    {/* Header Section */}
                    <div 
                        className="p-8 sm:p-12 border-b border-slate-100 relative overflow-hidden bg-cover bg-center"
                        style={service.imageUrl ? { backgroundImage: `url(${service.imageUrl})` } : undefined}
                    >
                        {/* Overlay to ensure maximum contrast and premium readability */}
                        {service.imageUrl ? (
                            <div className="absolute inset-0 bg-black/60 z-0" />
                        ) : (
                            <div className="absolute inset-0 bg-gradient-to-r from-[#6C63FF]/5 to-[#FF6B6B]/5 z-0" />
                        )}
                        
                        <div className="relative z-10">
                            {!service.imageUrl && (
                                <div className="inline-flex items-center justify-center p-3 bg-[#6C63FF]/10 rounded-2xl mb-6">
                                    <Sparkles className="w-8 h-8 text-[#6C63FF]" />
                                </div>
                            )}
                            <h1 className={`text-4xl sm:text-5xl font-bold mb-4 tracking-tight ${service.imageUrl ? 'text-white' : 'text-slate-900'}`}>
                                {service.name}
                            </h1>
                            <p className={`text-lg max-w-2xl leading-relaxed ${service.imageUrl ? 'text-gray-200' : 'text-gray-600'}`}>
                                {service.description}
                            </p>
                        </div>
                    </div>

                    {/* Interactive Booking Section */}
                    <ServiceDetailBooking 
                        serviceId={service.id}
                        basePrice={service.basePrice}
                        baseDuration={service.baseDuration}
                        addons={service.addons}
                    />
                </div>
            </div>
        </div>
    );
}
