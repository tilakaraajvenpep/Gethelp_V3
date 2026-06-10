import Link from 'next/link'
import { cookies } from 'next/headers'
import { Wrench, Zap, Wind, Sparkles, ArrowRight, Phone, MapPin, CheckCircle2, ChevronRight, Star, Heart, Shield, Award, Smartphone, Calendar, Trophy } from 'lucide-react'
import HeroGraphic from '../components/HeroGraphic'
import HeroSearchBar from '../components/HeroSearchBar'

// Fetch services from the backend API
async function getServices(tenantId: string) {
    try {
        const res = await fetch('http://localhost:3000/api/v1/services', {
            headers: {
                'x-tenant-id': tenantId,
                'x-api-key': 'sk_test_key'
            },
            cache: 'no-store' // Always fetch latest
        });
        const data = await res.json();
        return data.success ? data.data : [];
    } catch (error) {
        console.error('Failed to fetch services:', error);
        return [];
    }
}

// Fetch tenant details from public api
async function getTenantDetails(slug: string) {
    try {
        const res = await fetch(`http://localhost:3000/api/v1/public/tenants/verify/${slug}`, {
            cache: 'no-store',
            headers: {
                // Pass tenant slug as header so backend tenantMiddleware can resolve the
                // correct tenant DB even when this server-side call uses localhost (no subdomain)
                'x-tenant-id': slug,
                'x-tenant-slug': slug,
            }
        });
        const data = await res.json();
        return data.success ? data.data : null;
    } catch (error) {
        console.error('Failed to fetch tenant details:', error);
        return null;
    }
}

// Helpers for dynamic styling and icons based on service names
const getServiceDetails = (name: string, index: number) => {
    const n = name.toLowerCase();
    if (n.includes('clean') || n.includes('wash')) {
        return {
            icon: '🧹',
            iconColor: 'text-emerald-600',
            bgGradient: 'from-emerald-50 to-teal-100',
            badge: 'Best Seller',
            badgeBg: 'bg-[#2DBD8F]',
            duration: '3-4 hrs',
            originalPriceOffset: 500,
        };
    }
    if (n.includes('plumb') || n.includes('leak')) {
        return {
            icon: '🔧',
            iconColor: 'text-indigo-600',
            bgGradient: 'from-indigo-50 to-blue-100',
            badge: 'Quick Fix',
            badgeBg: 'bg-indigo-600',
            duration: '30-60 min',
            originalPriceOffset: 250,
        };
    }
    if (n.includes('electric') || n.includes('wire') || n.includes('power')) {
        return {
            icon: '⚡',
            iconColor: 'text-amber-600',
            bgGradient: 'from-amber-50 to-orange-100',
            badge: 'Certified',
            badgeBg: 'bg-amber-600',
            duration: '1-2 hrs',
            originalPriceOffset: 200,
        };
    }
    if (n.includes('ac ') || n.includes('air ') || n.includes('cool')) {
        return {
            icon: '❄️',
            iconColor: 'text-sky-600',
            bgGradient: 'from-sky-50 to-blue-100',
            badge: 'Top Rated',
            badgeBg: 'bg-[#185FA5]',
            duration: '1-2 hrs',
            originalPriceOffset: 300,
        };
    }
    if (n.includes('salon') || n.includes('beauty') || n.includes('massage') || n.includes('groom')) {
        return {
            icon: '💆',
            iconColor: 'text-rose-600',
            bgGradient: 'from-rose-50 to-pink-100',
            badge: 'Trending',
            badgeBg: 'bg-rose-500',
            duration: '60-90 min',
            originalPriceOffset: 400,
        };
    }
    if (n.includes('paint')) {
        return {
            icon: '🎨',
            iconColor: 'text-purple-600',
            bgGradient: 'from-purple-50 to-indigo-100',
            badge: 'Premium',
            badgeBg: 'bg-purple-600',
            duration: 'Multi-day',
            originalPriceOffset: 2000,
        };
    }

    // Default Fallback
    const icons = ['🛠️', '🧴', '🪟', '🚗'];
    const gradients = [
        'from-blue-50 to-indigo-100',
        'from-violet-50 to-purple-100',
        'from-teal-50 to-emerald-100',
        'from-yellow-50 to-amber-100'
    ];
    return {
        icon: icons[index % icons.length],
        iconColor: 'text-slate-600',
        bgGradient: gradients[index % gradients.length],
        badge: 'New',
        badgeBg: 'bg-slate-700',
        duration: '1-2 hrs',
        originalPriceOffset: 150,
    };
};

