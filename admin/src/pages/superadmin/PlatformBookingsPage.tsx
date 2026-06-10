import { useState, useEffect } from 'react';
import apiClient from '../../api/client';
import { 
    Search, 
    Calendar, 
    Clock, 
    Building2, 
    Hash
} from 'lucide-react';

export default function PlatformBookingsPage() {
    const [bookings, setBookings] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL');

    const fetchAllBookings = async () => {
        try {
            setLoading(true);
            const bookingsRes = await apiClient.get('/superadmin/bookings');
            if (bookingsRes.data.success) {
                setBookings(bookingsRes.data.data);
            }
        } catch (error) {
            console.error('Failed to fetch platform bookings', error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAllBookings();
        const interval = setInterval(fetchAllBookings, 10000);
        return () => clearInterval(interval);
    }, []);

    const filteredBookings = bookings.filter((b) => {
        const matchesSearch = 
            !search ||
            b.bookingNumber?.toLowerCase().includes(search.toLowerCase()) ||
            `${b.customer?.firstName} ${b.customer?.lastName}`.toLowerCase().includes(search.toLowerCase()) ||
            b.tenant?.name?.toLowerCase().includes(search.toLowerCase());
            
        let matchesStatus = false;
        if (statusFilter === 'ALL') {
            matchesStatus = true;
        } else if (statusFilter === 'IN_PROGRESS') {
            matchesStatus = ['IN_PROGRESS', 'ASSIGNED', 'CONFIRMED', 'TECHNICIAN_REACHED', 'PENDING'].includes(b.status);
        } else {
            matchesStatus = b.status === statusFilter;
        }
            
        return matchesSearch && matchesStatus;
    });

    const getStatusStyle = (status: string) => {
        switch (status) {
            case 'COMPLETED': return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
            case 'CANCELLED': return 'bg-red-500/10 text-red-500 border-red-500/20';
            case 'IN_PROGRESS': return 'bg-amber-500/10 text-amber-500 border-amber-500/20';
            default: return 'bg-blue-500/10 text-blue-500 border-blue-500/20';
        }
    };

    return (
        <div className="space-y-8 animate-fade-in">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
                <div>
                    <h1 className="text-4xl font-black tracking-tight text-red-600">Platform Sessions</h1>
                    <p className="text-muted-foreground mt-1 font-medium">Global view of all service bookings across the platform.</p>
                </div>
            </div>

            <div className="flex flex-col md:flex-row gap-4">
                <div className="relative flex-1">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
                    <input 
                        type="text" 
                        placeholder="Search by booking number, customer or tenant..." 
                        className="w-full pl-12 pr-4 py-3 rounded-2xl bg-card border border-border focus:ring-2 focus:ring-red-600/20 focus:border-red-600 outline-none transition-all font-bold"
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                    />
                </div>
                <div className="flex gap-2">
                    <select 
                        className="px-4 py-3 rounded-2xl bg-card border border-border font-bold outline-none focus:ring-2 focus:ring-red-600/20"
                        value={statusFilter}
                        onChange={e => setStatusFilter(e.target.value)}
                    >
                        <option value="ALL">All Statuses</option>
                        <option value="COMPLETED">Completed</option>
                        <option value="CANCELLED">Cancelled</option>
                        <option value="IN_PROGRESS">In Progress</option>
                    </select>
                </div>
            </div>

            <div className="glass-card overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-border">
                        <thead className="bg-red-500/5">
                            <tr>
                                <th className="px-6 py-5 text-left text-xs font-black text-muted-foreground uppercase tracking-widest">Session / Tenant</th>
                                <th className="px-6 py-5 text-left text-xs font-black text-muted-foreground uppercase tracking-widest">Client</th>
                                <th className="px-6 py-5 text-left text-xs font-black text-muted-foreground uppercase tracking-widest">Schedule</th>
                                <th className="px-6 py-5 text-left text-xs font-black text-muted-foreground uppercase tracking-widest">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                            {loading ? (
                                Array(5).fill(0).map((_, i) => (
                                    <tr key={i} className="animate-pulse">
                                        <td colSpan={4} className="px-6 py-8">
                                            <div className="h-10 bg-muted rounded-xl w-full"></div>
                                        </td>
                                    </tr>
                                ))
                            ) : filteredBookings.length === 0 ? (
                                <tr>
                                    <td colSpan={4} className="px-6 py-20 text-center text-muted-foreground font-medium italic">
                                        No matching sessions found on the platform.
                                    </td>
                                </tr>
                            ) : (
                                filteredBookings.map((booking) => (
                                    <tr key={booking.id} className="hover:bg-red-500/5 transition-colors group">
                                        <td className="px-6 py-5 whitespace-nowrap">
                                            <div className="flex items-center gap-2 mb-1">
                                                <Hash className="w-3 h-3 text-red-600" />
                                                <span className="font-black text-sm">{booking.bookingNumber}</span>
                                            </div>
                                            <div className="flex items-center gap-1.5 text-[10px] font-bold text-muted-foreground uppercase">
                                                <Building2 className="w-3 h-3" />
                                                {booking.tenant.name}
                                            </div>
                                        </td>
                                        <td className="px-6 py-5 whitespace-nowrap">
                                            <div className="text-sm font-black tracking-tight">{booking.customer.firstName} {booking.customer.lastName}</div>
                                            <div className="text-[10px] text-muted-foreground font-bold">{booking.customer.phone}</div>
                                        </td>
                                        <td className="px-6 py-5 whitespace-nowrap">
                                            <div className="flex items-center gap-2 text-xs font-bold">
                                                <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                                                {new Date(booking.scheduledDate).toLocaleDateString()}
                                            </div>
                                            <div className="flex items-center gap-2 text-[10px] text-muted-foreground font-bold mt-1 uppercase">
                                                <Clock className="w-3.5 h-3.5" /> {booking.scheduledTime}
                                            </div>
                                        </td>
                                        <td className="px-6 py-5 whitespace-nowrap">
                                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-black tracking-widest border flex items-center gap-1.5 w-fit ${getStatusStyle(booking.status)}`}>
                                                <div className="w-1.5 h-1.5 rounded-full bg-current animate-pulse"></div>
                                                {booking.status}
                                            </span>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
