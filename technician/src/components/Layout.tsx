import { useState, useEffect, useRef } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useTechnicianStore } from '../store/technicianStore';
import {
    LayoutDashboard,
    IndianRupee,
    User,
    LogOut,
    Bell,
    ChevronLeft,
    ChevronRight,
} from 'lucide-react';

const API_BASE = import.meta.env.VITE_API_URL?.replace('/api/v1', '') || 'http://localhost:3000';

const getPhotoUrl = (url: string) => {
    if (!url) return '';
    if (url.startsWith('http')) return url;
    return `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
};

function buildNavPath(_technician: any, page: string): string {
    return `/${page}`;
}

const NAV_PAGES = [
    { page: 'dashboard', label: 'Dashboard', Icon: LayoutDashboard },
    { page: 'earnings',  label: 'Earnings',  Icon: IndianRupee     },
    { page: 'profile',   label: 'Profile',   Icon: User            },
];

interface LayoutProps {
    title: string;
    subtitle?: string;
    actions?: React.ReactNode;
    children: React.ReactNode;
}

export default function Layout({ title, subtitle, actions, children }: LayoutProps) {
    const { technician, logout, notifications, markAllAsRead, clearNotifications } = useTechnicianStore();
    const location  = useLocation();
    const navigate  = useNavigate();
    const [collapsed, setCollapsed] = useState(false);
    const [showNotifications, setShowNotifications] = useState(false);
    const notificationRef = useRef<HTMLDivElement>(null);

    const unreadCount = notifications.filter(n => !n.read).length;

    // Relative time formatting helper
    const formatRelativeTime = (isoString: string) => {
        try {
            const diffMs = Date.now() - new Date(isoString).getTime();
            const diffMins = Math.floor(diffMs / 60000);
            const diffHours = Math.floor(diffMins / 60);
            if (diffMins < 1) return 'Just now';
            if (diffMins < 60) return `${diffMins} min${diffMins > 1 ? 's' : ''} ago`;
            if (diffHours < 24) return `${diffHours} hour${diffHours > 1 ? 's' : ''} ago`;
            if (diffHours < 48) return 'Yesterday';
            return new Date(isoString).toLocaleDateString();
        } catch (e) {
            return 'Just now';
        }
    };

    // Close notifications panel on clicking outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (notificationRef.current && !notificationRef.current.contains(event.target as Node)) {
                setShowNotifications(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const badgeStyles: Record<string, { bg: string, text: string, label: string }> = {
        NEW_JOB: { bg: 'bg-blue-50 border-blue-200/50', text: 'text-blue-600', label: 'New Job' },
        STATUS_CHANGED: { bg: 'bg-green-50 border-green-200/50', text: 'text-green-600', label: 'Status' },
        RESCHEDULED: { bg: 'bg-yellow-50 border-yellow-200/50', text: 'text-yellow-600', label: 'Reschedule' },
        CANCELLED: { bg: 'bg-red-50 border-red-200/50', text: 'text-red-600', label: 'Cancelled' }
    };

    const handleLogout = () => {
        logout();
        navigate('/');
    };

    const profileIncomplete =
        !technician?.lastName ||
        !technician?.bankAccountNumber ||
        !technician?.profilePhotoUrl;

    return (
        <div className="flex min-h-screen bg-[#F8FAFC]">

            {/* ─────────────────── SIDEBAR ─────────────────── */}
            <aside className={`sidebar ${collapsed ? 'collapsed' : ''}`}>

                {/* Logo + Toggle */}
                <div className="sidebar-logo">
                    <div className="sidebar-logo-text">
                        <div className="sidebar-logo-brand">
                            {technician?.tenant?.name ? technician.tenant.name : 'Technician'}
                        </div>
                        <div className="sidebar-logo-sub">Technician Portal</div>
                    </div>

                    {/* Minimize / Expand button */}
                    <button
                        className="sidebar-toggle"
                        onClick={() => setCollapsed(c => !c)}
                        title={collapsed ? 'Expand sidebar' : 'Minimize sidebar'}
                    >
                        <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                </div>

                {/* Navigation */}
                <nav className="sidebar-nav">
                    {!collapsed && <div className="sidebar-label">Main Menu</div>}

                    {NAV_PAGES.map(({ page, label, Icon }) => {
                        const to = buildNavPath(technician, page);
                        // Active when the current path ends with /{page}
                        const isActive = location.pathname.endsWith(`/${page}`);
                        const showDot = label === 'Profile' && profileIncomplete;
                        return (
                            <Link
                                key={page}
                                to={to}
                                data-label={label}
                                className={`sidebar-item ${isActive ? 'active' : ''}`}
                                title={collapsed ? label : undefined}
                            >
                                <Icon className="sidebar-icon" />
                                <span className="sidebar-item-label">{label}</span>
                                {showDot && <span className="sidebar-dot" />}
                            </Link>
                        );
                    })}

                    {/* Divider */}
                    <div className="my-2 h-px bg-slate-200/60 mx-1" />

                    {!collapsed && <div className="sidebar-label">Account</div>}

                    <button
                        onClick={handleLogout}
                        data-label="Sign Out"
                        className="sidebar-item w-full text-left"
                        title={collapsed ? 'Sign Out' : undefined}
                    >
                        <LogOut className="sidebar-icon" />
                        <span className="sidebar-item-label">Sign Out</span>
                    </button>
                </nav>

                {/* Profile Footer */}
                <div className="sidebar-footer">
                    {!collapsed && (
                        <Link
                            to={buildNavPath(technician, 'profile')}
                            data-label={technician?.firstName || 'Profile'}
                            className="sidebar-profile"
                        >
                            <div className="sidebar-profile-text">
                                <div className="sidebar-profile-name">
                                    {technician?.firstName} {technician?.lastName || ''}
                                </div>
                                <div className="sidebar-profile-role">
                                    {technician?.isAvailable ? 'Online' : 'Offline'}
                                </div>
                            </div>
                            <ChevronRight className="w-4 h-4 text-slate-400/80 flex-shrink-0" />
                        </Link>
                    )}
                </div>
            </aside>

            {/* ─────────────────── TOP BAR ─────────────────── */}
            <header className={`topbar ${collapsed ? 'sidebar-collapsed' : ''}`}>
                <div className="flex-1 min-w-0">
                    <div className="topbar-title">{title}</div>
                    {subtitle && <div className="topbar-subtitle">{subtitle}</div>}
                </div>

                {/* Tenant name badge */}
                {technician?.tenant?.name && (
                    <div className="hidden sm:flex items-center gap-1.5 bg-[#EEF3FF] border border-[#1A56FF]/15 text-[#1A56FF] text-[11px] font-bold px-3 py-1.5 rounded-xl select-none">
                        <span className="w-2 h-2 rounded-full bg-[#1A56FF] flex-shrink-0" />
                        {technician.tenant.name}
                    </div>
                )}

                <div className="flex items-center gap-3">
                    {actions}

                    {/* Profile incomplete badge */}
                    {profileIncomplete && (
                        <Link
                            to={buildNavPath(technician, 'profile')}
                            className="flex items-center gap-2 bg-red-50 border border-red-200/60 text-red-600 text-xs font-bold px-3 py-2 rounded-xl hover:bg-red-100 transition-colors animate-pulse"
                        >
                            <span className="w-2 h-2 rounded-full bg-red-500 flex-shrink-0" />
                            Complete Profile
                        </Link>
                    )}

                    {/* Notification bell dropdown panel */}
                    <div className="relative" ref={notificationRef}>
                        <button 
                            onClick={() => {
                                setShowNotifications(!showNotifications);
                                if (!showNotifications && unreadCount > 0) {
                                    markAllAsRead();
                                }
                            }}
                            className="relative w-9 h-9 bg-white border border-slate-200 rounded-xl flex items-center justify-center hover:bg-slate-50 transition-all cursor-pointer shadow-sm active:scale-95"
                            title="Notifications"
                        >
                            <Bell className="w-4 h-4 text-slate-400" />
                            {unreadCount > 0 && (
                                <>
                                    <span className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full border border-white animate-pulse" />
                                    <span className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full border border-white scale-125 opacity-25 animate-ping" />
                                </>
                            )}
                        </button>

                        {showNotifications && (
                            <div className="absolute right-0 mt-2 w-80 bg-white border border-slate-200 rounded-2xl shadow-xl z-50 p-4 animate-scaleIn transition-all">
                                <div className="flex items-center justify-between border-b border-slate-100 pb-2 mb-3 shrink-0">
                                    <h4 className="text-xs font-black uppercase text-slate-800 tracking-wider">
                                        Notifications ({notifications.length})
                                    </h4>
                                    {notifications.length > 0 && (
                                        <button 
                                            onClick={() => {
                                                clearNotifications();
                                                setShowNotifications(false);
                                            }}
                                            className="text-[10px] font-black uppercase text-red-600 hover:text-red-700 transition-colors cursor-pointer"
                                        >
                                            Clear All
                                        </button>
                                    )}
                                </div>

                                <div className="max-h-80 overflow-y-auto pr-1 space-y-2 select-none scrollbar-thin">
                                    {notifications.length === 0 ? (
                                        <div className="py-8 text-center text-xs text-slate-400 italic">
                                            No notifications found.
                                        </div>
                                    ) : (
                                        notifications.map((notif) => {
                                            const badge = badgeStyles[notif.type] || { bg: 'bg-slate-50 border-slate-200/50', text: 'text-slate-500', label: notif.type };
                                            return (
                                                <div 
                                                    key={notif.id} 
                                                    className={`p-3 rounded-xl border border-slate-100/60 transition-all ${
                                                        !notif.read ? 'bg-red-500/5 border-red-500/10' : 'bg-slate-50/50'
                                                    }`}
                                                >
                                                    <div className="flex items-start justify-between gap-2">
                                                        <div className="flex flex-col gap-1 min-w-0">
                                                            <div className="flex items-center gap-1.5 flex-wrap">
                                                                <span className="text-[11px] font-black text-slate-800 leading-none">
                                                                    {notif.title}
                                                                </span>
                                                                <span className={`text-[8px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded border ${badge.bg} ${badge.text}`}>
                                                                    {badge.label}
                                                                </span>
                                                            </div>
                                                            <p className="text-[10px] text-slate-500 font-semibold leading-relaxed mt-1">
                                                                {notif.message}
                                                            </p>
                                                        </div>
                                                        <span className="text-[8px] font-bold text-slate-400 shrink-0 whitespace-nowrap pt-0.5">
                                                            {formatRelativeTime(notif.timestamp)}
                                                        </span>
                                                    </div>
                                                </div>
                                            );
                                        })
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Avatar chip */}
                    <Link
                        to={buildNavPath(technician, 'profile')}
                        className="flex items-center gap-2.5 bg-white border border-slate-200 px-3 py-1.5 rounded-xl hover:bg-slate-50 transition-all cursor-pointer relative animate-scaleIn"
                    >
                        <div className="relative flex-shrink-0">
                            <div className="w-7 h-7 rounded-lg bg-[#EEF3FF] flex items-center justify-center overflow-hidden flex-shrink-0">
                                {technician?.profilePhotoUrl ? (
                                    <img
                                        src={getPhotoUrl(technician.profilePhotoUrl)}
                                        alt="Profile"
                                        className="w-full h-full object-cover"
                                        onError={(e) => {
                                            e.currentTarget.src = `https://ui-avatars.com/api/?name=${technician?.firstName}&background=1A56FF&color=fff`;
                                        }}
                                    />
                                ) : (
                                    <span className="text-xs font-bold text-[#1A56FF]">
                                        {technician?.firstName?.[0] || 'T'}
                                    </span>
                                )}
                            </div>
                            {/* Dynamic online status dot */}
                            <span 
                                className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border border-white ${
                                    technician?.isAvailable ? 'bg-green-500' : 'bg-red-500'
                                    }`} 
                            />
                        </div>
                        <div className="hidden sm:block">
                            <div className="text-xs font-bold text-slate-800 leading-tight">
                                {technician?.firstName}
                            </div>
                            <div className="text-[10px] text-slate-400 font-medium">Technician</div>
                        </div>
                    </Link>
                </div>
            </header>

            {/* ─────────────────── MAIN CONTENT ─────────────────── */}
            <main className={`page-wrapper flex-1 ${collapsed ? 'sidebar-collapsed' : ''}`}>
                <div className="page-content animate-fadeIn">
                    {children}
                </div>
            </main>
        </div>
    );
}