// Helper for dynamic styling and icons based on category names
const getCategoryDetails = (name: string) => {
    const n = name.toLowerCase();
    if (n.includes('clean') || n.includes('wash')) {
        return {
            icon: '🧹',
            tag: null,
        };
    }
    if (n.includes('plumb') || n.includes('leak') || n.includes('repair') || n.includes('maintenance') || n.includes('home-services') || n.includes('home services')) {
        return {
            icon: '🔧',
            tag: 'HOT',
        };
    }
    if (n.includes('electric') || n.includes('wire') || n.includes('power')) {
        return {
            icon: '⚡',
            tag: null,
        };
    }
    if (n.includes('ac ') || n.includes('air ') || n.includes('cool')) {
        return {
            icon: '❄️',
            tag: 'HOT',
        };
    }
    if (n.includes('salon') || n.includes('beauty') || n.includes('massage') || n.includes('groom') || n.includes('wellness')) {
        return {
            icon: '💆',
            tag: 'NEW',
        };
    }
    if (n.includes('paint')) {
        return {
            icon: '🎨',
            tag: null,
        };
    }
    if (n.includes('pet')) {
        return {
            icon: '🐾',
            tag: 'NEW',
        };
    }
    if (n.includes('carpentry') || n.includes('wood')) {
        return {
            icon: '🪟',
            tag: null,
        };
    }
    if (n.includes('pest') || n.includes('disinfect')) {
        return {
            icon: '🧴',
            tag: null,
        };
    }

    // Default Fallback
    const icons = ['🛠️', '🧴', '🪟', '🚗'];
    const idx = name.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0);
    return {
        icon: icons[idx % icons.length],
        tag: null,
    };
};

import { getTenantSlugServer } from '../utils/tenantServer';

const formatDuration = (mins: number) => {
    if (!mins || isNaN(mins) || mins <= 0) return '1-2 hrs';
    const hrs = Math.floor(mins / 60);
    const remMins = mins % 60;
    if (hrs > 0) {
        return `${hrs} hr${hrs > 1 ? 's' : ''}${remMins > 0 ? ` ${remMins} min` : ''}`;
    }
    return `${mins} min`;
};

