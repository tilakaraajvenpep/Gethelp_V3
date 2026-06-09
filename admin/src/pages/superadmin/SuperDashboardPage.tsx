import { useState, useEffect } from 'react';
import apiClient from '../../api/client';
import { 
    Building2, 
    ArrowUpRight,
    Search,
    PlusCircle,
    Wrench,
    BookOpen,
    Coins,
    MapPin,
    Trophy
} from 'lucide-react';
import { Link } from 'react-router-dom';

interface Stats {
    totalTenants: number;
    activeTenants: number;
    inactiveTenants: number;
    totalUsers: number;
    activeTechnicians: number;
    totalBookings: number;
    totalRevenue: number;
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
    tenantComparison: Array<{
        id: string;
        name: string;
        slug: string;
        isActive: boolean;
        serviceLocation: string;
        totalBookings: number;
        completedBookings: number;
        revenue: number;
        platformFees: number;
    }>;
}

export default function SuperDashboardPage() {
    const [stats, setStats] = useState<Stats>({
        totalTenants: 0,
        activeTenants: 0,
        inactiveTenants: 0,
        totalUsers: 0,
        activeTechnicians: 0,
        totalBookings: 0,
        totalRevenue: 0,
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
        tenantComparison: []
    });
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => {
        const fetchStats = async () => {
            try {
                const response = await apiClient.get('/superadmin/stats');
                if (response.data.success) {
                    setStats(response.data.data);
                }
            } catch (error) {
                console.error('Failed to fetch superadmin stats', error);
            } finally {
                setLoading(false);
            }
        };
        fetchStats();
    }, []);

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center h-[60vh] space-y-4">
                <div className="w-12 h-12 border-4 border-red-600 border-t-transparent rounded-full animate-spin"></div>
                <p className="text-muted-foreground animate-pulse font-medium">Aggregating platform data...</p>
            </div>
        );
    }

    const cards = [
        { 
            name: 'Platform Revenue', 
            value: `₹${stats.totalRevenue.toLocaleString()}`, 
            icon: Coins, 
            color: 'text-red-500', 
            bg: 'bg-red-500/10 border-red-500/20',
            desc: 'Completed platform GMV'
        },
        { 
            name: 'Total Bookings', 
            value: stats.totalBookings, 
            icon: BookOpen, 
            color: 'text-blue-500', 
            bg: 'bg-blue-500/10 border-blue-500/20',
            desc: 'Requests raised globally'
        },
        { 
            name: 'Active Tenants', 
            value: `${stats.activeTenants} / ${stats.totalTenants}`, 
            icon: Building2, 
            color: 'text-emerald-500', 
            bg: 'bg-emerald-500/10 border-emerald-500/20',
            desc: `${stats.inactiveTenants} suspended client networks` 
        },
        { 
            name: 'Active Technicians', 
            value: stats.activeTechnicians, 
            icon: Wrench, 
            color: 'text-amber-500', 
            bg: 'bg-amber-500/10 border-amber-500/20',
            desc: 'Verified online dispatchers' 
        },
    ];

    // Platform status values calculation for indicators
    const completedRatio = stats.totalBookings > 0 
        ? Math.round((stats.statusBreakdown.COMPLETED / stats.totalBookings) * 100)
        : 0;
    const cancelledRatio = stats.totalBookings > 0 
        ? Math.round((stats.statusBreakdown.CANCELLED / stats.totalBookings) * 100)
        : 0;
    const inProgressRatio = stats.totalBookings > 0 
        ? Math.round(((stats.statusBreakdown.IN_PROGRESS + stats.statusBreakdown.CONFIRMED + stats.statusBreakdown.TECHNICIAN_REACHED) / stats.totalBookings) * 100)
        : 0;
    const otherRatio = Math.max(0, 100 - completedRatio - cancelledRatio - inProgressRatio);

    const filteredTenants = stats.tenantComparison.filter(tenant => 
        tenant.name.toLowerCase().includes(searchTerm.toLowerCase()) || 
        tenant.slug.toLowerCase().includes(searchTerm.toLowerCase()) ||
        tenant.serviceLocation.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="space-y-8 animate-fade-in pb-12">
            {/* Header section */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-4xl font-black tracking-tight">Platform Command Center</h1>
                    <p className="text-muted-foreground mt-1">Global ecosystem vitals, fee billing, and tenant intelligence.</p>
                </div>
                <div className="flex items-center gap-3">
                    <div className="relative group">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground group-hover:text-primary transition-colors" />
                        <input 
                            type="text" 
                            placeholder="Search tenants or locations..." 
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="pl-10 pr-4 py-2 rounded-xl bg-card border border-border text-sm focus:ring-2 focus:ring-red-600 outline-none w-64 transition-all"
                        />
                    </div>
                    <Link to="/tenants" className="btn-primary !bg-red-600 !text-white shadow-lg shadow-red-600/20">
                        <PlusCircle className="w-4 h-4 mr-2" />
                        New Tenant
                    </Link>
                </div>
            </div>

            {/* Core Stats Metric Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {cards.map((card, i) => (
                    <div 
                        key={card.name} 
                        className="glass-card p-6 border border-border border-b-4 hover:border-b-red-600 animate-slide-up transition-all duration-300"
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

            {/* Platform Volume Growth & Status charts */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* 6-Month Platform growth CSS bar chart */}
                <div className="lg:col-span-2 glass-card p-8">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h3 className="text-xl font-bold">Platform-wide Growth Trend</h3>
                            <p className="text-sm text-muted-foreground">Booking volume and billing trends across the last 6 months</p>
                        </div>
                        <span className="text-xs font-bold px-3 py-1.5 bg-red-500/10 text-red-600 border border-red-500/20 rounded-xl">
                            Auto-aggregating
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
                                            <p className="font-extrabold text-red-500">{item.month}</p>
                                            <p className="font-bold text-slate-100">{item.bookings} Bookings</p>
                                            <p className="text-slate-300 mt-0.5">GMV: ₹{item.revenue.toLocaleString()}</p>
                                        </div>
                                        {/* Bar wrapper with defined dimension context */}
                                        <div className="w-full flex-1 flex flex-col justify-end mb-2 h-0">
                                            <div 
                                                className="w-full rounded-t-xl bg-gradient-to-t from-red-600/10 to-red-600/80 group-hover:to-red-600 transition-all duration-300 shadow-md cursor-pointer" 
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
                            <p className="text-muted-foreground text-sm font-medium uppercase tracking-widest">No growth records captured</p>
                        </div>
                    )}
                </div>

                {/* Status distribution breakups */}
                <div className="glass-card p-8 flex flex-col justify-between">
                    <div>
                        <h3 className="text-xl font-bold mb-1">Ecosystem Status Ratio</h3>
                        <p className="text-sm text-muted-foreground mb-6">Service lifecycle resolution metrics</p>
                        
                        <div className="space-y-4">
                            {/* Segment bar */}
                            <div className="h-5 w-full bg-muted rounded-full flex overflow-hidden border border-border/60">
                                <div style={{ width: `${completedRatio}%` }} className="bg-emerald-500 transition-all" title={`Completed: ${completedRatio}%`}></div>
                                <div style={{ width: `${inProgressRatio}%` }} className="bg-blue-500 transition-all" title={`In Progress: ${inProgressRatio}%`}></div>
                                <div style={{ width: `${cancelledRatio}%` }} className="bg-rose-500 transition-all" title={`Cancelled: ${cancelledRatio}%`}></div>
                                <div style={{ width: `${otherRatio}%` }} className="bg-amber-400 transition-all" title={`Other: ${otherRatio}%`}></div>
                            </div>

                            <div className="grid grid-cols-2 gap-4 pt-4">
                                <div className="p-3 bg-muted/30 border border-border/60 rounded-xl">
                                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-bold">
                                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block"></span>
                                        RESOLVED
                                    </div>
                                    <p className="text-lg font-black mt-0.5 text-foreground">{completedRatio}%</p>
                                </div>
                                <div className="p-3 bg-muted/30 border border-border/60 rounded-xl">
                                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-bold">
                                        <span className="w-2.5 h-2.5 rounded-full bg-blue-500 inline-block"></span>
                                        ON SITE
                                    </div>
                                    <p className="text-lg font-black mt-0.5 text-foreground">{inProgressRatio}%</p>
                                </div>
                                <div className="p-3 bg-muted/30 border border-border/60 rounded-xl">
                                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-bold">
                                        <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block"></span>
                                        CANCELLED
                                    </div>
                                    <p className="text-lg font-black mt-0.5 text-foreground">{cancelledRatio}%</p>
                                </div>
                                <div className="p-3 bg-muted/30 border border-border/60 rounded-xl">
                                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground font-bold">
                                        <span className="w-2.5 h-2.5 rounded-full bg-amber-400 inline-block"></span>
                                        PENDING
                                    </div>
                                    <p className="text-lg font-black mt-0.5 text-foreground">{otherRatio}%</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="mt-6 pt-4 border-t border-border flex items-center justify-between text-xs text-muted-foreground font-medium">
                        <span>Resolved bookings volume:</span>
                        <span className="font-extrabold text-emerald-500 bg-emerald-500/10 px-2.5 py-1 border border-emerald-500/20 rounded-lg">
                            {stats.statusBreakdown.COMPLETED} Services
                        </span>
                    </div>
                </div>
            </div>

            {/* Tenant performance registry ranking table */}
            <div className="glass-card p-8">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
                    <div>
                        <h3 className="text-xl font-bold">Tenant Performance Registry</h3>
                        <p className="text-sm text-muted-foreground">Comprehensive leaderboard ranking clients by booking volume and platform fee collection</p>
                    </div>
                    <div className="text-xs font-black text-slate-400 tracking-wider">
                        SHOWING {filteredTenants.length} OF {stats.tenantComparison.length} INSTANCES
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="border-b border-border text-muted-foreground text-xs uppercase tracking-wider font-extrabold bg-muted/30">
                                <th className="py-4 px-4">Rank</th>
                                <th className="py-4 px-4">Tenant Network</th>
                                <th className="py-4 px-4">Service Area</th>
                                <th className="py-4 px-4 text-center">Status</th>
                                <th className="py-4 px-4 text-right">Bookings</th>
                                <th className="py-4 px-4 text-right">Completed Revenue</th>
                                <th className="py-4 px-4 text-right text-red-500 bg-red-500/5">Platform Fee</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border text-sm">
                            {filteredTenants.map((tenant, idx) => {
                                const rankIcon = idx === 0 
                                    ? <Trophy className="w-5 h-5 text-amber-500" />
                                    : idx === 1
                                    ? <Trophy className="w-5 h-5 text-slate-400" />
                                    : idx === 2
                                    ? <Trophy className="w-5 h-5 text-amber-700" />
                                    : <span className="text-muted-foreground font-black pl-1">{idx + 1}</span>;

                                return (
                                    <tr key={tenant.id} className="hover:bg-muted/40 transition-colors group">
                                        <td className="py-4 px-4 font-bold">{rankIcon}</td>
                                        <td className="py-4 px-4">
                                            <div className="flex flex-col">
                                                <span className="font-extrabold text-foreground group-hover:text-red-600 transition-colors">{tenant.name}</span>
                                                <span className="text-xs text-muted-foreground">slug: /{tenant.slug}</span>
                                            </div>
                                        </td>
                                        <td className="py-4 px-4">
                                            <div className="flex items-center gap-1 text-muted-foreground font-bold text-xs uppercase tracking-wide">
                                                <MapPin className="w-3.5 h-3.5 text-muted-foreground/60" />
                                                {tenant.serviceLocation}
                                            </div>
                                        </td>
                                        <td className="py-4 px-4 text-center">
                                            <span className={`inline-flex px-2.5 py-1 rounded-full text-[10px] font-black uppercase ${
                                                tenant.isActive 
                                                    ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/20' 
                                                    : 'bg-rose-500/10 text-rose-500 border border-rose-500/20'
                                            }`}>
                                                {tenant.isActive ? 'Active' : 'Suspended'}
                                            </span>
                                        </td>
                                        <td className="py-4 px-4 text-right font-black tabular-nums">{tenant.totalBookings}</td>
                                        <td className="py-4 px-4 text-right font-extrabold text-foreground tabular-nums">₹{tenant.revenue.toLocaleString()}</td>
                                        <td className="py-4 px-4 text-right font-black text-red-500 bg-red-500/5 tabular-nums">₹{tenant.platformFees.toLocaleString()}</td>
                                    </tr>
                                );
                            })}
                            {filteredTenants.length === 0 && (
                                <tr>
                                    <td colSpan={7} className="py-12 text-center text-muted-foreground font-bold">
                                        No tenants match search filters.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
