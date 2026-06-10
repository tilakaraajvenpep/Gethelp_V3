'use client';
import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import api from '@/api/client';
import { useCustomerAuth } from '@/hooks/useCustomerAuth';
import { useTenantUrl } from '@/hooks/useTenantUrl';
import { Calendar, Clock, User, RefreshCw, ChevronRight, Wifi } from 'lucide-react';
import { useAlert } from '@/hooks/useAlert';
import { useBookingStore } from '../../../store/useBookingStore';

const API_BASE = process.env.NEXT_PUBLIC_API_URL?.replace('/api/v1', '') || 'http://localhost:3000';

const resolveImageUrl = (url: string) => {
    if (!url) return '';
    if (url.startsWith('http')) return url;
    return `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
};

const MILESTONE_ICONS: Record<string, string> = {
    'Booking Accepted': '✅',
    'Travelling': '🚗',
    'Reached Location': '📍',
    'Inspection Started': '🔍',
    'Inspection Completed': '📋',
    'Work Started': '🔧',
    '25% Completed': '⚡',
    '50% Completed': '🔄',
    '75% Completed': '🚀',
    'Completed': '🏆',
};

const ACTIVE_STATUSES = ['PENDING', 'ASSIGNED', 'CONFIRMED', 'TECHNICIAN_REACHED', 'IN_PROGRESS'];

export default function CustomerBookingsPage() {
    const router = useRouter();
    const { showAlert, showConfirm } = useAlert();
    const { isAuthenticated, customer } = useCustomerAuth();
    const url = useTenantUrl();
    const [bookings, setBookings] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [penaltyBalance, setPenaltyBalance] = useState(0);
    const [statusFilter, setStatusFilter] = useState('ALL');
    

    const getStatusWeight = (status: string) => {
        switch (status) {
            case 'ASSIGNED':
            case 'CONFIRMED':
            case 'TECHNICIAN_REACHED':
            case 'IN_PROGRESS':
            case 'PENDING':
                return 1;
            case 'COMPLETED':
                return 2;
            case 'CANCELLED':
                return 3;
            default:
                return 4;
        }
    };

    const filteredBookings = bookings.filter(b => {
        if (statusFilter === 'ALL') return true;
        if (statusFilter === 'ACTIVE') {
            return ['PENDING', 'ASSIGNED', 'CONFIRMED', 'TECHNICIAN_REACHED', 'IN_PROGRESS'].includes(b.status);
        }
        return b.status === statusFilter;
    });

    const displayBookings = [...filteredBookings].sort((a, b) => {
        const weightA = getStatusWeight(a.status);
        const weightB = getStatusWeight(b.status);
        if (weightA !== weightB) {
            return weightA - weightB;
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    useEffect(() => {
        if (!isAuthenticated) {
            router.push('/customer/login');
            return;
        }

        fetchBookings();
        // Poll for updates every 30 seconds
        const interval = setInterval(() => fetchBookings(true), 30000);
        return () => clearInterval(interval);
    }, [isAuthenticated, router]);

    const fetchBookings = async (isBackground = false) => {
        try {
            if (!isBackground) setLoading(true);
            else setRefreshing(true);
            
            const response = await api.get('/customer/bookings');
            if (response.data.success) {
                setBookings(response.data.data);
                setPenaltyBalance(response.data.meta?.cancellationPenalty || 0);
            }
        } catch (error) {
            console.error('Failed to fetch bookings', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };



    const handleCancel = async (bookingId: string, scheduledDate: string, scheduledTime: string) => {
        // Calculate hours diff for the warning
        const now = new Date();
        const sched = new Date(scheduledDate);
        const [h, m] = scheduledTime.split(':').map(Number);
        sched.setHours(h, m, 0, 0);
        
        const hoursDiff = (sched.getTime() - now.getTime()) / (1000 * 60 * 60);
        const willHavePenalty = hoursDiff < 12;

        const message = willHavePenalty 
            ? "Wait! Cancelling within 12 hours will add a cancellation service charge to your NEXT booking.\n\nTry to RESCHEDULE instead to avoid this charge!\n\nClick OK to Cancel Anyway, or Cancel to keep your booking."
            : "Are you sure you want to cancel this booking? Try to reschedule instead!";

        showConfirm({
            title: 'Cancel Booking',
            message: message,
            type: 'warning',
            confirmLabel: 'Cancel Anyway',
            cancelLabel: 'Keep Booking',
            onConfirm: async () => {
                try {
                    setRefreshing(true);
                    const response = await api.delete(`/customer/bookings/${bookingId}`);
                    if (response.data.success) {
                        showAlert({
                            title: 'Booking Cancelled',
                            message: response.data.penaltyApplied 
                                ? "Booking cancelled. A cancellation service charge will be applied to your next booking." 
                                : "Booking cancelled successfully.",
                            type: 'success'
                        });
                        fetchBookings();
                    }
                } catch (error: any) {
                    showAlert({
                        title: 'Error',
                        message: error.response?.data?.error || "Failed to cancel booking",
                        type: 'error'
                    });
                } finally {
                    setRefreshing(false);
                }
            }
        });
    };

    const getStatusStyles = (status: string) => {
        const styles: any = {
            PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
            ASSIGNED: 'bg-blue-50 text-blue-700 border-blue-200',
            CONFIRMED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
            TECHNICIAN_REACHED: 'bg-purple-50 text-purple-700 border-purple-200',
            IN_PROGRESS: 'bg-orange-50 text-orange-700 border-orange-200',
            COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
            CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
        };
        return styles[status] || 'bg-white/5 text-gray-400 border-white/10';
    };

    if (loading) return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center space-y-4">
            <div className="w-12 h-12 border-4 border-[#6C63FF] border-t-transparent rounded-full animate-spin"></div>
            <p className="text-gray-400 font-medium">Loading your bookings...</p>
        </div>
    );

    return (
        <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-purple-50 pb-20">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-10">
                    <div>
                        <h1 className="text-4xl font-extrabold text-gray-900 mb-2">My Bookings</h1>
                        <p className="text-gray-600 font-medium">Track and manage your service requests</p>
                    </div>
                    <div className="flex items-center gap-3">
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="px-4 py-3 bg-white border border-gray-200 rounded-2xl text-gray-900 font-bold text-sm outline-none focus:ring-2 focus:ring-indigo-600 shadow-sm"
                        >
                            <option value="ALL">All Bookings</option>
                            <option value="ACTIVE">Active / Assigned</option>
                            <option value="COMPLETED">Completed</option>
                            <option value="CANCELLED">Cancelled</option>
                        </select>
                        <button 
                            onClick={() => fetchBookings()}
                            disabled={refreshing}
                            className="p-3 bg-white border border-gray-200 rounded-2xl text-gray-900 hover:bg-gray-50 transition-all flex items-center gap-2 group shadow-sm flex-shrink-0"
                        >
                            <RefreshCw className={`w-5 h-5 text-indigo-600 group-hover:rotate-180 transition-all duration-700 ${refreshing ? 'animate-spin' : ''}`} />
                            <span className="hidden sm:inline font-bold">Refresh</span>
                        </button>
                    </div>
                </div>


                {bookings.length === 0 ? (
                    <div className="glass-card p-20 text-center border-dashed border-2 border-gray-200 bg-white/60">
                        <div className="w-20 h-20 bg-indigo-50 rounded-full flex items-center justify-center mx-auto mb-6">
                            <Calendar className="w-10 h-10 text-indigo-600" />
                        </div>
                        <h3 className="text-2xl font-bold text-gray-900 mb-2">No bookings yet</h3>
                        <p className="text-gray-600 mb-8 max-w-sm mx-auto font-medium">You haven't booked any services. Start by exploring our top-rated services.</p>
                        <Link href={url('services')} className="btn-primary px-8 py-3 rounded-2xl inline-block font-bold">
                            Browse Services
                        </Link>
                    </div>
                ) : (
                    <div className="space-y-6">
                        {displayBookings.length === 0 ? (
                            <div className="glass-card p-12 text-center border-dashed border-2 border-gray-200 bg-white/60">
                                <p className="text-gray-600 font-medium">No bookings found matching this filter.</p>
                            </div>
                        ) : (
                            displayBookings.map(booking => {
                            const isActive = ACTIVE_STATUSES.includes(booking.status);
                            const progress = booking.progressPercent ?? 0;
                            return (
                            <div key={booking.id} className="glass-card group p-1 border border-gray-100 hover:border-indigo-200 hover:shadow-xl hover:shadow-indigo-500/10 transition-all bg-white/80">
                                <div className="p-6 flex flex-col md:flex-row gap-6">
                                    {/* Service Info */}
                                    <div className="flex-grow space-y-4">
                                        <div className="flex items-start justify-between">
                                            <div>
                                                <h3 className="text-2xl font-black text-gray-900 group-hover:text-indigo-600 transition-colors">
                                                    {booking.service?.name || 'Unknown Service'}
                                                </h3>
                                                <p className="text-[10px] text-gray-400 font-bold mt-1 uppercase tracking-widest bg-gray-100 inline-block px-2 py-0.5 rounded">
                                                    ID: {booking.bookingNumber || booking.id.substring(0, 8)}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-2">
                                                {isActive && (
                                                    <span className="flex items-center gap-1 text-[10px] font-black text-green-600 bg-green-50 border border-green-100 px-2 py-1 rounded-full">
                                                        <Wifi className="w-2.5 h-2.5" />
                                                        LIVE
                                                    </span>
                                                )}
                                                <span className={`px-4 py-1.5 rounded-full text-[10px] font-black border shadow-sm ${getStatusStyles(booking.status)}`}>
                                                    {booking.status}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Live progress mini-card */}
                                        {isActive && booking.subStatus && (
                                            <div className="bg-gradient-to-r from-indigo-50 to-purple-50 border border-indigo-100 rounded-2xl p-4 space-y-2">
                                                <div className="flex items-center justify-between">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-xl">{MILESTONE_ICONS[booking.subStatus] ?? '🔄'}</span>
                                                        <div>
                                                            <p className="text-[10px] text-indigo-500 font-black uppercase tracking-widest">Currently</p>
                                                            <p className="text-sm font-black text-indigo-800">{booking.subStatus}</p>
                                                        </div>
                                                    </div>
                                                    {booking.estimatedMinutesLeft != null && booking.estimatedMinutesLeft > 0 && (
                                                        <div className="text-right">
                                                            <p className="text-[10px] text-indigo-400 font-bold">ETA</p>
                                                            <p className="text-sm font-black text-indigo-700">
                                                                {booking.estimatedMinutesLeft >= 60
                                                                    ? `${Math.floor(booking.estimatedMinutesLeft / 60)}h ${booking.estimatedMinutesLeft % 60}m`
                                                                    : `${booking.estimatedMinutesLeft} min`}
                                                            </p>
                                                        </div>
                                                    )}
                                                </div>
                                                {/* Progress bar */}
                                                <div className="relative h-2 bg-indigo-100 rounded-full overflow-hidden">
                                                    <div
                                                        className="h-full bg-gradient-to-r from-indigo-500 to-purple-500 rounded-full transition-all duration-700"
                                                        style={{ width: `${progress}%` }}
                                                    />
                                                </div>
                                                <p className="text-[10px] text-indigo-400 font-bold text-right">{progress}% complete</p>
                                            </div>
                                        )}
 
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                                            <div className="flex items-center gap-3 text-gray-600">
                                                <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center">
                                                    <Calendar className="w-4 h-4 text-indigo-600" />
                                                </div>
                                                <span className="text-sm font-bold">{new Date(booking.scheduledDate).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</span>
                                            </div>
                                            <div className="flex items-center gap-3 text-gray-600">
                                                <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center">
                                                    <Clock className="w-4 h-4 text-indigo-600" />
                                                </div>
                                                <span className="text-sm font-bold">{booking.scheduledTime}</span>
                                            </div>
                                        </div>
                                    </div>
 
                                    {/* Divider for mobile */}
                                    <div className="h-px bg-gray-100 md:hidden"></div>
 
                                    {/* Technician & Price */}
                                    <div className="md:w-64 md:border-l border-gray-100 md:pl-6 flex flex-col justify-between gap-4">
                                        {booking.technician ? (
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-full bg-indigo-100 overflow-hidden ring-2 ring-indigo-50 shadow-inner">
                                                     {booking.technician.profilePhotoUrl ? (
                                                         <img 
                                                             src={resolveImageUrl(booking.technician.profilePhotoUrl)} 
                                                             alt={booking.technician.firstName} 
                                                             className="w-full h-full object-cover" 
                                                             onError={(e) => { e.currentTarget.src = 'https://ui-avatars.com/api/?name=Tech&background=6C63FF&color=fff' }}
                                                         />
                                                     ) : (
                                                        <div className="w-full h-full flex items-center justify-center text-sm font-bold text-indigo-600">
                                                            {booking.technician.firstName[0]}
                                                        </div>
                                                    )}
                                                </div>
                                                <div>
                                                    <p className="text-[10px] text-gray-400 uppercase tracking-wider font-black">Technician</p>
                                                    <p className="text-sm font-bold text-gray-900">{booking.technician.firstName} {booking.technician.lastName}</p>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="flex items-center gap-3 opacity-60">
                                                <div className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center">
                                                    <User className="w-5 h-5 text-gray-400" />
                                                </div>
                                                <p className="text-xs font-bold text-gray-500">Awaiting technician assignment</p>
                                            </div>
                                        )}
 
                                        <div className="flex flex-col mt-4 pt-4 border-t border-gray-100 gap-3">
                                            <div className="text-2xl font-black text-gray-900">₹{booking.totalAmount}</div>
                                            <div className="flex items-center justify-between mt-2">
                                                  <button 
                                                      onClick={() => {
                                                          useBookingStore.getState().setActiveBooking(booking.id);
                                                          router.push('/status');
                                                      }}
                                                      className="flex items-center gap-1.5 text-indigo-600 text-sm font-black hover:text-indigo-800 transition-all bg-indigo-50 hover:bg-indigo-100/80 px-5 py-2.5 rounded-xl border border-indigo-100 shadow-sm ml-auto cursor-pointer border-none"
                                                  >
                                                      Details <ChevronRight className="w-4 h-4" />
                                                  </button>
                                             </div>
                                         </div>
                                     </div>
                                 </div>
                             </div>
                            );
                        })
                    )}
                    </div>
                )}
            </div>
        </div>
    );
}