export default async function HomePage({ searchParams }: { searchParams?: { tenant?: string; slug?: string } }) {
    const tenantSlug = searchParams?.tenant || searchParams?.slug || getTenantSlugServer();
    const servicesData = await getServices(tenantSlug);
    const tenantDetails = await getTenantDetails(tenantSlug);
    console.log('TENANT DETAILS FETCHED:', { tenantSlug, tenantDetails });

    const cookieStore = cookies();
    const userId = cookieStore.get('customer-id')?.value || '';
    const buildUrl = (page?: string) => {
        if (page === 'service') {
            return '/services';
        }
        return page ? `/${page}` : '/';
    };

    // Map backend services to frontend UI format with design details matching urbancompany-clone
    const services = servicesData.map((s: any, index: number) => {
        const details = getServiceDetails(s.name, index);
        return {
            id: s.id,
            name: s.name,
            description: s.description || 'Professional home service delivered by certified professionals.',
            price: s.basePrice,
            originalPrice: s.basePrice + details.originalPriceOffset,
            slug: s.slug,
            imageUrl: s.imageUrl || null,   // ← real image from tenant upload
            ...details,
            duration: formatDuration(s.baseDuration)
        };
    });

    // Vetted professionals data
    const professionals = [
        { initials: 'RK', name: 'Ravi Kumar', skill: 'AC Technician', rating: '4.9', jobs: '428', badge: '⚡ Elite Pro', bg: 'from-blue-600 to-indigo-800' },
        { initials: 'PS', name: 'Priya Sharma', skill: 'Beauty & Wellness', rating: '4.8', jobs: '312', badge: '💎 Gold Pro', bg: 'from-rose-500 to-pink-700' },
        { initials: 'AM', name: 'Arjun Mehta', skill: 'Home Cleaning', rating: '4.9', jobs: '560', badge: '⭐ Top Rated', bg: 'from-emerald-500 to-teal-700' },
        { initials: 'SN', name: 'Sunita Naidu', skill: 'Interior Painting', rating: '4.7', jobs: '290', badge: '✅ Verified Pro', bg: 'from-violet-500 to-purple-700' },
    ];

    // Group services by category to dynamically build categories list mentioned by tenant
    const categoriesMap = new Map<string, { id: string; name: string; slug: string; iconUrl?: string | null; count: number }>();
    servicesData.forEach((s: any) => {
        if (s.category) {
            const cat = s.category;
            if (!categoriesMap.has(cat.id)) {
                categoriesMap.set(cat.id, {
                    id: cat.id,
                    name: cat.name,
                    slug: cat.slug,
                    iconUrl: cat.iconUrl,
                    count: 1
                });
            } else {
                const existing = categoriesMap.get(cat.id)!;
                existing.count += 1;
            }
        }
    });

    const categories = Array.from(categoriesMap.values()).map(cat => {
        const details = getCategoryDetails(cat.name);
        return {
            name: cat.name,
            slug: cat.slug,
            count: `${cat.count} service${cat.count > 1 ? 's' : ''}`,
            icon: cat.iconUrl || details.icon,
            tag: details.tag
        };
    });

    return (
        <div className="min-h-screen bg-[#FAFAF8] text-[#1B2B4B] font-sans antialiased">

            {/* Hero Section */}
            <section className="bg-gradient-to-br from-[#1B2B4B] via-[#1E3058] to-[#2B4080] text-white py-16 md:py-24 px-4 sm:px-6 lg:px-8 relative overflow-hidden">
                <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-12 items-center relative z-10">

                    {/* Hero Info */}
                    <div className="space-y-6">
                        <div className="inline-flex items-center gap-1.5 bg-[#F5A623]/20 text-[#F5A623] rounded-full px-4 py-1 text-sm font-semibold">
                            <span>⭐</span> Voted #1 {tenantDetails?.name || 'Home Service'} Platform
                        </div>
                        <h1 className="text-4xl sm:text-5xl md:text-6xl font-extrabold tracking-tight leading-none font-serif">
                            Need Help at Home?<br />
                            <span className="text-[#F5A623] text-3xl sm:text-4xl md:text-5xl block mt-2">Book Verified <br />Experts Instantly</span>
                        </h1>
                        <p className="text-lg text-white/80 max-w-lg leading-relaxed">
                            Book top-rated, certified professionals for home cleaning, plumbing, repairs, beauty, and more—right to your door.
                        </p>

                        {/* Search Bar Container */}
                        <HeroSearchBar categories={categories} />

                        {/* Stats grid — values are configurable via the admin dashboard */}
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-6 pt-6 border-t border-white/10">
                            <div>
                                <div className="text-2xl sm:text-3xl font-bold">
                                    {tenantDetails?.heroStats?.happyCustomers || '5M+'}
                                </div>
                                <div className="text-xs text-white/65 mt-0.5">Happy Customers</div>
                            </div>
                            <div>
                                <div className="text-2xl sm:text-3xl font-bold">
                                    {tenantDetails?.heroStats?.verifiedPros || '50K+'}
                                </div>
                                <div className="text-xs text-white/65 mt-0.5">Verified Pros</div>
                            </div>
                            <div>
                                <div className="text-2xl sm:text-3xl font-bold">
                                    {tenantDetails?.heroStats?.avgRating || '4.8★'}
                                </div>
                                <div className="text-xs text-white/65 mt-0.5">Avg. Rating</div>
                            </div>
                            <div>
                                <div className="text-2xl sm:text-3xl font-bold">
                                    {tenantDetails?.heroStats?.citiesValue || (tenantDetails?.serviceLocation ? '1' : '200+')}
                                </div>
                                <div className="text-xs text-white/65 mt-0.5">
                                    {tenantDetails?.heroStats?.citiesLabel || (tenantDetails?.serviceLocation ? `Active in ${tenantDetails.serviceLocation}` : 'Cities Covered')}
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Hero Graphic */}
                    <div className="hidden lg:flex justify-center items-center">
                        <HeroGraphic />
                    </div>

                </div>
            </section>

            {/* Categories Browse Section */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
                <div className="flex justify-between items-end mb-10">
                    <div>
                        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight font-serif text-[#1B2B4B]">Browse by Category</h2>
                        <p className="text-sm text-gray-500 mt-1">Find the right expert for every job at home</p>
                    </div>
                    <Link href={buildUrl('service')} className="text-sm font-bold text-[#F5A623] hover:text-[#e0941a] flex items-center gap-1 group">
                        View All Categories <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                    </Link>
                </div>

                {categories.length > 0 ? (
                    <div className="flex overflow-x-auto gap-4 pb-4 no-scrollbar snap-x scroll-smooth">
                        {categories.map((cat, idx) => (
                            <Link
                                key={idx}
                                href={`${buildUrl('service')}?category=${cat.slug}`}
                                className="bg-white border border-[#E8EBF2] hover:border-[#1B2B4B] rounded-2xl p-6 text-center cursor-pointer transition-all duration-300 hover:shadow-xl hover:-translate-y-1 relative group overflow-hidden block flex-shrink-0 w-[170px] sm:w-[190px] md:w-[210px] snap-start"
                            >
                                {cat.tag && (
                                    <span className={`absolute top-2 right-2 text-[9px] font-black tracking-wider px-2 py-0.5 rounded-full ${cat.tag === 'HOT' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'
                                        }`}>
                                        {cat.tag}
                                    </span>
                                )}
                                <div className="mb-3 transform group-hover:scale-110 transition-transform duration-300 flex justify-center items-center h-12">
                                    {cat.icon && (cat.icon.startsWith('http') || cat.icon.startsWith('/') || cat.icon.startsWith('data:')) ? (
                                        <img src={cat.icon} alt={cat.name} className="w-12 h-12 object-cover rounded-xl" />
                                    ) : (
                                        <span className="text-4xl">{cat.icon}</span>
                                    )}
                                </div>
                                <div className="font-bold text-sm text-[#1B2B4B]">{cat.name}</div>
                                <div className="text-xs text-gray-400 mt-1">{cat.count}</div>
                            </Link>
                        ))}
                    </div>
                ) : (
                    <div className="text-center py-16 bg-white rounded-2xl border border-gray-100 shadow-sm">
                        <div className="text-5xl mb-4">🗂️</div>
                        <h3 className="text-lg font-bold text-gray-900 mb-1">No Categories Configured</h3>
                        <p className="text-gray-500 text-sm">Please log in to the admin dashboard to initialize categories.</p>
                    </div>
                )}
            </section>

            {/* Popular Services Section */}
            <section className="bg-[#F4F6FB] py-16 px-4 sm:px-6 lg:px-8">
                <div className="max-w-7xl mx-auto">
                    <div className="flex justify-between items-end mb-10">
                        <div>
                            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight font-serif text-[#1B2B4B]">Most Popular Services</h2>
                            <p className="text-sm text-gray-500 mt-1">Booked thousands of times this month</p>
                        </div>
                        <Link href={buildUrl('service')} className="text-sm font-bold text-[#F5A623] hover:text-[#e0941a] flex items-center gap-1 group">
                            See All Services <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                        </Link>
                    </div>

                    {services.length > 0 ? (
                        <div className="flex overflow-x-auto gap-6 pb-6 no-scrollbar snap-x scroll-smooth">
                            {services.map((service: any) => (
                                <div key={service.id} className="bg-white rounded-2xl overflow-hidden border border-[#E8EBF2] hover:border-[#1B2B4B]/30 hover:shadow-2xl hover:-translate-y-1.5 transition-all duration-300 flex flex-col justify-between flex-shrink-0 w-[290px] sm:w-[340px] md:w-[380px] snap-start">
    
                                    <div>
                                        {/* Service Visual — real image OR emoji gradient fallback */}
                                        {service.imageUrl ? (
                                            <div className="relative h-44 bg-[#0F1E38] overflow-hidden flex items-center justify-center border-b border-[#E8EBF2]">
                                                {/* Ambient blurred background to fill any left/right aspect ratio spaces */}
                                                <img
                                                    src={service.imageUrl}
                                                    alt=""
                                                    className="absolute inset-0 w-full h-full object-cover filter blur-xl opacity-30 scale-110 select-none pointer-events-none"
                                                />
                                                {/* Fully visible and sharp service image in foreground */}
                                                <img
                                                    src={service.imageUrl}
                                                    alt={service.name}
                                                    className="relative z-10 w-full h-full object-contain transition-transform duration-500 hover:scale-105"
                                                />
                                                <span className={`absolute top-4 left-4 ${service.badgeBg} text-white text-[10px] font-black tracking-wider uppercase px-2.5 py-1 rounded-full shadow-md z-20`}>
                                                    {service.badge}
                                                </span>
                                            </div>
                                        ) : (
                                            <div className={`bg-gradient-to-br ${service.bgGradient} h-44 flex items-center justify-center text-7xl relative`}>
                                                {service.icon}
                                                <span className={`absolute top-4 left-4 ${service.badgeBg} text-white text-[10px] font-black tracking-wider uppercase px-2.5 py-1 rounded-full z-10`}>
                                                    {service.badge}
                                                </span>
                                            </div>
                                        )}
                                        {/* Body Description */}
                                        <div className="p-6">
                                            <h3 className="font-bold text-lg text-[#1B2B4B] mb-2">{service.name}</h3>
    
                                            {/* Meta features */}
                                            <div className="flex items-center gap-4 text-xs font-semibold text-gray-500 mb-4">
                                                <span className="flex items-center gap-1">⭐ 4.9 (1.8k)</span>
                                                <span>⏱️ {service.duration}</span>
                                                <span>🏠 At Home</span>
                                            </div>
    
                                            <p className="text-sm text-gray-500 line-clamp-2 leading-relaxed">
                                                {service.description}
                                            </p>
                                        </div>
                                    </div>
    
                                    {/* Price / Action Footer */}
                                    <div className="px-6 pb-6 pt-2 border-t border-gray-50 flex items-center justify-between">
                                        <div>
                                            <span className="text-xs text-gray-400 block font-bold">Standard Price</span>
                                            <span className="text-xl font-extrabold text-[#1B2B4B]">
                                                ₹{service.price}
                                                <s className="text-xs text-gray-400 font-normal ml-1.5">₹{service.originalPrice}</s>
                                            </span>
                                        </div>
                                        <Link href={`/services/${service.slug}`} className="bg-[#1B2B4B] hover:bg-[#2B4080] text-white px-5 py-2.5 rounded-xl text-xs font-black transition-all active:scale-95">
                                            Book Now
                                        </Link>
                                    </div>
    
                                </div>
                            ))}
                        </div>
                    ) : (
                        <div className="text-center py-16 bg-white rounded-2xl border border-[#E8EBF2] shadow-sm">
                            <div className="text-5xl mb-4">🛠️</div>
                            <h3 className="text-lg font-bold text-gray-900 mb-1">No Services Configured</h3>
                            <p className="text-gray-500 text-sm">Please log in to the admin dashboard to initialize services.</p>
                        </div>
                    )}
                </div>
            </section>

            {/* How It Works Section */}
            <section className="bg-gradient-to-br from-[#F8F9FF] to-[#EFF6FF] py-16 px-4 sm:px-6 lg:px-8 border-y border-[#E8EBF2]">
                <div className="max-w-7xl mx-auto text-center">
                    <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight font-serif text-[#1B2B4B]">How we work</h2>
                    <p className="text-sm text-gray-500 mt-2">Simple, fast, and reliable—from booking to doorstep</p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 mt-12">
                        {[
                            { icon: Smartphone, step: '1', title: 'Choose a Service', desc: 'Browse hundreds of home services and select what you need with ease.', color: 'text-blue-600 bg-blue-50/80 border-blue-100' },
                            { icon: Calendar, step: '2', title: 'Pick a Time Slot', desc: 'Schedule at your convenience—same day, next day, or whenever works.', color: 'text-amber-600 bg-amber-50/80 border-amber-100' },
                            { icon: CheckCircle2, step: '3', title: 'Get Confirmed', desc: 'Receive instant booking confirmation and pro details on your phone.', color: 'text-emerald-600 bg-emerald-50/80 border-emerald-100' },
                            { icon: Trophy, step: '4', title: 'Enjoy the Service', desc: 'A verified professional arrives on time. Pay after you are fully satisfied.', color: 'text-rose-600 bg-rose-50/80 border-rose-100' },
                        ].map((item, idx) => {
                            const IconComponent = item.icon;
                            return (
                                <div key={idx} className="relative group text-center space-y-4">
                                    <div className={`w-16 h-16 rounded-full shadow-md border flex items-center justify-center mx-auto group-hover:scale-110 transition-transform duration-300 ${item.color}`}>
                                        <IconComponent className="w-7 h-7" />
                                    </div>
                                    <div className="w-8 h-8 rounded-full bg-[#1B2B4B] text-white text-sm font-bold flex items-center justify-center mx-auto shadow-md">
                                        {item.step}
                                    </div>
                                    <h3 className="font-bold text-base text-[#1B2B4B]">{item.title}</h3>
                                    <p className="text-sm text-gray-500 max-w-[240px] mx-auto leading-relaxed">{item.desc}</p>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* Meet Top Professionals */}
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
                <div className="flex justify-between items-end mb-10">
                    <div>
                        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight font-serif text-[#1B2B4B]">Meet Our Top Professionals</h2>
                        <p className="text-sm text-gray-500 mt-1">Vetted, trained, and background-checked for your safety</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                    {professionals.map((pro, idx) => (
                        <div key={idx} className="bg-white border border-[#E8EBF2] rounded-2xl p-6 text-center hover:shadow-xl transition-all duration-300">
                            <div className={`w-20 h-20 rounded-full bg-gradient-to-br ${pro.bg} text-white font-bold text-2xl flex items-center justify-center mx-auto mb-4 border-4 border-amber-400 shadow-md`}>
                                {pro.initials}
                            </div>
                            <h3 className="font-extrabold text-[#1B2B4B]">{pro.name}</h3>
                            <p className="text-xs text-gray-400 font-bold uppercase tracking-wider mt-1">{pro.skill}</p>

                            <div className="flex items-center justify-center gap-1.5 text-xs text-gray-500 font-bold mt-3 bg-gray-50 py-1.5 px-3 rounded-full w-fit mx-auto">
                                <span className="text-amber-500">★</span> {pro.rating}
                                <span className="text-gray-300">•</span>
                                <span>{pro.jobs} jobs</span>
                            </div>

                            <span className="inline-block mt-4 text-[10px] font-black uppercase tracking-wider bg-[#E8F8F2] text-[#2DBD8F] px-3 py-1 rounded-full">
                                {pro.badge}
                            </span>
                        </div>
                    ))}
                </div>
            </section>

            {/* Testimonials */}
            <section className="bg-[#1B2B4B] text-white py-16 px-4 sm:px-6 lg:px-8">
                <div className="max-w-7xl mx-auto">
                    <div className="text-center mb-12">
                        <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight font-serif text-white">What Customers Say</h2>
                        <p className="text-sm text-white/60 mt-2">Real reviews from real people across the platform</p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        {[
                            { initial: 'A', name: 'Ananya Krishnan', loc: 'Bangalore', text: 'The cleaning team was so thorough and professional. My apartment hasn\'t looked this good in years. Absolutely worth every rupee!' },
                            { initial: 'R', name: 'Rahul', loc: 'Mumbai', text: 'The AC technician arrived on time and fixed the issue in under an hour. Great service at a fraction of what other companies charge.', avatarBg: 'bg-emerald-500' },
                            { initial: 'M', name: 'Meena ', loc: 'Ahmedabad', text: 'Got my eyebrows and facial done at home. The beautician was skilled and used quality products. So convenient—I\'m never going to a salon again!', avatarBg: 'bg-rose-500' }
                        ].map((review, idx) => (
                            <div key={idx} className="bg-white/5 border border-white/10 rounded-2xl p-6 flex flex-col justify-between">
                                <div className="space-y-4">
                                    <div className="text-amber-400 text-lg">★★★★★</div>
                                    <p className="text-white/80 text-sm leading-relaxed">"{review.text}"</p>
                                </div>
                                <div className="flex items-center gap-3 mt-6">
                                    <div className={`w-10 h-10 rounded-full ${review.avatarBg || 'bg-amber-500'} flex items-center justify-center font-bold text-white text-sm`}>
                                        {review.initial}
                                    </div>
                                    <div>
                                        <div className="text-sm font-bold text-white">{review.name}</div>
                                        <div className="text-[11px] text-white/50">📍 {tenantDetails?.serviceLocation || 'Verified Area'}</div>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </section>


            {/* Premium Features Footer Banner */}
            <section className="bg-[#0F1E38] text-white/50 border-b border-white/5 py-12 px-4 sm:px-6 lg:px-8">
                <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-6">
                    <div className="flex items-center gap-3">
                        <div className="text-3xl font-serif text-white">{tenantDetails?.name ? tenantDetails.name : 'Service Platform'}</div>
                        <div className="h-4 w-px bg-white/20"></div>
                        <p className="text-xs text-white/60">India's most trusted {tenantDetails?.name || 'home services'} platform</p>
                    </div>
                    <div className="flex flex-wrap gap-4 justify-center">
                        <span className="bg-white/5 px-4 py-1.5 rounded-full text-xs font-semibold text-white/80 flex items-center gap-1.5">
                            <Shield className="w-3.5 h-3.5 text-amber-400" /> Secure Payments
                        </span>
                        <span className="bg-white/5 px-4 py-1.5 rounded-full text-xs font-semibold text-white/80 flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" /> Background Checked
                        </span>
                        <span className="bg-white/5 px-4 py-1.5 rounded-full text-xs font-semibold text-white/80 flex items-center gap-1.5">
                            <Award className="w-3.5 h-3.5 text-sky-400" /> Service Guarantee
                        </span>
                    </div>
                </div>
            </section>

            {/* Footer */}
            <footer className="bg-[#0F1E38] text-white/65 py-12 px-4 sm:px-6 lg:px-8">
                <div className="max-w-7xl mx-auto">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-12">
                        <div className="space-y-4">
                            <h3 className="text-white font-bold text-sm uppercase tracking-wider">About Us</h3>
                            <p className="text-sm leading-relaxed text-white/50">
                                Vetted professionals, transparent rates, and prompt, reliable home services at your doorstep.
                            </p>
                        </div>
                        <div className="space-y-4">
                            <h3 className="text-white font-bold text-sm uppercase tracking-wider">Our Services</h3>
                            <ul className="space-y-2 text-sm text-white/50">
                                <li><Link href={buildUrl('service')} className="hover:text-[#F5A623] transition-colors">Home Cleaning</Link></li>
                                <li><Link href={buildUrl('service')} className="hover:text-[#F5A623] transition-colors">AC Repair & Maintenance</Link></li>
                                <li><Link href={buildUrl('service')} className="hover:text-[#F5A623] transition-colors">Plumbing & Drainage</Link></li>
                                <li><Link href={buildUrl('service')} className="hover:text-[#F5A623] transition-colors">Electricians & Wiring</Link></li>
                            </ul>
                        </div>
                        <div className="space-y-4">
                            <h3 className="text-white font-bold text-sm uppercase tracking-wider">Get in Touch</h3>
                            <ul className="space-y-2 text-sm text-white/50">
                                <li>Phone: {tenantDetails?.servicePhone || '+91 98765 43210'}</li>
                                <li>Email: {tenantDetails?.serviceEmail || 'support@serviceplatform.com'}</li>
                                <li>WhatsApp: {tenantDetails?.serviceWhatsapp || '+91 98765 43210'}</li>
                            </ul>
                        </div>
                    </div>

                    <div className="border-t border-white/5 pt-8 flex flex-col sm:flex-row justify-between items-center gap-4 text-xs text-white/40 font-bold">
                        <p>© 2026 {tenantDetails?.name ? tenantDetails.name : 'Service Platform'} Pvt. Ltd. All rights reserved.</p>
                        <div className="flex gap-4">
                            <a href="#" className="hover:text-[#F5A623] transition-colors">Terms of Service</a>
                            <span>•</span>
                            <a href="#" className="hover:text-[#F5A623] transition-colors">Privacy Policy</a>
                        </div>
                    </div>
                </div>
            </footer>

        </div>
    )
}
