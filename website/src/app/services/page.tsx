import { Wrench, Zap, Wind, Sparkles, Briefcase } from 'lucide-react';
import Link from 'next/link';
import { cookies } from 'next/headers';

import { getTenantSlugServer } from '../../utils/tenantServer';

async function getServices(tenantId: string) {
    try {
        const res = await fetch('http://localhost:3000/api/v1/services', {
            headers: {
                'x-tenant-id': tenantId,
                'x-api-key': 'sk_test_key'
            },
            cache: 'no-store'
        });
        const data = await res.json();
        return data.success ? data.data : [];
    } catch (error) {
        console.error('Failed to fetch services:', error);
        return [];
    }
}

const getIconForService = (name: string) => {
    const n = name.toLowerCase();
    if (n.includes('plumb')) return Wrench;
    if (n.includes('electric')) return Zap;
    if (n.includes('ac ') || n.includes('air ')) return Wind;
    if (n.includes('salon') || n.includes('beauty')) return Sparkles;
    return Briefcase;
}

const getColorForService = (index: number) => {
    const colors = ['bg-blue-500', 'bg-yellow-500', 'bg-cyan-500', 'bg-pink-500', 'bg-indigo-500', 'bg-green-500'];
    return colors[index % colors.length];
}

interface PageProps {
    searchParams?: {
        category?: string;
        search?: string;
    };
}

export default async function ServicesPage({ searchParams }: PageProps) {
    const tenantSlug = getTenantSlugServer();
    const servicesData = await getServices(tenantSlug);
    
    const cookieStore = cookies();
    const userId = cookieStore.get('customer-id')?.value || '';
    const buildUrl = (page?: string) => {
        if (page === 'service') {
            return '/services';
        }
        return page ? `/${page}` : '/';
    };
    
    const selectedCategorySlug = searchParams?.category;

    // Get unique categories with their names and slugs
    const categoriesMap = new Map<string, { name: string; slug: string }>();
    servicesData.forEach((s: any) => {
        if (s.category) {
            categoriesMap.set(s.category.slug, {
                name: s.category.name,
                slug: s.category.slug
            });
        }
    });
    const categories = Array.from(categoriesMap.values());

    // Filter services based on selection and text query search
    const searchQuery = searchParams?.search?.toLowerCase();
    let filteredServicesData = servicesData;
    
    if (selectedCategorySlug) {
        filteredServicesData = filteredServicesData.filter((s: any) => s.category?.slug === selectedCategorySlug);
    }
    if (searchQuery) {
        filteredServicesData = filteredServicesData.filter((s: any) => 
            s.name.toLowerCase().includes(searchQuery) || 
            (s.description && s.description.toLowerCase().includes(searchQuery))
        );
    }

    const services = filteredServicesData.map((s: any, index: number) => ({
        id: s.id,
        icon: getIconForService(s.name),
        name: s.name,
        description: s.description,
        price: `Starting ₹${s.basePrice}`,
        color: getColorForService(index),
        slug: s.slug,
        imageUrl: s.imageUrl || null
    }));

    return (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <h1 className="text-3xl font-bold text-gray-900 mb-4">All Services</h1>
            <p className="text-gray-500 mb-8">Choose from our top-rated certified professional services.</p>

            {/* Category Filter Navigation */}
            {categories.length > 0 && (
                <div className="flex flex-wrap gap-3 mb-10">
                    <Link
                        href={buildUrl('service')}
                        className={`px-5 py-2.5 rounded-full text-sm font-semibold transition ${
                            !selectedCategorySlug
                                ? 'bg-[#1B2B4B] text-white shadow-md'
                                : 'bg-white text-gray-600 border border-gray-200 hover:border-gray-300'
                        }`}
                    >
                        All Services
                    </Link>
                    {categories.map((cat) => (
                        <Link
                            key={cat.slug}
                            href={`${buildUrl('service')}?category=${cat.slug}`}
                            className={`px-5 py-2.5 rounded-full text-sm font-semibold transition ${
                                selectedCategorySlug === cat.slug
                                    ? 'bg-[#1B2B4B] text-white shadow-md'
                                    : 'bg-white text-gray-600 border border-gray-200 hover:border-gray-300'
                            }`}
                        >
                            {cat.name}
                        </Link>
                    ))}
                </div>
            )}

            {services.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                    {services.map((service: any) => (
                        <div key={service.id} className="glass-card overflow-hidden group hover:-translate-y-1 transition-transform duration-300 flex flex-col justify-between">
                             <div className="relative h-44 flex flex-col justify-end overflow-hidden p-6 bg-[#0F1E38]">
                                 {service.imageUrl ? (
                                     <>
                                         {/* Ambient blurred background layer */}
                                         <img 
                                             src={service.imageUrl} 
                                             alt="" 
                                             className="absolute inset-0 w-full h-full object-cover filter blur-xl opacity-30 scale-110 select-none pointer-events-none"
                                         />
                                         {/* Center fully visible foreground image */}
                                         <img 
                                             src={service.imageUrl} 
                                             alt={service.name} 
                                             className="absolute inset-0 w-full h-full object-contain transition-transform duration-500 group-hover:scale-105 z-10"
                                         />
                                         <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent z-20" />
                                     </>
                                 ) : (
                                     <div className={`absolute inset-0 ${service.color}`} />
                                 )}
                                 <div className="relative z-30 text-white w-full">
                                     {!service.imageUrl && <service.icon className="w-12 h-12 mb-4" />}
                                     <h3 className="text-2xl font-bold mb-1 tracking-tight leading-none">{service.name}</h3>
                                     <p className="text-white/85 text-xs font-medium line-clamp-1 mt-1">{service.description}</p>
                                 </div>
                             </div>
                            <div className="p-6 flex-1 flex flex-col justify-between">
                                <p className="text-2xl font-bold text-gray-900 mb-4">{service.price}</p>
                                <Link href={`${buildUrl('service')}/${service.id}`} className="block w-full text-center btn-primary py-3">
                                    View Details
                                </Link>
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <div className="text-center py-16 bg-white rounded-2xl border border-gray-100 shadow-sm">
                    <div className="text-5xl mb-4">🔍</div>
                    <h3 className="text-lg font-bold text-gray-900 mb-1">No services found</h3>
                    <p className="text-gray-500 text-sm">We couldn't find any active services in this category.</p>
                </div>
            )}
        </div>
    );
}
