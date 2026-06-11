import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import apiClient from '../api/client';
import { 
    Users, 
    CalendarCheck, 
    TrendingUp,
    ArrowUpRight,
    PlusCircle,
    FileSearch,
    Coins,
    Star,
    Award,
    Download,
    BarChart3,
    Save,
    RefreshCw,
    X,
    SlidersHorizontal,
} from 'lucide-react';
import { useAuthStore } from '../hooks/useAuth';

interface Stats {
    totalUsers: number;
    totalTechnicians: number;
    totalOrders: number;
    revenue: number;
    platformFeePercentage: number;
    platformFees: number;
    netEarnings: number;
    statusBreakdown: {
        PENDING: number;
        ASSIGNED: number;
        CONFIRMED: number;
        TECHNICIAN_REACHED: number;
        IN_PROGRESS: number;
        COMPLETED: number;
        CANCELLED: number;
        DISPUTED: number;
    };
    monthlyTrend: Array<{
        month: string;
        bookings: number;
        revenue: number;
    }>;
    technicianLeaderboard: Array<{
        id: string;
        firstName: string;
        lastName: string;
        profilePhotoUrl: string | null;
        averageRating: number;
        totalRatings: number;
        status: string;
        completedBookings: number;
        totalEarnings: number;
        paidPayouts: number;
    }>;
    popularServices: Array<{
        id: string;
        name: string;
        basePrice: number;
        bookingsCount: number;
    }>;
}

