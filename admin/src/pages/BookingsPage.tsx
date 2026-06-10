import { useState, useEffect } from 'react';
import api from '../api/client';
import { Calendar, User, Clock, X, RefreshCw, ChevronRight, IndianRupee } from 'lucide-react';
import { useAlert } from '../hooks/useAlert';

export default function BookingsPage() {
    const { showAlert } = useAlert();
    const [bookings, setBookings] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [assigningBooking, setAssigningBooking] = useState<any | null>(null);
    const [selectedBookingDetails, setSelectedBookingDetails] = useState<any | null>(null);

    useEffect(() => {
        fetchBookings();
        const interval = setInterval(fetchBookings, 30000);
        return () => clearInterval(interval);
    }, []);

    const fetchBookings = async () => {
        try {
            const response = await api.get('/admin/bookings');
            if (response.data.success) {
                setBookings(response.data.data);
                setError(null);
            }
        } catch (err: any) {
            console.error('Failed to fetch bookings:', err);
            setError('Failed to load bookings. Please try again.');
        } finally {
            setLoading(false);
        }
    };

    const handleAssign = async (technicianId: string) => {
        if (!assigningBooking) return;
        try {
            const response = await api.patch(`/admin/bookings/${assigningBooking.id}/assign`, {
                technicianId
            });
            if (response.data.success) {
                setAssigningBooking(null);
                fetchBookings();
            }
        } catch (err: any) {
            showAlert({
                type: 'error',
                title: 'Assignment Failed',
                message: err.response?.data?.error || 'Failed to assign technician'
            });
        }
    };

    const getStatusColor = (status: string) => {
        const colors: any = {
            PENDING: 'bg-amber-500/10 text-amber-500 border-amber-500/20',
            ASSIGNED: 'bg-blue-500/10 text-blue-500 border-blue-500/20',
            CONFIRMED: 'bg-indigo-500/10 text-indigo-500 border-indigo-500/20',
            TECHNICIAN_REACHED: 'bg-purple-500/10 text-purple-500 border-purple-500/20',
            IN_PROGRESS: 'bg-orange-500/10 text-orange-500 border-orange-500/20',
            COMPLETED: 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20',
            CANCELLED: 'bg-red-500/10 text-red-500 border-red-500/20',
        };
        return colors[status] || 'bg-muted text-muted-foreground border-border';
    };

    return (
        <div className="space-y-8 animate-fade-in">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-4xl font-black tracking-tight">Bookings</h1>
                    <p className="text-muted-foreground mt-1">Monitor and manage all active service requests.</p>
                </div>
                <button 
                    onClick={fetchBookings}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-card border border-border text-sm font-bold hover:bg-muted transition-all shadow-sm"
                >
                    <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                    Refresh
                </button>
            </div>

            {error && (
                <div className="bg-red-500/10 text-red-500 p-4 rounded-xl border border-red-500/20 text-sm font-medium">
                    {error}
                </div>
            )}

            <div className="glass-card overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-border">
                        <thead className="bg-muted/50">
                            <tr>
                                <th className="px-6 py-5 text-left text-xs font-bold text-muted-foreground uppercase tracking-widest">Service</th>
                                <th className="px-6 py-5 text-left text-xs font-bold text-muted-foreground uppercase tracking-widest">Client</th>
                                <th className="px-6 py-5 text-left text-xs font-bold text-muted-foreground uppercase tracking-widest">Schedule</th>
                                <th className="px-6 py-5 text-left text-xs font-bold text-muted-foreground uppercase tracking-widest">Assigned Personnel</th>
                                <th className="px-6 py-5 text-left text-xs font-bold text-muted-foreground uppercase tracking-widest">Lifecycle</th>
                                <th className="px-6 py-5 text-right text-xs font-bold text-muted-foreground uppercase tracking-widest">Value</th>
                                <th className="px-6 py-5 text-center text-xs font-bold text-muted-foreground uppercase tracking-widest">Details</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border/50">
                            {loading && bookings.length === 0 ? (
                                Array(5).fill(0).map((_, i) => (
                                    <tr key={i} className="animate-pulse">
                                        <td colSpan={6} className="px-6 py-8">
                                            <div className="h-10 bg-muted rounded-lg w-full"></div>
                                        </td>
                                    </tr>
                                ))
                            ) : bookings.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-6 py-20 text-center text-muted-foreground font-medium italic">
                                        No active bookings in the system.
                                    </td>
                                </tr>
                            ) : (
                                bookings.map((booking) => (
                                    <tr key={booking.id} className="hover:bg-muted/30 transition-colors group">
                                        <td className="px-6 py-5 whitespace-nowrap">
                                            <div className="text-sm font-black tracking-tight text-primary">{booking.service?.name}</div>
                                        </td>
                                        <td className="px-6 py-5 whitespace-nowrap">
                                            <div className="text-sm font-bold tracking-tight">
                                                {booking.customer?.firstName} {booking.customer?.lastName}
                                            </div>
                                            <div className="text-[10px] text-muted-foreground font-bold">{booking.customer?.phone}</div>
                                        </td>
                                        <td className="px-6 py-5 whitespace-nowrap text-sm">
                                            <div className="flex items-center gap-2 font-semibold">
                                                <Calendar className="w-3.5 h-3.5 text-muted-foreground" /> 
                                                {new Date(booking.scheduledDate).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}
                                            </div>
                                            <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1">
                                                <Clock className="w-3.5 h-3.5" /> {booking.scheduledTime}
                                            </div>
                                        </td>
                                        <td className="px-6 py-5 whitespace-nowrap">
                                            {booking.technician ? (
                                                <div className="flex items-center gap-3">
                                                    {booking.technician.profilePhotoUrl ? (
                                                        <img 
                                                            src={booking.technician.profilePhotoUrl} 
                                                            alt={booking.technician.firstName}
                                                            className="w-8 h-8 rounded-lg object-cover ring-1 ring-border shadow-sm"
                                                            onError={(e) => { e.currentTarget.style.display = 'none'; e.currentTarget.nextElementSibling?.classList.remove('hidden') }}
                                                        />
                                                    ) : null}
                                                    <div className={`w-8 h-8 rounded-lg bg-muted flex items-center justify-center font-bold text-[10px] ${booking.technician.profilePhotoUrl ? 'hidden' : ''}`}>
                                                        {booking.technician.firstName[0]}
                                                    </div>
                                                    <span className="text-sm font-bold tracking-tight">
                                                        {booking.technician.firstName} {booking.technician.lastName}
                                                    </span>
                                                </div>
                                            ) : (
                                                <button 
                                                    onClick={() => setAssigningBooking(booking)}
                                                    className="text-xs text-primary hover:bg-primary/10 px-3 py-1.5 rounded-lg font-black uppercase tracking-tighter border border-primary/20 flex items-center gap-2 transition-all"
                                                >
                                                    <User className="w-3 h-3" /> Assign
                                                </button>
                                            )}
                                        </td>
                                        <td className="px-6 py-5 whitespace-nowrap">
                                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-black tracking-widest border ${getStatusColor(booking.status)}`}>
                                                {booking.status}
                                            </span>
                                        </td>
                                        <td className="px-6 py-5 whitespace-nowrap text-right font-black text-sm">
                                            <div className="flex items-center justify-end gap-1">
                                                <IndianRupee className="w-3 h-3" />
                                                {booking.totalAmount.toLocaleString()}
                                            </div>
                                        </td>
                                        <td className="px-6 py-5 whitespace-nowrap text-center">
                                            <button
                                                onClick={() => setSelectedBookingDetails(booking)}
                                                className="text-xs text-primary hover:bg-primary/10 px-3 py-1.5 rounded-lg font-black uppercase tracking-tighter border border-primary/20 flex items-center justify-center gap-1.5 transition-all mx-auto"
                                            >
                                                View Info
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Assignment Modal */}
            {assigningBooking && (
                <TechnicianSelectionModal 
                    booking={assigningBooking} 
                    onClose={() => setAssigningBooking(null)}
                    onSelect={handleAssign}
                />
            )}

            {/* Details Modal */}
            {selectedBookingDetails && (
                <BookingDetailsModal 
                    booking={selectedBookingDetails} 
                    onClose={() => setSelectedBookingDetails(null)}
                />
            )}
        </div>
    );
}

function BookingDetailsModal({ booking, onClose }: { booking: any; onClose: () => void }) {
    const payment = booking.payments && booking.payments.length > 0 
        ? booking.payments.find((p: any) => p.status === 'SUCCESS') || booking.payments[0]
        : null;

    return (
        <div className="fixed inset-0 bg-background/40 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-fade-in">
            <div className="bg-card border border-border rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden animate-slide-up">
                <div className="p-8 border-b border-border flex justify-between items-center bg-muted/30">
                    <div>
                        <h3 className="text-2xl font-black tracking-tight">Booking Info</h3>
                        <p className="text-sm text-muted-foreground mt-1">
                            Tracking details for <span className="text-primary font-bold">#{booking.bookingNumber || booking.id.substring(0, 8)}</span>
                        </p>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-muted rounded-xl transition-colors">
                        <X className="w-6 h-6" />
                    </button>
                </div>
                
                <div className="p-8 space-y-6 max-h-[500px] overflow-y-auto">
                    {/* Basic Info */}
                    <div className="grid grid-cols-2 gap-4 bg-muted/20 p-5 rounded-2xl border border-border/50">
                        <div>
                            <span className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block mb-1">Service Type</span>
                            <span className="text-base font-extrabold text-foreground">{booking.service?.name || 'Home Service'}</span>
                        </div>
                        <div>
                            <span className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block mb-1">Status</span>
                            <span className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-black tracking-widest uppercase border bg-card ${
                                booking.status === 'COMPLETED' ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' :
                                booking.status === 'CANCELLED' ? 'bg-red-500/10 text-red-500 border-red-500/20' :
                                'bg-amber-500/10 text-amber-500 border-amber-500/20'
                            }`}>
                                {booking.status}
                            </span>
                        </div>
                    </div>

                    {/* Technician details */}
                    <div>
                        <h4 className="text-xs font-black uppercase tracking-wider text-muted-foreground mb-3">Service Execution</h4>
                        <div className="space-y-4">
                            <div className="p-4 rounded-2xl bg-card border border-border flex items-start gap-4">
                                <div className="p-2.5 rounded-xl bg-primary/5 text-primary">
                                    <Clock className="w-5 h-5" />
                                </div>
                                <div className="flex-1">
                                    <span className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block mb-0.5">Execution Duration</span>
                                    <span className="text-sm font-extrabold text-foreground">
                                        {booking.actualDuration 
                                            ? `${booking.actualDuration} minutes`
                                            : <span className="text-muted-foreground/60 italic font-medium">Not updated by technician yet</span>
                                        }
                                    </span>
                                    {booking.baseDuration && (
                                        <p className="text-[10px] text-muted-foreground font-semibold mt-1">
                                            Base Estimated Duration: {booking.baseDuration} minutes
                                        </p>
                                    )}
                                </div>
                            </div>

                            <div className="p-4 rounded-2xl bg-card border border-border flex items-start gap-4">
                                <div className="p-2.5 rounded-xl bg-primary/5 text-primary">
                                    <User className="w-5 h-5" />
                                </div>
                                <div className="flex-1">
                                    <span className="text-[10px] font-black uppercase text-muted-foreground tracking-widest block mb-0.5">Technician Summary & Notes</span>
                                    <p className="text-sm font-semibold text-foreground leading-relaxed">
                                        {booking.technicianNotes 
                                            ? booking.technicianNotes 
                                            : <span className="text-muted-foreground/60 italic font-medium">No work summary submitted yet</span>
                                        }
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Payment Details */}
                    <div>
                        <h4 className="text-xs font-black uppercase tracking-wider text-muted-foreground mb-3">Payment Info</h4>
                        <div className="p-5 rounded-2xl bg-card border border-border space-y-4">
                            <div className="flex justify-between items-center py-1 border-b border-border/40">
                                <span className="text-xs font-black text-muted-foreground uppercase tracking-wider">Method Selected</span>
                                <span className="text-sm font-extrabold text-foreground">
                                    {payment 
                                        ? (payment.paymentMethod === 'DEPOSIT' ? 'Deposit Payment' : 'Full Payment') 
                                        : 'Full Payment'
                                    }
                                </span>
                            </div>
                            <div className="flex justify-between items-center py-1 border-b border-border/40">
                                <span className="text-xs font-black text-muted-foreground uppercase tracking-wider">Payment Mode</span>
                                <span className="text-sm font-extrabold text-primary bg-primary/5 px-2.5 py-1 rounded-xl border border-primary/15">
                                    {payment ? payment.paymentMode : 'ONLINE'}
                                </span>
                            </div>
                            <div className="flex justify-between items-center py-1 border-b border-border/40">
                                <span className="text-xs font-black text-muted-foreground uppercase tracking-wider">Payment Status</span>
                                <span className={`inline-block px-2.5 py-1 rounded-full text-[9px] font-black uppercase border ${
                                    payment && payment.status === 'SUCCESS' 
                                        ? 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20' 
                                        : 'bg-amber-500/10 text-amber-500 border-amber-500/20'
                                }`}>
                                    {payment ? payment.status : 'PENDING'}
                                </span>
                            </div>
                            <div className="flex justify-between items-center pt-2">
                                <span className="text-xs font-black text-muted-foreground uppercase tracking-wider">Total Value Paid</span>
                                <span className="text-lg font-black text-foreground">
                                    ₹{booking.totalAmount.toLocaleString()}
                                </span>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="p-6 bg-muted/30 border-t border-border flex justify-end">
                    <button onClick={onClose} className="px-6 py-2 bg-primary hover:bg-primary/90 text-white font-extrabold rounded-2xl text-sm transition-all shadow-md active:scale-98">
                        Close Details
                    </button>
                </div>
            </div>
        </div>
    );
}

function TechnicianSelectionModal({ booking, onClose, onSelect }: { booking: any, onClose: () => void, onSelect: (id: string) => void }) {
    const [technicians, setTechnicians] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchTechs = async () => {
            try {
                const response = await api.get(`/admin/bookings/${booking.id}/available-technicians`);
                if (response.data.success) {
                    setTechnicians(response.data.data);
                }
            } catch (err) {
                console.error(err);
            } finally {
                setLoading(false);
            }
        };
        fetchTechs();
    }, [booking.id]);

    return (
        <div className="fixed inset-0 bg-background/40 backdrop-blur-md flex items-center justify-center p-4 z-50 animate-fade-in">
            <div className="bg-card border border-border rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-slide-up">
                <div className="p-8 border-b border-border flex justify-between items-center bg-muted/30">
                    <div>
                        <h3 className="text-2xl font-black tracking-tight">Assign Personnel</h3>
                        <p className="text-sm text-muted-foreground mt-1">Selecting for <span className="text-primary font-bold">{booking.service?.name}</span></p>
                    </div>
                    <button onClick={onClose} className="p-2 hover:bg-muted rounded-xl transition-colors">
                        <X className="w-6 h-6" />
                    </button>
                </div>
                
                <div className="p-6 max-h-[400px] overflow-y-auto space-y-4">
                    {loading ? (
                        <div className="text-center py-12">
                            <RefreshCw className="w-8 h-8 animate-spin mx-auto text-primary mb-4 opacity-50" />
                            <p className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Identifying candidates...</p>
                        </div>
                    ) : technicians.length === 0 ? (
                        <div className="text-center py-12">
                            <p className="text-muted-foreground font-medium italic">No active personnel found for this role.</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-3">
                            {technicians.map((tech) => (
                                <button
                                    key={tech.id}
                                    onClick={() => onSelect(tech.id)}
                                    className="group p-4 rounded-2xl bg-muted/20 border border-border hover:bg-primary hover:border-primary transition-all flex items-center gap-4 text-left"
                                >
                                    {tech.profilePhotoUrl ? (
                                        <img 
                                            src={tech.profilePhotoUrl}
                                            alt={tech.firstName}
                                            className="w-12 h-12 rounded-xl object-cover ring-1 ring-border shadow-sm group-hover:ring-white/30 transition-all"
                                            onError={(e) => { e.currentTarget.style.display = 'none'; e.currentTarget.nextElementSibling?.classList.remove('hidden') }}
                                        />
                                    ) : null}
                                    <div className={`w-12 h-12 bg-card rounded-xl flex items-center justify-center font-black text-primary group-hover:bg-white group-hover:text-primary transition-colors shadow-sm ${tech.profilePhotoUrl ? 'hidden' : ''}`}>
                                        {tech.firstName[0]}
                                    </div>
                                    <div className="flex-1">
                                        <p className="font-bold tracking-tight group-hover:text-white transition-colors">{tech.firstName} {tech.lastName}</p>
                                        <p className="text-xs text-muted-foreground group-hover:text-white/70 transition-colors">{tech.phone}</p>
                                    </div>
                                    <ChevronRight className="w-5 h-5 text-muted-foreground group-hover:text-white opacity-0 group-hover:opacity-100 transition-all -translate-x-2 group-hover:translate-x-0" />
                                </button>
                            ))}
                        </div>
                    )}
                </div>
                <div className="p-6 bg-muted/30 border-t border-border flex justify-end">
                    <button onClick={onClose} className="px-6 py-2 text-sm font-bold text-muted-foreground hover:text-foreground transition-colors">
                        Cancel
                    </button>
                </div>
            </div>
        </div>
    );
}
