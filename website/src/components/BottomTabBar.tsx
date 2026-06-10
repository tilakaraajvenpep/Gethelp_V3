'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Search, CalendarClock, User } from 'lucide-react';
import { useCustomerAuth } from '@/hooks/useCustomerAuth';
import { useTenantUrl } from '@/hooks/useTenantUrl';

export default function BottomTabBar() {
    const pathname = usePathname();
    const { isAuthenticated } = useCustomerAuth();
    const url = useTenantUrl();

    const tabs = [
        { name: 'Home',     path: url(),           internal: '/',         icon: Home         },
        { name: 'Services', path: url('services'), internal: '/services', icon: Search       },
        ...(isAuthenticated ? [
            { name: 'Bookings', path: url('bookings'), internal: '/bookings', icon: CalendarClock },
            { name: 'Profile',  path: url('profile'),  internal: '/profile',  icon: User         },
        ] : [
            { name: 'Sign In',  path: url('login'),    internal: '/login',    icon: User         }
        ])
    ];

    return (
        <div className="md:hidden fixed bottom-0 left-0 right-0 bg-white/90 backdrop-blur-xl border-t border-gray-200/50 pb-safe z-50">
            <div className="flex justify-around items-center h-16">
                {tabs.map((tab) => {
                    const isActive =
                        pathname === tab.internal ||
                        (tab.internal !== '/' && pathname.startsWith(tab.internal));
                    const Icon = tab.icon;
                    return (
                        <Link
                            key={tab.name}
                            href={tab.path}
                            className={`flex flex-col items-center justify-center w-full h-full space-y-1 transition-colors ${
                                isActive ? 'text-[#6C63FF]' : 'text-gray-400 hover:text-gray-600'
                            }`}
                        >
                            <Icon className={`w-6 h-6 ${isActive ? 'stroke-2' : 'stroke-[1.5]'}`} />
                            <span className="text-[10px] font-medium">{tab.name}</span>
                        </Link>
                    );
                })}
            </div>
        </div>
    );
}