export default function DashboardPage() {
    const navigate = useNavigate();
    const user = useAuthStore(state => state.user);
    const tenantPrefix = `/${user?.tenantSlug || 'demo'}/admin/${user?.tenantId || 'demo'}`;
    const [stats, setStats] = useState<Stats>({
        totalUsers: 0,
        totalTechnicians: 0,
        totalOrders: 0,
        revenue: 0,
        platformFeePercentage: 0,
        platformFees: 0,
        netEarnings: 0,
        statusBreakdown: {
            PENDING: 0,
            ASSIGNED: 0,
            CONFIRMED: 0,
            TECHNICIAN_REACHED: 0,
            IN_PROGRESS: 0,
            COMPLETED: 0,
            CANCELLED: 0,
            DISPUTED: 0
        },
        monthlyTrend: [],
        technicianLeaderboard: [],
        popularServices: []
    });
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // ── Hero Stats State ──────────────────────────────────────────────────────
    const [heroStats, setHeroStats] = useState({
        happyCustomers: '5M+',
        verifiedPros: '50K+',
        avgRating: '4.8★',
        citiesValue: '200+',
        citiesLabel: 'Cities Covered',
    });
    const [heroStatsLoading, setHeroStatsLoading] = useState(false);
    const [heroStatsSaving, setHeroStatsSaving] = useState(false);
    const [heroStatsSaved, setHeroStatsSaved] = useState(false);
    const [heroStatsOpen, setHeroStatsOpen] = useState(false);

    const fetchHeroStats = async () => {
        setHeroStatsLoading(true);
        try {
            const res = await apiClient.get('/admin/tenant-settings');
            if (res.data.success && res.data.data?.heroStats) {
                setHeroStats(prev => ({ ...prev, ...res.data.data.heroStats }));
            }
        } catch (e) {
            console.warn('Could not load hero stats settings:', e);
        } finally {
            setHeroStatsLoading(false);
        }
    };

    const saveHeroStats = async () => {
        setHeroStatsSaving(true);
        try {
            await apiClient.put('/admin/tenant-settings', { heroStats });
            setHeroStatsSaved(true);
            setTimeout(() => setHeroStatsSaved(false), 2500);
        } catch (e) {
            console.error('Failed to save hero stats:', e);
        } finally {
            setHeroStatsSaving(false);
        }
    };
    // ─────────────────────────────────────────────────────────────────────────

    useEffect(() => {
        const fetchStats = async () => {
            try {
                const response = await apiClient.get('/admin/dashboard');
                if (response.data.success) {
                    setStats(response.data.data);
                } else {
                    setError('The dashboard could not load data. Please check your connection.');
                }
            } catch (err: any) {
                console.error('Failed to fetch dashboard stats', err);
                setError('Backend connection failed. Please ensure the server is running on port 3000.');
            } finally {
                setLoading(false);
            }
        };
        fetchStats();
        fetchHeroStats();
    }, []);

    const handleDownloadReport = () => {
        if (!stats) return;

        const rows = [
            ["GetHelp Tenant Performance & Financial Report"],
            [`Generated On:`, new Date().toLocaleString()],
            [],
            ["1. OVERVIEW METRICS"],
            ["Metric", "Value", "Description"],
            ["Total Bookings", stats.totalOrders.toString(), "Total orders resolved or ongoing"],
            ["Total Revenue", `₹${stats.revenue}`, "Gross completed booking billing"],
            ["Platform Fees Paid", `₹${stats.platformFees}`, `${stats.platformFeePercentage}% service charge`],
            ["Net Earnings", `₹${stats.netEarnings}`, "Net income after fees"],
            []
        ];

        if (stats.monthlyTrend && stats.monthlyTrend.length > 0) {
            rows.push(["2. MONTHLY VOLUME & REVENUE GROWTH"]);
            rows.push(["Month", "Bookings Count", "Revenue"]);
            stats.monthlyTrend.forEach(item => {
                rows.push([item.month, item.bookings.toString(), `₹${item.revenue}`]);
            });
            rows.push([]);
        }

        if (stats.popularServices && stats.popularServices.length > 0) {
            rows.push(["3. SERVICE DEMAND DENSITY"]);
            rows.push(["Rank", "Service Name", "Base Price", "Bookings Count"]);
            stats.popularServices.forEach((service, idx) => {
                rows.push([
                    (idx + 1).toString(),
                    service.name,
                    `₹${service.basePrice}`,
                    service.bookingsCount.toString()
                ]);
            });
            rows.push([]);
        }

        if (stats.technicianLeaderboard && stats.technicianLeaderboard.length > 0) {
            rows.push(["4. TECHNICIAN PERFORMANCE LEADERBOARD"]);
            rows.push(["Rank", "Technician Name", "Rating", "Total Ratings", "Status", "Completed Bookings", "Earnings", "Paid Payouts"]);
            stats.technicianLeaderboard.forEach((tech, idx) => {
                const fullName = `${tech.firstName} ${tech.lastName}`;
                rows.push([
                    (idx + 1).toString(),
                    fullName,
                    tech.averageRating.toFixed(1),
                    tech.totalRatings.toString(),
                    tech.status,
                    tech.completedBookings.toString(),
                    `₹${tech.totalEarnings}`,
                    `₹${tech.paidPayouts}`
                ]);
            });
            rows.push([]);
        }

        const csvContent = rows
            .map(e => e.map(val => `"${val.replace(/"/g, '""')}"`).join(","))
            .join("\n");

        const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.setAttribute("href", url);
        link.setAttribute("download", `GetHelp_Tenant_Report_${new Date().toISOString().split('T')[0]}.csv`);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-[60vh] space-y-4">
                <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
                <p className="text-muted-foreground animate-pulse font-medium">Preparing your insights...</p>
            </div>
        );
    }

    if (error) {
        return (
            <div className="flex flex-col items-center justify-center h-[60vh] space-y-6 text-center px-4">
                <div className="w-20 h-20 bg-red-500/10 rounded-full flex items-center justify-center">
                    <FileSearch className="w-10 h-10 text-red-500" />
                </div>
                <div className="max-w-md">
                    <h2 className="text-2xl font-black tracking-tight mb-2">Connection Issues</h2>
                    <p className="text-muted-foreground font-medium">{error}</p>
                </div>
                <button 
                    onClick={() => window.location.reload()}
                    className="px-6 py-3 rounded-2xl bg-primary text-primary-foreground font-bold shadow-lg shadow-primary/20 hover:scale-105 transition-transform"
                >
                    Retry Connection
                </button>
            </div>
        );
    }

    const cards = [
        { 
            name: 'Total Bookings', 
            value: stats.totalOrders, 
            icon: CalendarCheck, 
            color: 'text-blue-500', 
            bg: 'bg-blue-500/10 border-blue-500/20',
            desc: `${stats.statusBreakdown.COMPLETED} services fulfilled`
        },
        { 
            name: 'Total Revenue', 
            value: `₹${stats.revenue.toLocaleString()}`, 
            icon: Coins, 
            color: 'text-amber-500', 
            bg: 'bg-amber-500/10 border-amber-500/20',
            desc: 'Gross completed booking billing'
        },
        { 
            name: 'Platform Fees Paid', 
            value: `₹${stats.platformFees.toLocaleString()}`, 
            icon: TrendingUp, 
            color: 'text-rose-500', 
            bg: 'bg-rose-500/10 border-rose-500/20',
            desc: `${stats.platformFeePercentage}% service charge`
        },
        { 
            name: 'Net Earnings', 
            value: `₹${stats.netEarnings.toLocaleString()}`, 
            icon: Award, 
            color: 'text-emerald-500', 
            bg: 'bg-emerald-500/10 border-emerald-500/20',
            desc: 'Net income after fees'
        },
    ];

    return (
        <div className="space-y-8 animate-fade-in pb-12">
            
            {/* Top overview row */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-4xl font-black tracking-tight flex items-center gap-3">
                        Overview
                        <span className="text-xs font-bold px-2 py-1 bg-primary/10 text-primary rounded-lg border border-primary/20 uppercase tracking-widest">
                            {useAuthStore.getState().user?.tenantId === 'demo' || !useAuthStore.getState().user?.tenantId ? 'Demo Tenant' : 'Managed Tenant'}
                        </span>
                    </h1>
                    <p className="text-muted-foreground mt-1">Real-time tenant network intelligence and earnings reports.</p>
                </div>
                <div className="flex items-center gap-3 flex-wrap">
                    <button 
                        onClick={handleDownloadReport}
                        className="px-4 py-2 rounded-xl bg-card border border-border text-sm font-bold hover:bg-muted hover:border-primary/30 hover:text-primary transition-all active:scale-95 flex items-center gap-2"
                    >
                        <Download className="w-4 h-4" />
                        Download Report
                    </button>
                    <button
                        id="configure-hero-stats-btn"
                        onClick={() => { setHeroStatsOpen(true); fetchHeroStats(); }}
                        className="px-4 py-2 rounded-xl bg-card border border-border text-sm font-bold hover:bg-muted hover:border-primary/30 hover:text-primary transition-all active:scale-95 flex items-center gap-2"
                    >
                        <SlidersHorizontal className="w-4 h-4" />
                        Configure Hero Stats
                    </button>
                    <button 
                        onClick={() => navigate(`${tenantPrefix}/bookings`)}
                        className="btn-primary shadow-lg shadow-primary/20"
                    >
                        <PlusCircle className="w-4 h-4 mr-2" />
                        Create Booking
                    </button>
                </div>
            </div>

            {/* Metrics cards row */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {cards.map((card, i) => (
                    <div 
                        key={card.name} 
                        className="glass-card p-6 border border-border border-b-4 hover:border-b-primary animate-slide-up transition-all duration-300"
                        style={{ animationDelay: `${i * 100}ms` }}
                    >
                        <div className="flex items-start justify-between">
                            <div className={`p-3 rounded-2xl ${card.bg}`}>
                                <card.icon className={`w-6 h-6 ${card.color}`} />
                            </div>
                            <div className="p-1 rounded-md bg-muted text-muted-foreground">
                                <ArrowUpRight className="w-4 h-4" />
                            </div>
                        </div>
                        <div className="mt-4">
                            <h3 className="text-muted-foreground text-xs font-bold uppercase tracking-widest">{card.name}</h3>
                            <p className="text-3xl font-black mt-1 tracking-tighter">{card.value}</p>
                            <p className="text-xs text-muted-foreground mt-1.5 font-medium">{card.desc}</p>
                        </div>
                    </div>
                ))}
            </div>

            {/* ── Website Hero Stats Modal ──────────────────────────────── */}
            {heroStatsOpen && (
                <>
                    {/* Backdrop */}
                    <div
                        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-40"
                        onClick={() => setHeroStatsOpen(false)}
                    />
                    {/* Slide-over panel */}
                    <div className="fixed top-0 right-0 h-full w-full max-w-lg z-50 flex flex-col shadow-2xl bg-background border-l border-border animate-slide-in-right">
                        {/* Header */}
                        <div className="flex items-center justify-between px-6 py-5 border-b border-border sticky top-0 bg-background z-10">
                            <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                                    <BarChart3 className="w-4.5 h-4.5 text-primary" />
                                </div>
                                <div>
                                    <h2 className="text-base font-black">Website Hero Stats</h2>
                                    <p className="text-xs text-muted-foreground">Configure numbers shown on the public homepage</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setHeroStatsOpen(false)}
                                className="w-8 h-8 rounded-xl bg-muted hover:bg-muted/80 flex items-center justify-center transition-colors"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>

                        {/* Body */}
                        <div className="flex-1 px-6 py-6 space-y-6 overflow-y-auto">
                            {/* Live preview */}
                            <div className="p-4 rounded-2xl bg-[#1B2B4B] text-white flex flex-wrap gap-6 items-center">
                                <span className="text-[10px] font-black uppercase tracking-widest text-white/40 shrink-0">Live Preview →</span>
                                {[
                                    { value: heroStats.happyCustomers, label: 'Happy Customers' },
                                    { value: heroStats.verifiedPros, label: 'Verified Pros' },
                                    { value: heroStats.avgRating, label: 'Avg. Rating' },
                                    { value: heroStats.citiesValue, label: heroStats.citiesLabel || 'Cities Covered' },
                                ].map((s, i) => (
                                    <div key={i}>
                                        <div className="text-xl font-black">{s.value}</div>
                                        <div className="text-[10px] text-white/60 mt-0.5">{s.label}</div>
                                    </div>
                                ))}
                            </div>

                            {/* Input fields */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                                {/* Happy Customers */}
                                <div>
                                    <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">
                                        Happy Customers
                                    </label>
                                    <input
                                        id="hero-stat-happy-customers"
                                        type="text"
                                        className="w-full bg-muted/30 border border-border rounded-2xl px-4 py-3 text-sm font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                                        value={heroStats.happyCustomers}
                                        onChange={e => setHeroStats(prev => ({ ...prev, happyCustomers: e.target.value }))}
                                        placeholder="e.g. 5M+"
                                    />
                                    <p className="text-[10px] text-muted-foreground mt-1 font-medium">Displayed as first stat on homepage</p>
                                </div>

                                {/* Verified Pros */}
                                <div>
                                    <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">
                                        Verified Pros
                                    </label>
                                    <input
                                        id="hero-stat-verified-pros"
                                        type="text"
                                        className="w-full bg-muted/30 border border-border rounded-2xl px-4 py-3 text-sm font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                                        value={heroStats.verifiedPros}
                                        onChange={e => setHeroStats(prev => ({ ...prev, verifiedPros: e.target.value }))}
                                        placeholder="e.g. 50K+"
                                    />
                                    <p className="text-[10px] text-muted-foreground mt-1 font-medium">Number of certified professionals</p>
                                </div>

                                {/* Avg. Rating */}
                                <div>
                                    <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">
                                        Average Rating
                                    </label>
                                    <input
                                        id="hero-stat-avg-rating"
                                        type="text"
                                        className="w-full bg-muted/30 border border-border rounded-2xl px-4 py-3 text-sm font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                                        value={heroStats.avgRating}
                                        onChange={e => setHeroStats(prev => ({ ...prev, avgRating: e.target.value }))}
                                        placeholder="e.g. 4.8★"
                                    />
                                    <p className="text-[10px] text-muted-foreground mt-1 font-medium">Include ★ symbol if desired</p>
                                </div>

                                {/* Cities Value */}
                                <div>
                                    <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">
                                        4th Stat — Value
                                    </label>
                                    <input
                                        id="hero-stat-cities-value"
                                        type="text"
                                        className="w-full bg-muted/30 border border-border rounded-2xl px-4 py-3 text-sm font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                                        value={heroStats.citiesValue}
                                        onChange={e => setHeroStats(prev => ({ ...prev, citiesValue: e.target.value }))}
                                        placeholder="e.g. 200+"
                                    />
                                    <p className="text-[10px] text-muted-foreground mt-1 font-medium">The numeric value of the 4th stat</p>
                                </div>

                                {/* Cities Label */}
                                <div className="sm:col-span-2">
                                    <label className="block text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2">
                                        4th Stat — Label
                                    </label>
                                    <input
                                        id="hero-stat-cities-label"
                                        type="text"
                                        className="w-full bg-muted/30 border border-border rounded-2xl px-4 py-3 text-sm font-bold focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all"
                                        value={heroStats.citiesLabel}
                                        onChange={e => setHeroStats(prev => ({ ...prev, citiesLabel: e.target.value }))}
                                        placeholder="e.g. Cities Covered"
                                    />
                                    <p className="text-[10px] text-muted-foreground mt-1 font-medium">The label displayed below the 4th stat</p>
                                </div>
                            </div>
                        </div>

                        {/* Footer actions */}
                        <div className="px-6 py-5 border-t border-border sticky bottom-0 bg-background flex items-center justify-between gap-3">
                            <button
                                onClick={fetchHeroStats}
                                disabled={heroStatsLoading}
                                className="px-3 py-2 rounded-xl border border-border text-sm font-bold hover:bg-muted transition-all active:scale-95 flex items-center gap-1.5 disabled:opacity-50"
                            >
                                <RefreshCw className={`w-3.5 h-3.5 ${heroStatsLoading ? 'animate-spin' : ''}`} />
                                Refresh
                            </button>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => setHeroStatsOpen(false)}
                                    className="px-4 py-2 rounded-xl border border-border text-sm font-bold hover:bg-muted transition-all active:scale-95"
                                >
                                    Cancel
                                </button>
                                <button
                                    id="save-hero-stats-btn"
                                    onClick={saveHeroStats}
                                    disabled={heroStatsSaving}
                                    className={`px-5 py-2 rounded-xl text-sm font-bold transition-all active:scale-95 flex items-center gap-2 shadow-lg ${
                                        heroStatsSaved
                                            ? 'bg-emerald-500/10 text-emerald-600 border border-emerald-500/30'
                                            : 'btn-primary shadow-primary/20'
                                    }`}
                                >
                                    {heroStatsSaving ? (
                                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                    ) : (
                                        <Save className="w-3.5 h-3.5" />
                                    )}
                                    {heroStatsSaved ? 'Saved!' : 'Save Changes'}
                                </button>
                            </div>
                        </div>
                    </div>
                </>
            )}
            {/* ─────────────────────────────────────────────────────────────── */}

            {/* Split row - Growth / Services / Technicians */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* 6-Month monthly growth trend */}
                <div className="lg:col-span-2 glass-card p-8">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h3 className="text-xl font-bold">Monthly Volume & Revenue Growth</h3>
                            <p className="text-sm text-muted-foreground">Detailed completed bookings counts and total generated sales</p>
                        </div>
                        <span className="text-xs font-bold px-3 py-1.5 bg-primary/10 text-primary border border-primary/20 rounded-xl">
                            Live Metrics
                        </span>
                    </div>

                    {stats.monthlyTrend && stats.monthlyTrend.length > 0 ? (
                        <div className="flex items-end gap-4 h-48 mt-4 pt-6 border-b border-border pb-2">
                            {stats.monthlyTrend.map((item, idx) => {
                                const maxVal = Math.max(...(stats.monthlyTrend?.map((t: any) => t.bookings) || [1]));
                                const heightPercent = maxVal > 0 ? (item.bookings / maxVal) * 80 + 10 : 10;
                                
                                return (
                                    <div key={idx} className="flex-1 h-full flex flex-col justify-end items-center group relative">
                                        {/* Tooltip */}
                                        <div className="absolute bottom-full mb-2 bg-slate-900 text-white text-xs px-3 py-2 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none shadow-2xl z-20 whitespace-nowrap text-center">
                                            <p className="font-extrabold text-primary">{item.month}</p>
                                            <p className="font-bold text-slate-100">{item.bookings} Bookings</p>
                                            <p className="text-slate-300 mt-0.5">Sales: ₹{item.revenue.toLocaleString()}</p>
                                        </div>
                                        {/* Bar wrapper with defined dimension context */}
                                        <div className="w-full flex-1 flex flex-col justify-end mb-2 h-0">
                                            <div 
                                                className="w-full rounded-t-xl bg-gradient-to-t from-primary/10 to-primary/80 group-hover:to-primary transition-all duration-300 shadow-md cursor-pointer" 
                                                style={{ height: `${heightPercent}%` }}
                                            >
                                                <div className="relative w-full h-full">
                                                    <div className="absolute inset-x-0 top-0 h-1 bg-white/25 rounded-t-xl"></div>
                                                </div>
                                            </div>
                                        </div>
                                        <span className="text-[10px] sm:text-xs font-bold text-muted-foreground block h-4 select-none whitespace-nowrap">{item.month}</span>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="h-48 flex items-center justify-center border-b border-border">
                            <p className="text-muted-foreground text-sm font-medium uppercase tracking-widest">No transaction growth logs</p>
                        </div>
                    )}
                </div>

                {/* Popular services listing with custom horizontal progress bars */}
                <div className="glass-card p-8">
                    <h3 className="text-xl font-bold mb-1">Service Demand Density</h3>
                    <p className="text-sm text-muted-foreground mb-6">Top performing service categories</p>
                    
                    {stats.popularServices && stats.popularServices.length > 0 ? (
                        <div className="space-y-6">
                            {stats.popularServices.map((service, idx) => {
                                const maxBookings = Math.max(...(stats.popularServices?.map(s => s.bookingsCount) || [1]));
                                const widthPercent = maxBookings > 0 ? (service.bookingsCount / maxBookings) * 100 : 0;
                                
                                return (
                                    <div key={service.id} className="space-y-1.5">
                                        <div className="flex items-center justify-between text-xs font-bold text-foreground">
                                            <span className="truncate max-w-[70%]">{idx + 1}. {service.name}</span>
                                            <span className="text-muted-foreground tabular-nums">{service.bookingsCount} orders</span>
                                        </div>
                                        <div className="h-2 w-full bg-muted rounded-full overflow-hidden border border-border/60">
                                            <div style={{ width: `${widthPercent}%` }} className="h-full bg-gradient-to-r from-primary/80 to-primary rounded-full transition-all duration-500"></div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="text-center py-12">
                            <FileSearch className="w-12 h-12 text-muted-foreground/25 mx-auto mb-4" />
                            <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">No services book logs</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Technician leaderboard rankings */}
            <div className="glass-card p-8">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                    <div>
                        <h3 className="text-xl font-bold">Technician Performance Leaderboard</h3>
                        <p className="text-sm text-muted-foreground">Ranking dispatch technicians based on total bookings resolved, rating score, and network earnings</p>
                    </div>
                    <button 
                        onClick={() => navigate(`${tenantPrefix}/technicians`)}
                        className="text-primary text-sm font-bold hover:underline"
                    >
                        Manage Technicians
                    </button>
                </div>

                {stats.technicianLeaderboard && stats.technicianLeaderboard.length > 0 ? (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead>
                                <tr className="border-b border-border text-muted-foreground text-xs uppercase tracking-wider font-extrabold bg-muted/30">
                                    <th className="py-4 px-4">Rank</th>
                                    <th className="py-4 px-4">Technician Name</th>
                                    <th className="py-4 px-4 text-center">Score Card</th>
                                    <th className="py-4 px-4 text-center">Status</th>
                                    <th className="py-4 px-4 text-right">Resolved Services</th>
                                    <th className="py-4 px-4 text-right">Revenue Generated</th>
                                    <th className="py-4 px-4 text-right">Completed Payouts</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-border text-sm">
                                {stats.technicianLeaderboard.map((tech, idx) => {
                                    return (
                                        <tr key={tech.id} className="hover:bg-muted/40 transition-colors group">
                                            <td className="py-4 px-4 font-bold text-muted-foreground/60">
                                                {idx === 0 ? '👑' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : idx + 1}
                                            </td>
                                            <td className="py-4 px-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-9 h-9 rounded-full bg-muted border border-border overflow-hidden flex items-center justify-center font-bold text-xs uppercase text-muted-foreground">
                                                        {tech.profilePhotoUrl ? (
                                                            <img src={tech.profilePhotoUrl} alt="avatar" className="w-full h-full object-cover" />
                                                        ) : (
                                                            `${tech.firstName.charAt(0)}${tech.lastName.charAt(0)}`
                                                        )}
                                                    </div>
                                                    <div className="flex flex-col">
                                                        <span className="font-extrabold text-foreground group-hover:text-primary transition-colors">{tech.firstName} {tech.lastName}</span>
                                                        <span className="text-xs text-muted-foreground">ID: #{tech.id.substring(0, 8)}</span>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="py-4 px-4">
                                                <div className="flex items-center justify-center gap-1">
                                                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                                                    <span className="text-sm font-extrabold text-foreground">{tech.averageRating.toFixed(1)}</span>
                                                    <span className="text-xs text-muted-foreground font-medium">({tech.totalRatings})</span>
                                                </div>
                                            </td>
                                            <td className="py-4 px-4 text-center">
                                                <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                                    tech.status === 'ACTIVE' 
                                                        ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' 
                                                        : 'bg-amber-500/10 text-amber-500 border border-amber-500/20'
                                                }`}>
                                                    {tech.status}
                                                </span>
                                            </td>
                                            <td className="py-4 px-4 text-right font-black tabular-nums text-foreground">{tech.completedBookings}</td>
                                            <td className="py-4 px-4 text-right font-extrabold text-foreground tabular-nums">₹{tech.totalEarnings.toLocaleString()}</td>
                                            <td className="py-4 px-4 text-right font-extrabold text-emerald-500 tabular-nums">₹{tech.paidPayouts.toLocaleString()}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className="text-center py-12 bg-muted/30 rounded-2xl border border-border/60">
                        <Users className="w-12 h-12 text-muted-foreground/35 mx-auto mb-4" />
                        <p className="text-xs font-bold text-muted-foreground uppercase tracking-widest">No technicians found in leaderboard registry</p>
                    </div>
                )}
            </div>
        </div>
    );
}
