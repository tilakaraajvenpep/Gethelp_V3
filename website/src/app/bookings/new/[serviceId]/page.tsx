import { notFound } from 'next/navigation';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { ArrowLeft } from 'lucide-react';
import { getTenantSlugServer } from '../../../../utils/tenantServer';
import BookingWizard from '../../../../components/booking/BookingWizard';

async function getService(id: string) {
    try {
        const res = await fetch(`http://localhost:3000/api/v1/services/${id}`, {
            headers: {
                'x-tenant-id': 'demo',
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

export default async function NewBookingPage({ 
    params, 
    searchParams 
}: { 
    params: { serviceId: string },
    searchParams?: { addons?: string }
}) {
    const service = await getService(params.serviceId);
    const initialAddonIds = searchParams?.addons ? searchParams.addons.split(',') : [];

    const tenantSlug = getTenantSlugServer();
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

    return (
        <div className="min-h-screen bg-[#F8FAFC] pt-24 pb-12 relative overflow-hidden">
            {/* Background Blurs for premium Light Theme */}
            <div className="absolute top-[10%] right-[-10%] w-[500px] h-[500px] bg-[#6C63FF]/5 rounded-full blur-[120px] pointer-events-none"></div>
            <div className="absolute bottom-[-10%] left-[-10%] w-[400px] h-[400px] bg-[#FF6B6B]/5 rounded-full blur-[120px] pointer-events-none"></div>

            <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
                <Link href={`${buildUrl('service')}/${service.id}`} className="inline-flex items-center text-gray-500 hover:text-slate-900 mb-8 font-semibold transition-colors">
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
                    initialAddonIds={initialAddonIds}
                />
            </div>
        </div>
    );
}