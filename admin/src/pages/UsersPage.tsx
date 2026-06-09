import { useState, useEffect } from 'react';
import api from '../api/client';
import CustomerDetailsModal from '../components/CustomerDetailsModal';
import { User, Mail, Phone, Calendar, RefreshCcw, Search, Users, MapPin } from 'lucide-react';

export default function UsersPage() {
    const [customers, setCustomers] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
    const [search, setSearch] = useState('');

    useEffect(() => {
        fetchCustomers();
    }, []);

    const fetchCustomers = async () => {
        try {
            setLoading(true);
            const response = await api.get('/admin/customers');
            // Safely handle various response shapes
            const data = response?.data?.data;
            setCustomers(Array.isArray(data) ? data : []);
            setError(null);
        } catch (err: any) {
            console.error('Failed to fetch customers:', err);
            setError(err?.response?.data?.error || 'Failed to load customers. Please try refreshing.');
            setCustomers([]);
        } finally {
            setLoading(false);
        }
    };

    // Helper to safely get initials
    const getInitials = (customer: any): string => {
        const first = customer?.firstName?.[0] || '';
        const last = customer?.lastName?.[0] || '';
        return (first + last).toUpperCase() || '?';
    };

    // Filter customers based on search
    const filtered = customers.filter((c) => {
        if (!search) return true;
        const q = search.toLowerCase();
        return (
            `${c.firstName || ''} ${c.lastName || ''}`.toLowerCase().includes(q) ||
            (c.phone || '').includes(q) ||
            (c.email || '').toLowerCase().includes(q)
        );
    });

    return (
        <div className="space-y-8 animate-fade-in">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-4xl font-black tracking-tight">App Users</h1>
                    <p className="text-muted-foreground mt-1">View all registered platform customers and their activity.</p>
                </div>
                <div className="flex items-center gap-3">
                    <div className="px-4 py-2 bg-card border border-border rounded-xl text-sm font-bold shadow-sm">
                        <span className="text-muted-foreground mr-1">Total:</span>
                        {customers.length}
                    </div>
                    <button
                        onClick={fetchCustomers}
                        disabled={loading}
                        className="flex items-center gap-2 px-4 py-2 rounded-xl bg-card border border-border text-sm font-bold hover:bg-muted transition-all shadow-sm disabled:opacity-50"
                    >
                        <RefreshCcw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                        Refresh
                    </button>
                </div>
            </div>

            {/* Search */}
            <div className="relative max-w-md">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <input
                    type="text"
                    placeholder="Search by name, phone or email..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full pl-11 pr-4 py-3 bg-card border border-border rounded-xl text-sm focus:ring-2 focus:ring-primary outline-none transition-all"
                />
            </div>

            {/* Error Banner */}
            {error && (
                <div className="bg-red-500/10 text-red-500 p-4 rounded-xl border border-red-500/20 text-sm font-medium flex items-center gap-3">
                    <span className="text-lg">⚠️</span>
                    {error}
                </div>
            )}

            {/* Table */}
            <div className="glass-card overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-border">
                        <thead className="bg-muted/50">
                            <tr>
                                <th className="px-6 py-5 text-left text-xs font-bold text-muted-foreground uppercase tracking-widest">Customer</th>
                                <th className="px-6 py-5 text-left text-xs font-bold text-muted-foreground uppercase tracking-widest">Contact</th>
                                <th className="px-6 py-5 text-left text-xs font-bold text-muted-foreground uppercase tracking-widest">Location</th>
                                <th className="px-6 py-5 text-left text-xs font-bold text-muted-foreground uppercase tracking-widest">Bookings</th>
                                <th className="px-6 py-5 text-left text-xs font-bold text-muted-foreground uppercase tracking-widest">Joined</th>
                                <th className="px-6 py-5 text-right text-xs font-bold text-muted-foreground uppercase tracking-widest">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                            {loading ? (
                                Array(5).fill(0).map((_, i) => (
                                    <tr key={i} className="animate-pulse">
                                        <td colSpan={6} className="px-6 py-6">
                                            <div className="h-10 bg-muted rounded-xl w-full" />
                                        </td>
                                    </tr>
                                ))
                            ) : filtered.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-6 py-20 text-center">
                                        <Users className="w-12 h-12 mx-auto mb-3 text-muted-foreground/20" />
                                        <p className="text-muted-foreground font-medium">
                                            {search ? 'No customers match your search.' : 'No customers registered yet.'}
                                        </p>
                                    </td>
                                </tr>
                            ) : (
                                filtered.map((customer) => (
                                    <tr key={customer.id} className="hover:bg-muted/30 transition-colors group">
                                        {/* Avatar + Name */}
                                        <td className="px-6 py-5 whitespace-nowrap">
                                            <div className="flex items-center gap-3">
                                                <div className="h-11 w-11 flex-shrink-0 rounded-2xl bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center text-primary-foreground font-black text-sm shadow-md shadow-primary/10 transition-transform group-hover:scale-110">
                                                    {getInitials(customer)}
                                                </div>
                                                <div>
                                                    <div className="text-sm font-bold tracking-tight">
                                                        {customer.firstName || ''} {customer.lastName || ''}
                                                    </div>
                                                    <div className="text-[10px] text-muted-foreground font-mono tracking-tight">
                                                        #{customer.id?.substring(0, 8) || 'unknown'}
                                                    </div>
                                                </div>
                                            </div>
                                        </td>

                                        {/* Contact */}
                                        <td className="px-6 py-5 whitespace-nowrap">
                                            <div className="flex flex-col gap-1">
                                                <div className="flex items-center gap-2 text-sm">
                                                    <Mail className="w-3 h-3 text-muted-foreground" />
                                                    <span className="font-medium">{customer.email || '—'}</span>
                                                </div>
                                                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                                                    <Phone className="w-3 h-3" />
                                                    {customer.phone || '—'}
                                                </div>
                                            </div>
                                        </td>

                                        {/* Location */}
                                        <td className="px-6 py-5 whitespace-nowrap">
                                            {customer.city ? (
                                                <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                                    <MapPin className="w-3 h-3" />
                                                    {customer.city}
                                                </div>
                                            ) : (
                                                <span className="text-xs text-muted-foreground/40 italic">—</span>
                                            )}
                                        </td>

                                        {/* Bookings Count */}
                                        <td className="px-6 py-5 whitespace-nowrap">
                                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary/10 text-primary text-[10px] font-black uppercase">
                                                <User className="w-3 h-3" />
                                                {customer._count?.bookings ?? 0} Bookings
                                            </span>
                                        </td>

                                        {/* Joined Date */}
                                        <td className="px-6 py-5 whitespace-nowrap">
                                            <div className="flex items-center gap-2 text-sm font-medium">
                                                <Calendar className="w-4 h-4 text-muted-foreground opacity-50" />
                                                {customer.createdAt
                                                    ? new Date(customer.createdAt).toLocaleDateString(undefined, {
                                                          day: 'numeric',
                                                          month: 'short',
                                                          year: 'numeric',
                                                      })
                                                    : '—'}
                                            </div>
                                        </td>

                                        {/* Actions */}
                                        <td className="px-6 py-5 whitespace-nowrap text-right">
                                            <button
                                                onClick={() => setSelectedCustomerId(customer.id)}
                                                className="inline-flex items-center gap-2 text-primary font-bold text-sm px-4 py-2 rounded-xl hover:bg-primary/10 transition-all border border-transparent hover:border-primary/20"
                                            >
                                                View Details
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <CustomerDetailsModal
                isOpen={!!selectedCustomerId}
                onClose={() => setSelectedCustomerId(null)}
                customerId={selectedCustomerId}
            />
        </div>
    );
}
