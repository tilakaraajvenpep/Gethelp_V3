import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTechnicianStore } from '../store/technicianStore';
import apiClient from '../api/client';
import Layout from '../components/Layout';
import { notificationService } from '../services/notificationService';
import { useAlert } from '../hooks/useAlert';
import { useGeolocationPing } from '../hooks/useGeolocationPing';
import {
    CheckCircle, MapPin, Clock, User, Loader2,
    ArrowRight, CreditCard, X, Phone,
    ChevronDown, ChevronUp, Briefcase, TrendingUp,
    RefreshCw, Coins, Flame, Star, AlertTriangle,
} from 'lucide-react';


interface Booking {
    id: string;
    bookingNumber: string;
    status: string;
    subStatus?: string | null;
    progressPercent?: number;
    scheduledDate: string;
    scheduledTime: string;
    serviceAddress: string;
    service: { name: string };
    customer: { firstName: string; phone: string; lastName?: string };
    totalAmount: number;
    basePrice?: number;
    subtotal?: number;
    actualDuration?: number | null;
    technicianNotes?: string | null;
    cancellationReason?: string | null;
    biddingEndsAt?: string;
    bids?: any[];
    addons?: any[];
    reassignmentAttempts?: number;
    maxReassignmentAttempts?: number;
}

type TechnicianCancelReason =
    | 'EMERGENCY'
    | 'VEHICLE_ISSUE'
    | 'OUT_OF_SERVICE_AREA'
    | 'SAFETY_ISSUE'
    | 'DOUBLE_BOOKED'
    | 'OTHER';

const CANCEL_REASON_LABELS: Record<TechnicianCancelReason, string> = {
    EMERGENCY: '🚨 Emergency',
    VEHICLE_ISSUE: '🚗 Vehicle Issue',
    OUT_OF_SERVICE_AREA: '📍 Out of Service Area',
    SAFETY_ISSUE: '⚠️ Safety Issue',
    DOUBLE_BOOKED: '📅 Double Booked',
    OTHER: '✏️ Other',
};


const MILESTONES = [
    { label: 'Booking Accepted', icon: '✅', pct: 0 },
    { label: 'Travelling', icon: '🚗', pct: 0 },
    { label: 'Reached Location', icon: '📍', pct: 0 },
    { label: 'Inspection Started', icon: '🔍', pct: 0 },
    { label: 'Inspection Completed', icon: '📋', pct: 0 },
    { label: 'Work Started', icon: '🔧', pct: 0 },
    { label: '25% Completed', icon: '⚡', pct: 25 },
    { label: '50% Completed', icon: '🔄', pct: 50 },
    { label: '75% Completed', icon: '🚀', pct: 75 },
    { label: 'Completed', icon: '🏆', pct: 100 },
];





const CountdownTimer = ({ endTime, onExpire }: { endTime: string; onExpire: () => void }) => {
    const [timeLeft, setTimeLeft] = useState<number>(0);
    useEffect(() => {
        const calc = () => Math.max(0, Math.floor((new Date(endTime).getTime() - Date.now()) / 1000));
        setTimeLeft(calc());
        const t = setInterval(() => {
            const left = calc();
            setTimeLeft(left);
            if (left <= 0) { clearInterval(t); onExpire(); }
        }, 1000);
        return () => clearInterval(t);
    }, [endTime, onExpire]);
    if (timeLeft <= 0) return <span className="text-red-500 font-bold text-sm">Expired</span>;
    const m = Math.floor(timeLeft / 60), s = timeLeft % 60;
    return <span className="text-orange-500 font-black text-base tabular-nums">{m}:{s < 10 ? '0' : ''}{s}</span>;
};

const StatusPill = ({ status }: { status: string }) => {
    const MAP: Record<string, { bg: string; text: string; dot: string; label: string }> = {
        PENDING: { bg: 'bg-yellow-50', text: 'text-yellow-700', dot: 'bg-yellow-400', label: 'Pending' },
        ASSIGNED: { bg: 'bg-blue-50', text: 'text-blue-700', dot: 'bg-blue-400', label: 'Assigned' },
        CONFIRMED: { bg: 'bg-green-50', text: 'text-green-700', dot: 'bg-green-400', label: 'Confirmed' },
        TECHNICIAN_REACHED: { bg: 'bg-purple-50', text: 'text-purple-700', dot: 'bg-purple-400', label: 'Reached' },
        IN_PROGRESS: { bg: 'bg-orange-50', text: 'text-orange-700', dot: 'bg-orange-400', label: 'In Progress' },
        COMPLETED: { bg: 'bg-emerald-50', text: 'text-emerald-700', dot: 'bg-emerald-400', label: 'Completed' },
        CANCELLED: { bg: 'bg-red-50', text: 'text-red-600', dot: 'bg-red-400', label: 'Cancelled' },
        REASSIGNING: { bg: 'bg-amber-50', text: 'text-amber-700', dot: 'bg-amber-400', label: 'Reassigning…' },
        ESCALATION_REQUIRED: { bg: 'bg-rose-50', text: 'text-rose-700', dot: 'bg-rose-500', label: 'Escalated' },
    };
    const c = MAP[status] || { bg: 'bg-slate-50', text: 'text-slate-600', dot: 'bg-slate-400', label: status };
    return (
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wider ${c.bg} ${c.text}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${c.dot} flex-shrink-0`} />
            {c.label}
        </span>
    );
};

export default function DashboardPage() {
    const { technician, addNotification } = useTechnicianStore();
    const navigate = useNavigate();
    const { showAlert } = useAlert();

    const { gpsStatus, lastPushedAt } = useGeolocationPing(technician?.id, technician?.isAvailable || false);

    const gpsInfo = useMemo(() => {
        if (gpsStatus === 'idle') {
            return {
                label: 'GPS Off',
                className: 'bg-slate-100 border-slate-200 text-slate-500',
                dotClass: 'bg-slate-400'
            };
        }
        if (gpsStatus === 'denied') {
            return {
                label: 'GPS Denied',
                className: 'bg-rose-50 border-rose-200/60 text-rose-700',
                dotClass: 'bg-rose-500'
            };
        }
        if (gpsStatus === 'error') {
            return {
                label: 'GPS Error',
                className: 'bg-amber-50 border-amber-200/60 text-amber-700',
                dotClass: 'bg-amber-500'
            };
        }
        
        if (!lastPushedAt) {
            return {
                label: 'GPS Stale',
                className: 'bg-amber-50 border-amber-200/60 text-amber-700',
                dotClass: 'bg-amber-500'
            };
        }
        const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000);
        if (lastPushedAt < tenMinutesAgo) {
            return {
                label: 'GPS Stale',
                className: 'bg-amber-50 border-amber-200/60 text-amber-700',
                dotClass: 'bg-amber-500'
            };
        }
        return {
            label: 'GPS Active',
            className: 'bg-emerald-50 border-emerald-200/60 text-emerald-700',
            dotClass: 'bg-emerald-500'
        };
    }, [gpsStatus, lastPushedAt]);
    const [bookings, setBookings] = useState<Booking[]>([]);
    const [availableBids, setAvailableBids] = useState<any[]>([]);
    const [activeTab, setActiveTab] = useState<'assigned' | 'bidding'>('assigned');
    const [bidAmounts, setBidAmounts] = useState<Record<string, string>>({});
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [actionLoading, setActionLoading] = useState<string | null>(null);
    const [progressUpdating, setProgressUpdating] = useState<string | null>(null);
    const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
    const [expandedProgress, setExpandedProgress] = useState<string | null>(null);
    const [sortBy, setSortBy] = useState<'DATE_ASC' | 'DATE_DESC' | 'PRICE_DESC' | 'PRICE_ASC'>('DATE_ASC');
    const [isOnLeaveToday, setIsOnLeaveToday] = useState(false);

    // Cancel modal state
    const [cancelModal, setCancelModal] = useState<{
        bookingId: string;
        bookingNumber: string;
        reasonType: TechnicianCancelReason;
        note: string;
        step: 'SELECT_REASON' | 'CONFIRM';
    } | null>(null);
    const [cancelLoading, setCancelLoading] = useState(false);
    const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);

    const showToast = (type: 'success' | 'error' | 'info', message: string) => {
        setToast({ type, message });
        setTimeout(() => setToast(null), 4500);
    };

    const [pendingOffers, setPendingOffers] = useState<any[]>([]);
    const [claimingId, setClaimingId] = useState<string | null>(null);

    const activeOffer = useMemo(() => {
        return pendingOffers.find(o => new Date(o.expiresAt).getTime() > Date.now());
    }, [pendingOffers]);

    const playChime = () => {
        try {
            const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
            if (!AudioContextClass) return;
            const ctx = new AudioContextClass();
            const playTone = (freq: number, start: number, duration: number) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, start);
                gain.gain.setValueAtTime(0.3, start);
                gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(start);
                osc.stop(start + duration);
            };
            const now = ctx.currentTime;
            playTone(587.33, now, 0.4); // D5
            playTone(880, now + 0.15, 0.6); // A5
        } catch (err) {
            console.error('Failed to play synthesized chime:', err);
        }
    };

    const chimeIntervalRef = useRef<any>(null);
    useEffect(() => {
        const hasPending = pendingOffers.some(o => new Date(o.expiresAt).getTime() > Date.now());
        if (hasPending) {
            if (!chimeIntervalRef.current) {
                playChime();
                chimeIntervalRef.current = setInterval(playChime, 4000);
            }
        } else {
            if (chimeIntervalRef.current) {
                clearInterval(chimeIntervalRef.current);
                chimeIntervalRef.current = null;
            }
        }
        return () => {
            if (chimeIntervalRef.current) {
                clearInterval(chimeIntervalRef.current);
                chimeIntervalRef.current = null;
            }
        };
    }, [pendingOffers]);

    useEffect(() => {
        if ('Notification' in window && Notification.permission === 'default') {
            Notification.requestPermission();
        }
    }, []);

    const triggerNotification = (title: string, body: string) => {
        if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
            new Notification(title, { body, icon: '/favicon.ico' });
        }
    };

    const handleClaimOffer = async (bookingId: string) => {
        if (!technician) return;
        setClaimingId(bookingId);
        try {
            await apiClient.patch(`/bookings/${bookingId}/accept`, { technicianId: technician.id });
            showToast('success', 'Job claimed successfully!');
            setPendingOffers(prev => prev.filter(o => o.bookingId !== bookingId));
            fetchBookings();
        } catch (e: any) {
            showAlert({
                title: 'Claim Failed',
                message: e.response?.data?.error || 'Failed to claim job. It might have been claimed by another technician.',
                type: 'error'
            });
            setPendingOffers(prev => prev.filter(o => o.bookingId !== bookingId));
        } finally {
            setClaimingId(null);
        }
    };

    const handleDeclineOffer = async (bookingId: string) => {
        if (!technician) return;
        try {
            await apiClient.patch(`/bookings/${bookingId}/reject`, { technicianId: technician.id });
            setPendingOffers(prev => prev.filter(o => o.bookingId !== bookingId));
        } catch (e) {
            setPendingOffers(prev => prev.filter(o => o.bookingId !== bookingId));
        }
    };

    const prevBookingsRef = useRef<Booking[]>([]);
    const isInitialFetchRef = useRef<boolean>(true);


    const sortedBookings = useMemo(() => {
        const pri = (s: string) => s === 'COMPLETED' ? 2 : s === 'CANCELLED' ? 3 : 1;
        return [...bookings].sort((a, b) => {
            if (pri(a.status) !== pri(b.status)) return pri(a.status) - pri(b.status);
            if (sortBy === 'PRICE_DESC') return b.totalAmount - a.totalAmount;
            if (sortBy === 'PRICE_ASC') return a.totalAmount - b.totalAmount;
            const ta = new Date(`${(a.scheduledDate || '').split('T')[0]}T${a.scheduledTime || '00:00'}`).getTime();
            const tb = new Date(`${(b.scheduledDate || '').split('T')[0]}T${b.scheduledTime || '00:00'}`).getTime();
            return sortBy === 'DATE_DESC' ? tb - ta : ta - tb;
        });
    }, [bookings, sortBy]);

    const fetchLeavesStatus = async () => {
        if (!technician) return;
        try {
            const r = await apiClient.get(`/technicians/${technician.id}/leaves`);
            if (r.data.success) {
                const todayStr = new Date().toISOString().split('T')[0];
                const hasLeaveToday = r.data.data.some((l: any) => {
                    const leaveDateStr = new Date(l.leaveDate).toISOString().split('T')[0];
                    return leaveDateStr === todayStr;
                });
                setIsOnLeaveToday(hasLeaveToday);
            }
        } catch (e) {
            console.error('Failed to load leaves on dashboard:', e);
        }
    };

    useEffect(() => {
        if (!technician) return;
        fetchBookings();
        fetchLeavesStatus();
        const iv = setInterval(() => {
            fetchBookings();
            fetchLeavesStatus();
        }, 15000);

        // Native WebSocket client connection
        let socket: WebSocket | null = null;
        let reconnectTimeout: any = null;
        let isDisposed = false;

        const connect = () => {
            if (isDisposed) return;

            const wsUrl = import.meta.env.VITE_WS_URL || (() => {
                const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000/api/v1';
                try {
                    const url = new URL(apiUrl);
                    const protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
                    return `${protocol}//${url.host}`;
                } catch (e) {
                    return 'ws://localhost:3000';
                }
            })();

            const tokenQuery = technician?.token ? `?token=${technician.token}` : '';
            const finalWsUrl = `${wsUrl}${tokenQuery}`;
            console.log('🔌 Connecting to WebSocket:', finalWsUrl);
            socket = new WebSocket(finalWsUrl);

            socket.onmessage = (event) => {
                try {
                    const payload = JSON.parse(event.data);
                    if (payload.event === 'NEW_BOOKING_REQUEST') {
                        console.log('🆕 New booking offer received via WebSocket!', payload.data);
                        setPendingOffers(prev => {
                            if (prev.some(o => o.bookingId === payload.data.bookingId)) return prev;
                            const newOffer = {
                                id: payload.data.id || Math.random().toString(),
                                bookingId: payload.data.bookingId,
                                status: 'PENDING',
                                expiresAt: payload.data.expiresAt,
                                booking: {
                                    id: payload.data.bookingId,
                                    bookingNumber: payload.data.bookingNumber,
                                    totalAmount: payload.data.budget,
                                    service: { name: payload.data.serviceType },
                                    distance: payload.data.distance
                                }
                            };
                            return [newOffer, ...prev];
                        });
                        triggerNotification(
                            'New Job Offer!',
                            `${payload.data.serviceType} (Budget: ₹${payload.data.budget}) is available to claim.`
                        );
                    } else if (payload.event === 'BOOKING_CLAIMED') {
                        console.log('🔒 Booking claimed by someone else:', payload.data);
                        setPendingOffers(prev => prev.filter(o => o.bookingId !== payload.data.bookingId));
                        showToast('info', 'Job has been claimed by another technician');
                    } else if (payload.event === 'NEW_BIDDING_AVAILABLE') {
                        // Check if it belongs to the current technician's tenant
                        if (payload.data && payload.data.tenantId === technician.tenantId) {
                            console.log('🎉 Live bid update received via WebSocket!', payload.data);
                            fetchBookings();
                        }
                    } else if (payload.event === 'BOOKING_REASSIGNING') {
                        fetchBookings();
                        showToast('info', `🔄 Order #${payload.data?.bookingNumber || ''} is being reassigned…`);
                    } else if (payload.event === 'BOOKING_REASSIGNED') {
                        fetchBookings();
                        showToast('success', `✅ Order #${payload.data?.bookingNumber || ''} reassigned to a new technician.`);
                    } else if (payload.event === 'BOOKING_REOPENED') {
                        fetchBookings();
                        showToast('info', `📋 Order #${payload.data?.bookingNumber || ''} returned to bidding queue.`);
                    } else if (payload.event === 'BOOKING_ESCALATED') {
                        fetchBookings();
                        showToast('error', `🚨 Order #${payload.data?.bookingNumber || ''} escalated for admin review.`);
                    } else if (payload.event === 'TECHNICIAN_LEAVE_UPDATED') {
                        if (payload.data && payload.data.technicianId === technician.id) {
                            console.log('📅 Technician leave updated via WebSocket!', payload.data);
                            setTimeout(() => {
                                fetchLeavesStatus();
                                fetchBookings();
                            }, 300);
                        }
                    } else if (payload.event === 'NEW_SERVICE_ADDED') {
                        // Only notify technicians belonging to the same tenant
                        if (payload.data && payload.data.tenantId === technician.tenantId) {
                            const svcName = payload.data.name || 'A new service';
                            showToast('info', `🆕 New service added: "${svcName}"`);
                            addNotification(
                                'STATUS_CHANGED',
                                undefined,
                                '🆕 New Service Available',
                                `"${svcName}" has been added to your platform by the admin.`,
                                `new-service-${payload.data.id}`
                            );
                        }
                    }
                } catch (err) {
                    console.error('Failed to parse WebSocket message:', err);
                }
            };


            socket.onclose = () => {
                console.log('🔌 WebSocket connection closed.');
                if (!isDisposed) {
                    // Try reconnecting in 5 seconds
                    reconnectTimeout = setTimeout(connect, 5000);
                }
            };

            socket.onerror = (err) => {
                console.error('🔌 WebSocket error:', err);
            };
        };

        connect();

        return () => {
            isDisposed = true;
            clearInterval(iv);
            if (socket) {
                socket.close();
            }
            if (reconnectTimeout) {
                clearTimeout(reconnectTimeout);
            }
        };
    }, [technician]);

    const fetchBookings = async (showRefresh = false) => {
        if (!technician) return;
        if (showRefresh) setRefreshing(true);
        try {
            const [bRes, bidRes, offersRes] = await Promise.all([
                apiClient.get(`/technicians/${technician.id}/bookings`),
                apiClient.get(`/bookings/available-bids?technicianId=${technician.id}`),
                apiClient.get(`/technicians/${technician.id}/pending-offers`),
            ]);
            const sort = (list: any[]) => [...list].sort((a, b) => {
                const pa = a.status === 'COMPLETED' ? 2 : a.status === 'CANCELLED' ? 3 : 1;
                const pb = b.status === 'COMPLETED' ? 2 : b.status === 'CANCELLED' ? 3 : 1;
                if (pa !== pb) return pa - pb;
                const ta = new Date(`${(a.scheduledDate || '').split('T')[0]}T${a.scheduledTime || '00:00'}`).getTime();
                const tb = new Date(`${(b.scheduledDate || '').split('T')[0]}T${b.scheduledTime || '00:00'}`).getTime();
                return ta - tb;
            });

            const sortedNewBookings = sort(bRes.data.data || []);
            setBookings(sortedNewBookings);
            setAvailableBids(sort(bidRes.data.data || []));
            setPendingOffers(offersRes.data.data || []);


            if (isInitialFetchRef.current) {
                isInitialFetchRef.current = false;
                prevBookingsRef.current = sortedNewBookings;
            } else {
                // ─── COMPARISON & DETECTION ENGINE ───
                const prevIds = prevBookingsRef.current.map(b => b.id);
                const newIds = sortedNewBookings.map(b => b.id);

                // 1. Detect CANCELLED or REMOVED jobs
                for (const oldB of prevBookingsRef.current) {
                    if (!newIds.includes(oldB.id)) {
                        const eventKey = `booking_${oldB.id}_CANCELLED`;
                        await notificationService.notify({
                            type: 'CANCELLED',
                            bookingId: oldB.id,
                            title: 'Job Removed / Cancelled',
                            message: `Job #${oldB.bookingNumber} (${oldB.service?.name || 'Service'}) is no longer assigned to you.`,
                            eventKey
                        });
                    }
                }

                // 2. Detect NEW_JOB, STATUS_CHANGED, or RESCHEDULED jobs
                for (const newB of sortedNewBookings) {
                    if (!prevIds.includes(newB.id)) {
                        const eventKey = `booking_${newB.id}_NEW_JOB`;
                        await notificationService.notify({
                            type: 'NEW_JOB',
                            bookingId: newB.id,
                            title: 'New Job Assigned',
                            message: `You have been assigned a new job: ${newB.service?.name || 'Service'} (Code: ${newB.bookingNumber}).`,
                            eventKey
                        });
                    } else {
                        const oldB = prevBookingsRef.current.find(b => b.id === newB.id);
                        if (oldB) {
                            // Status change check
                            if (oldB.status !== newB.status) {
                                const eventKey = `booking_${newB.id}_STATUS_${newB.status}`;
                                await notificationService.notify({
                                    type: 'STATUS_CHANGED',
                                    bookingId: newB.id,
                                    title: 'Job Status Updated',
                                    message: `Job #${newB.bookingNumber} (${newB.service?.name || 'Service'}) status changed from ${oldB.status} to ${newB.status}.`,
                                    eventKey
                                });
                            }
                            // Reschedule check
                            if (oldB.scheduledDate !== newB.scheduledDate || oldB.scheduledTime !== newB.scheduledTime) {
                                const cleanDate = (newB.scheduledDate || '').split('T')[0];
                                const eventKey = `booking_${newB.id}_RESCHEDULED_${cleanDate}_${newB.scheduledTime}`;
                                await notificationService.notify({
                                    type: 'RESCHEDULED',
                                    bookingId: newB.id,
                                    title: 'Job Rescheduled',
                                    message: `Job #${newB.bookingNumber} rescheduled to ${cleanDate} at ${newB.scheduledTime}.`,
                                    eventKey
                                });
                            }
                        }
                    }
                }

                // Update ref snapshot
                prevBookingsRef.current = sortedNewBookings;
            }

            // ─── ACTIVE BOOKINGS TODAY NOTIFICATION ───
            const todayStr = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD format in local timezone
            const activeTodayBookings = sortedNewBookings.filter(b => {
                const bDateStr = (b.scheduledDate || '').split('T')[0];
                return bDateStr === todayStr && ['ASSIGNED', 'CONFIRMED'].includes(b.status);
            });
            if (activeTodayBookings.length > 0) {
                const eventKey = `active_bookings_today_${todayStr}_count_${activeTodayBookings.length}`;
                await notificationService.notify({
                    type: 'NEW_JOB',
                    title: 'Active Bookings Scheduled Today',
                    message: `You have ${activeTodayBookings.length} active booking(s) scheduled for today.`,
                    eventKey
                });
            }

            // ─── 1-HOUR BEFORE SERVICE SCHEDULE REMINDERS ───
            for (const b of sortedNewBookings) {
                if (['ASSIGNED', 'CONFIRMED'].includes(b.status)) {
                    try {
                        const scheduledTimeMs = new Date(`${(b.scheduledDate || '').split('T')[0]}T${b.scheduledTime || '00:00'}:00+05:30`).getTime();
                        const diffMs = scheduledTimeMs - Date.now();
                        // 1 hour is 60 minutes = 3600000 ms
                        // Alert starts if start time is within 1 hour and has not passed yet (> 0 ms)
                        if (diffMs > 0 && diffMs <= 3600000) {
                            const eventKey = `booking_${b.id}_1HOUR_REMINDER`;
                            await notificationService.notify({
                                type: 'STATUS_CHANGED',
                                bookingId: b.id,
                                title: 'Upcoming Job Reminder',
                                message: `Job #${b.bookingNumber} (${b.service?.name}) starts in less than 1 hour (at ${b.scheduledTime}).`,
                                eventKey
                            });
                        }
                    } catch (err) {
                        console.error('Error processing 1-hour reminder:', err);
                    }
                }
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const handlePlaceBid = async (bookingId: string) => {
        if (!technician) return;
        if (!technician.lastName || !technician.bankAccountNumber || !technician.profilePhotoUrl) {
            showAlert({
                title: 'Profile Incomplete',
                message: 'Please complete your profile before bidding.',
                type: 'warning'
            });
            navigate('/profile');
            return;
        }
        const amount = parseFloat(bidAmounts[bookingId]);
        if (!amount || isNaN(amount) || amount <= 0) {
            showAlert({
                title: 'Invalid Bid',
                message: 'Enter a valid bid amount',
                type: 'warning'
            });
            return;
        }
        const booking = availableBids.find(b => b.id === bookingId);
        if (booking) {
            if (amount >= booking.totalAmount) {
                showAlert({
                    title: 'Invalid Bid',
                    message: `Bid must be less than budget ₹${booking.totalAmount}`,
                    type: 'warning'
                });
                return;
            }
            const lowest = booking.bids?.length > 0 ? Math.min(...booking.bids.map((b: any) => b.amount)) : null;
            if (lowest !== null && amount >= lowest) {
                showAlert({
                    title: 'Invalid Bid',
                    message: `Bid must be less than current lowest ₹${lowest}`,
                    type: 'warning'
                });
                return;
            }
        }
        setActionLoading(bookingId);
        try {
            await apiClient.post(`/bookings/${bookingId}/bid`, { technicianId: technician.id, amount });
            setBidAmounts(prev => ({ ...prev, [bookingId]: '' }));
            await fetchBookings();
            showAlert({
                title: 'Bid Placed',
                message: 'Bid placed successfully!',
                type: 'success'
            });
        } catch (e: any) {
            showAlert({
                title: 'Error',
                message: e.response?.data?.error || 'Failed to place bid',
                type: 'error'
            });
        } finally { setActionLoading(null); }
    };

    const handleFinalizeBidding = async (bookingId: string) => {
        setActionLoading(bookingId);
        try {
            const r = await apiClient.post(`/bookings/${bookingId}/finalize-bidding`);
            await fetchBookings();
            showAlert({
                title: 'Success',
                message: r.data.message || 'Bidding finalized!',
                type: 'success'
            });
        } catch (e: any) {
            showAlert({
                title: 'Error',
                message: e.response?.data?.error || 'Failed to finalize bidding',
                type: 'error'
            });
        } finally { setActionLoading(null); }
    };

    const handleStatusToggle = async () => {
        if (!technician) return;
        const next = !technician.isAvailable;
        try {
            await apiClient.patch(`/technicians/${technician.id}/status`, { isAvailable: next });
            const u = { ...technician, isAvailable: next };
            useTechnicianStore.setState({ technician: u });
            localStorage.setItem('technician', JSON.stringify(u));
        } catch {
            showAlert({
                title: 'Status Update Failed',
                message: 'Failed to update online status. Please try again.',
                type: 'error'
            });
        }
    };

    const isBookedTimePassed = (b: Booking) => {
        try {
            return Date.now() >= new Date(`${b.scheduledDate.split('T')[0]}T${b.scheduledTime || '00:00'}:00+05:30`).getTime();
        } catch { return true; }
    };

    const isWithinOneHourOfScheduledTime = (b: Booking) => {
        try {
            const scheduledTimeMs = new Date(`${b.scheduledDate.split('T')[0]}T${b.scheduledTime || '00:00'}:00+05:30`).getTime();
            const oneHourInMs = 60 * 60 * 1000;
            return Date.now() >= (scheduledTimeMs - oneHourInMs);
        } catch {
            return true;
        }
    };

    const [completionModal, setCompletionModal] = useState<{
        bookingId: string; step: 'DURATION' | 'DETAILS' | 'PAYMENT' | 'OTP';
        duration?: number; completedDetails?: string;
        paymentMode?: 'CASH' | 'UPI' | 'ONLINE'; amountPaid?: string;
        otp?: string; serverOtp?: string;
    } | null>(null);

    const handleCompleteStart = (bookingId: string) => {
        const b = bookings.find(x => x.id === bookingId);
        setCompletionModal({ bookingId, step: 'DURATION', duration: 60, completedDetails: '', paymentMode: 'CASH', amountPaid: b ? String(b.totalAmount) : '0' });
    };

    const handlePaymentSubmit = async () => {
        if (!completionModal) return;
        const amount = parseFloat(completionModal.amountPaid || '0');
        if (isNaN(amount) || amount < 0) {
            showAlert({
                title: 'Invalid Amount',
                message: 'Enter a valid amount',
                type: 'warning'
            });
            return;
        }
        setActionLoading(completionModal.bookingId);
        try {
            await apiClient.post('/payments/record-offline', { bookingId: completionModal.bookingId, amount, paymentMode: completionModal.paymentMode, metadata: { recordedBy: 'technician' } });
            const r = await apiClient.patch(`/bookings/${completionModal.bookingId}/complete`, { actualDurationMinutes: completionModal.duration, technicianNotes: completionModal.completedDetails });
            setCompletionModal({ ...completionModal, step: 'OTP', serverOtp: r.data.data.otp, otp: '' });
            await fetchBookings();
        } catch (e: any) {
            showAlert({
                title: 'Error',
                message: e.response?.data?.error || 'Failed to submit payment',
                type: 'error'
            });
        } finally { setActionLoading(null); }
    };

    const handleOtpVerify = async () => {
        if (!completionModal?.otp) return;
        setActionLoading(completionModal.bookingId);
        try {
            await apiClient.post(`/bookings/${completionModal.bookingId}/verify-otp`, { otp: completionModal.otp });
            setCompletionModal(null);
            await fetchBookings();
            showAlert({
                title: 'Job Completed',
                message: 'Job completed and verified successfully!',
                type: 'success'
            });
        } catch (e: any) {
            showAlert({
                title: 'Error',
                message: e.response?.data?.error || 'Invalid OTP',
                type: 'error'
            });
        } finally { setActionLoading(null); }
    };

    const handleProgressUpdate = async (bookingId: string, subStatus: string) => {
        setProgressUpdating(bookingId + subStatus);
        try {
            await apiClient.patch(`/bookings/${bookingId}/progress`, { subStatus });
            await fetchBookings();
        } catch (e: any) {
            showAlert({
                title: 'Error',
                message: e.response?.data?.error || 'Failed to update progress',
                type: 'error'
            });
        } finally { setProgressUpdating(null); }
    };

    /**
     * Handles technician-initiated order cancellation.
     * Sends structured reason + note to /technician-cancel endpoint.
     * Shows outcome toast based on server response (REASSIGNED / PENDING / ESCALATED).
     */
    const handleTechnicianCancel = async () => {
        if (!cancelModal || !technician) return;
        setCancelLoading(true);
        try {
            const res = await apiClient.patch(
                `/bookings/${cancelModal.bookingId}/technician-cancel`,
                {
                    technicianId: technician.id,
                    reasonType: cancelModal.reasonType,
                    note: cancelModal.note.trim() || undefined,
                }
            );

            const outcome: 'REASSIGNED' | 'PENDING' | 'ESCALATED' = res.data.outcome;

            setCancelModal(null);
            await fetchBookings();

            if (outcome === 'REASSIGNED') {
                showToast('success', '✅ Order cancelled and reassigned to next available technician.');
            } else if (outcome === 'ESCALATED') {
                showToast('error', '🚨 Order cancelled. Maximum reassignment attempts reached — booking moved to admin review.');
            } else {
                showToast('info', '📋 Order cancelled. No technician available — booking returned to bidding queue.');
            }
        } catch (e: any) {
            const errMsg = e.response?.data?.error || 'Failed to cancel order. Please try again.';
            showToast('error', errMsg);
        } finally {
            setCancelLoading(false);
        }
    };

    const completedToday = bookings.filter(b => {
        if (b.status !== 'COMPLETED') return false;
        return b.scheduledDate?.split('T')[0] === new Date().toISOString().split('T')[0];
    });
    const todayEarnings = completedToday.reduce((s, b) => s + (b.totalAmount || 0), 0);
    const activeJobs = bookings.filter(b => b.status !== 'COMPLETED' && b.status !== 'CANCELLED');

    const assignedJobs = sortedBookings.filter(b => b.status === 'ASSIGNED');
    const activeJobsToComplete = sortedBookings.filter(b => ['CONFIRMED', 'TECHNICIAN_REACHED', 'IN_PROGRESS'].includes(b.status));
    const completedJobs = sortedBookings.filter(b => ['COMPLETED', 'CANCELLED'].includes(b.status));

    const renderJobCard = (booking: Booking) => {
        return (
            <div
                key={booking.id}
                onClick={() => setSelectedBooking(booking)}
                className={`job-card cursor-pointer transition-all duration-200 hover:shadow-md ${booking.status === 'CANCELLED' ? 'opacity-55 border-dashed' : ''}`}
            >
                <div className="job-header">
                    <div className={`avatar ${booking.status === 'COMPLETED' ? 'bg-emerald-500' : booking.status === 'CANCELLED' ? 'bg-slate-400' : 'bg-gradient-to-br from-[#1A56FF] to-[#3B6FFF]'}`}>
                        {booking.service.name.substring(0, 2).toUpperCase()}
                    </div>
                    <div className="job-meta">
                        <div className="flex justify-between items-start gap-2">
                            <div>
                                <div className="job-name truncate max-w-[140px]">{booking.service.name}</div>
                                <div className="job-customer">{booking.customer.firstName} {booking.customer.lastName || ''}</div>
                            </div>
                            <div className="time-badge flex-shrink-0 !whitespace-normal flex flex-col items-center justify-center text-center py-1 px-2 leading-none">
                                <span className="block font-black text-amber-800">{booking.scheduledTime}</span>
                                <span className="block text-[9px] opacity-80 font-bold mt-0.5">{new Date(booking.scheduledDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                            </div>
                        </div>
                        <div className="job-addr">
                            <MapPin className="w-3.5 h-3.5 text-[#1A56FF] flex-shrink-0" />
                            {booking.serviceAddress}
                        </div>
                    </div>
                </div>

                <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-[10px] font-bold text-slate-300">#{booking.bookingNumber}</span>
                    <div className="flex items-center gap-2">
                        <StatusPill status={booking.status} />
                        <span className="font-extrabold text-base text-slate-900">₹{booking.totalAmount.toLocaleString()}</span>
                    </div>
                </div>

                {booking.status !== 'COMPLETED' && booking.status !== 'CANCELLED' && booking.status !== 'REASSIGNING' && booking.status !== 'ESCALATION_REQUIRED' && (() => {
                    const isProgressEnabled = isWithinOneHourOfScheduledTime(booking);
                    const isCancellable = ['ASSIGNED', 'CONFIRMED'].includes(booking.status);
                    return (
                        <div className="mt-3 pt-3 border-t border-slate-100/70" onClick={(e) => e.stopPropagation()}>

                            {/* Cancel Order Button — only for ASSIGNED/CONFIRMED */}
                            {isCancellable && (
                                <button
                                    onClick={() => setCancelModal({
                                        bookingId: booking.id,
                                        bookingNumber: booking.bookingNumber,
                                        reasonType: 'OTHER',
                                        note: '',
                                        step: 'SELECT_REASON',
                                    })}
                                    className="w-full mb-2 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl font-bold text-xs text-red-600 bg-red-50 hover:bg-red-100 border border-red-200/60 transition-all cursor-pointer"
                                >
                                    <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                                    Cancel Order
                                </button>
                            )}

                            <button
                                        onClick={() => {
                                            if (isProgressEnabled) {
                                                setExpandedProgress(expandedProgress === booking.id ? null : booking.id);
                                            }
                                        }}
                                className={`w-full flex items-center justify-between px-3 py-2 rounded-xl font-bold text-xs transition-all ${isProgressEnabled
                                        ? 'bg-[#EEF3FF] hover:bg-[#DDE6FF] text-[#1A56FF] cursor-pointer'
                                        : 'bg-slate-100 border border-slate-200/50 text-slate-400 cursor-not-allowed'
                                    }`}
                                title={isProgressEnabled ? undefined : 'Locked until 1 hour before scheduled time'}
                            >
                                <span className="flex items-center gap-1.5 font-bold">
                                    📊 {isProgressEnabled ? (booking.subStatus || 'Booking Accepted') : 'Booking Accepted (Locked)'}
                                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${isProgressEnabled ? 'bg-[#1A56FF]/10 text-[#1A56FF]' : 'bg-slate-200 text-slate-400'
                                        }`}>
                                        {isProgressEnabled ? (booking.progressPercent ?? 0) : 0}%
                                    </span>
                                </span>
                                {isProgressEnabled ? (
                                    expandedProgress === booking.id ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                    <span className="text-[10px] opacity-60">🔒</span>
                                )}
                            </button>

                            {expandedProgress === booking.id && (
                                <div className="mt-2 space-y-2 animate-fadeIn">
                                    <div className="flex items-center gap-2 px-1">
                                        <div className="flex-1 h-1.5 bg-slate-200 rounded-full overflow-hidden">
                                            <div className="h-full bg-gradient-to-r from-[#1A56FF] to-[#6B9DFF] rounded-full transition-all duration-700" style={{ width: `${booking.progressPercent ?? 0}%` }} />
                                        </div>
                                        <span className="text-[10px] font-extrabold text-[#1A56FF]">{booking.progressPercent ?? 0}%</span>
                                    </div>
                                    <div className="grid grid-cols-2 gap-1">
                                        {MILESTONES.map((m, idx) => {
                                            const currentIdx = MILESTONES.findIndex(x => x.label === (booking.subStatus || 'Booking Accepted'));
                                            const isCurrent = booking.subStatus === m.label || (m.label === 'Booking Accepted' && !booking.subStatus);
                                            const isCompleted = idx < currentIdx;
                                            const isNext = idx === currentIdx + 1;

                                            // Only the immediate next milestone can be selected
                                            const isClickable = isNext && progressUpdating === null;
                                            const isLoading = progressUpdating === booking.id + m.label;

                                            let btnClass = '';
                                            if (isCurrent) {
                                                btnClass = 'bg-[#1A56FF] text-white shadow-sm cursor-default';
                                            } else if (isCompleted) {
                                                btnClass = 'bg-slate-50 text-slate-400 border border-slate-100/70 cursor-not-allowed opacity-75';
                                            } else if (isClickable) {
                                                btnClass = 'bg-[#EEF3FF] text-[#1A56FF] hover:bg-[#DDE6FF] border border-[#1A56FF]/20 cursor-pointer';
                                            } else {
                                                // Future locked milestones
                                                btnClass = 'bg-slate-100/50 text-slate-300 border border-slate-200/40 cursor-not-allowed';
                                            }

                                            return (
                                                <button key={m.label}
                                                    onClick={() => handleProgressUpdate(booking.id, m.label)}
                                                    disabled={!isClickable}
                                                    className={`flex items-center gap-1.5 px-2 py-1.5 rounded-xl text-[10px] font-bold text-left transition-all ${btnClass}`}
                                                >
                                                    {isLoading ? <Loader2 className="w-3 h-3 animate-spin flex-shrink-0" /> : <span className="flex-shrink-0">{m.icon}</span>}
                                                    <span className="truncate">{m.label}</span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            <div className="mt-2">
                                {booking.subStatus !== 'Completed' ? (
                                    <button
                                        disabled
                                        className="w-full py-2.5 bg-slate-100 border border-slate-200/50 text-slate-400 rounded-xl font-bold text-xs cursor-not-allowed flex items-center justify-center gap-1.5 opacity-60"
                                        title="You must complete all progress milestones first"
                                    >
                                        <CheckCircle className="w-4 h-4 text-slate-300 flex-shrink-0" />
                                        Mark as Complete (Locked until Completed)
                                    </button>
                                ) : !isBookedTimePassed(booking) ? (
                                    <div className="w-full bg-slate-100 text-slate-400 py-2 rounded-xl font-semibold text-xs flex flex-col items-center justify-center gap-0.5 border border-slate-200/60 leading-normal">
                                        <span className="block">🔒 Locked · Scheduled {booking.scheduledTime}</span>
                                        <span className="block text-[10px] opacity-80 font-medium">{new Date(booking.scheduledDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                                    </div>
                                ) : (
                                    <button
                                        onClick={() => handleCompleteStart(booking.id)}
                                        className="w-full py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-xl font-bold text-xs shadow-md shadow-emerald-500/20 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                                    >
                                        <CheckCircle className="w-4 h-4" />
                                        Mark as Complete
                                    </button>
                                )}
                            </div>
                        </div>
                    );
                })()}
            </div>
        );
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-screen">
                <div className="flex flex-col items-center gap-3">
                    <Loader2 className="w-8 h-8 animate-spin text-[#1A56FF]" />
                    <p className="text-slate-400 text-sm font-medium">Loading dashboard…</p>
                </div>
            </div>
        );
    }

    const TopActions = (
        <div className="flex items-center gap-2">
            {/* Availability Status / Toggle */}
            {isOnLeaveToday ? (
                <div className="flex items-center gap-2 px-4 py-2 rounded-xl border bg-amber-50 border-amber-200/60 text-amber-700 shadow-sm animate-pulse">
                    <span className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
                        📅 On Leave Today
                    </span>
                </div>
            ) : (
                <>
                    <div className={`flex items-center gap-2.5 px-4 py-2 rounded-xl border transition-all ${technician?.isAvailable ? 'bg-emerald-50 border-emerald-200/60' : 'bg-slate-100 border-slate-200'}`}>
                        <span className={`text-xs font-bold ${technician?.isAvailable ? 'text-emerald-700' : 'text-slate-500'}`}>
                            {technician?.isAvailable ? '🟢 Online' : '🔴 Offline'}
                        </span>
                        <button className={`toggle ${technician?.isAvailable ? 'on' : ''}`} onClick={handleStatusToggle} />
                    </div>

                    <div className={`flex items-center gap-1.5 px-3 py-2 rounded-xl border transition-all text-xs font-bold ${gpsInfo.className}`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${gpsInfo.dotClass} flex-shrink-0 ${gpsStatus === 'watching' && gpsInfo.label === 'GPS Active' ? 'animate-pulse' : ''}`} />
                        {gpsInfo.label}
                    </div>
                </>
            )}

            {/* Refresh */}
            <button
                onClick={() => {
                    fetchBookings(true);
                    fetchLeavesStatus();
                }}
                className="w-9 h-9 bg-white border border-slate-200 rounded-xl flex items-center justify-center hover:bg-slate-50 transition-all cursor-pointer"
            >
                <RefreshCw className={`w-4 h-4 text-slate-400 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
        </div>
    );

    return (
        <Layout
            title={`Hi, ${technician?.firstName || 'Technician'}`}
            subtitle="Here's your work summary for today"
            actions={TopActions}
        >
            <div className="space-y-6">

                {/* Leave Warning Banner */}
                {isOnLeaveToday && (
                    <div className="bg-gradient-to-br from-amber-500 to-orange-600 p-5 rounded-3xl text-white shadow-xl shadow-amber-500/10 flex items-start gap-4 animate-slideUp">
                        <div className="w-12 h-12 bg-white/20 rounded-2xl flex items-center justify-center flex-shrink-0">
                            <Clock className="w-6 h-6 text-white" />
                        </div>
                        <div>
                            <h3 className="text-lg font-black tracking-tight leading-none mb-1">📅 You are on Scheduled Leave Today</h3>
                            <p className="text-white/95 text-sm font-semibold leading-relaxed">
                                Your shifts and booking slots are blocked on the platform. You will not receive new bids or client bookings today. Enjoy your day off!
                            </p>
                        </div>
                    </div>
                )}

                {/* Profile Incomplete Banner */}
                {(!technician?.lastName || !technician?.bankAccountNumber || !technician?.profilePhotoUrl) && (
                    <div
                        onClick={() => navigate('/profile')}
                        className="bg-gradient-to-r from-red-500 to-rose-500 p-4 rounded-2xl flex items-center gap-3 cursor-pointer hover:shadow-lg hover:shadow-red-500/20 transition-all animate-slideUp"
                    >
                        <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center flex-shrink-0">
                            <User className="w-5 h-5 text-white" />
                        </div>
                        <div className="flex-1">
                            <p className="text-white font-bold text-sm">Complete your profile to start bidding</p>
                            <p className="text-white/70 text-xs mt-0.5">Profile photo, last name, and bank details required</p>
                        </div>
                        <ArrowRight className="w-5 h-5 text-white/80 flex-shrink-0" />
                    </div>
                )}

                {/* Stats Row */}
                <div className="quick-stats">
                    <div className="stat-tile">
                        <div className="stat-emoji flex justify-center items-center">
                            <Coins className="w-7 h-7 text-amber-500" />
                        </div>
                        <div className="stat-value">₹{todayEarnings.toLocaleString()}</div>
                        <div className="stat-lbl">Today's Earnings</div>
                    </div>
                    <div className="stat-tile">
                        <div className="stat-emoji flex justify-center items-center">
                            <CheckCircle className="w-7 h-7 text-emerald-500" />
                        </div>
                        <div className="stat-value">{completedToday.length}</div>
                        <div className="stat-lbl">Completed Today</div>
                    </div>
                    <div className="stat-tile">
                        <div className="stat-emoji flex justify-center items-center">
                            <Flame className="w-7 h-7 text-orange-500 animate-pulse" />
                        </div>
                        <div className="stat-value">{activeJobs.length}</div>
                        <div className="stat-lbl">Active Jobs</div>
                    </div>
                    <div className="stat-tile">
                        <div className="stat-emoji flex justify-center items-center">
                            <Star className="w-7 h-7 text-yellow-400 fill-yellow-400" />
                        </div>
                        <div className="stat-value">4.8</div>
                        <div className="stat-lbl">Average Rating</div>
                    </div>
                </div>

                {/* Tabs */}
                <div className="flex items-center gap-3">
                    <div className="flex bg-white border border-slate-200 p-1 rounded-2xl gap-1 shadow-sm">
                        {[
                            { key: 'assigned', icon: <Briefcase className="w-4 h-4" />, label: 'My Jobs', count: bookings.length },
                            { key: 'bidding', icon: <TrendingUp className="w-4 h-4" />, label: 'Live Bidding', count: availableBids.length, pulse: availableBids.length > 0 },
                        ].map(tab => (
                            <button
                                key={tab.key}
                                onClick={() => setActiveTab(tab.key as any)}
                                className={`flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-xl transition-all duration-200 cursor-pointer ${activeTab === tab.key ? 'bg-[#1A56FF] text-white shadow-md shadow-blue-500/20' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'
                                    }`}
                            >
                                {tab.icon}
                                {tab.label}
                                <span className={`text-[11px] px-2 py-0.5 rounded-full font-bold ${activeTab === tab.key ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-500'
                                    }`}>
                                    {tab.count}
                                </span>
                                {tab.pulse && <span className="w-2 h-2 rounded-full bg-red-400 animate-pulse" />}
                            </button>
                        ))}
                    </div>

                    {activeTab === 'assigned' && (
                        <select
                            value={sortBy}
                            onChange={(e) => setSortBy(e.target.value as any)}
                            className="ml-auto text-xs font-bold text-slate-600 bg-white border border-slate-200 rounded-xl px-3 py-2 shadow-sm outline-none cursor-pointer"
                        >
                            <option value="DATE_ASC">📅 Earliest First</option>
                            <option value="DATE_DESC">📅 Latest First</option>
                            <option value="PRICE_DESC">💰 Highest Value</option>
                            <option value="PRICE_ASC">💰 Lowest Value</option>
                        </select>
                    )}
                </div>

                {/* Tab Content */}
                <div className="tab-fade">

                    {/* ── BIDDING ── */}
                    {activeTab === 'bidding' && (
                        <div className="space-y-4">
                            {availableBids.length === 0 ? (
                                <div className="glass-card p-12 text-center">
                                    <div className="w-16 h-16 bg-[#EEF3FF] rounded-2xl flex items-center justify-center mx-auto mb-4">
                                        <Clock className="w-8 h-8 text-[#1A56FF]" />
                                    </div>
                                    <p className="font-bold text-slate-700 text-base">No live bids available</p>
                                    <p className="text-slate-400 text-sm mt-1.5">New contracts will appear here in real-time</p>
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                                    {availableBids.map((booking) => {
                                        const lowestBid = booking.bids?.length > 0
                                            ? Math.min(...booking.bids.map((b: any) => b.amount)) : null;
                                        const myBid = booking.bids?.find((b: any) => b.technicianId === technician?.id);
                                        return (
                                            <div key={booking.id} className="job-card animate-fadeIn">
                                                <div className="absolute top-0 left-0 right-0 h-0.5 bg-gradient-to-r from-[#1A56FF] to-[#6B9DFF] rounded-t-2xl" />

                                                <div className="job-header">
                                                    <div className="avatar bg-gradient-to-br from-[#1A56FF] to-[#3B6FFF]">
                                                        {booking.service.name.substring(0, 2).toUpperCase()}
                                                    </div>
                                                    <div className="job-meta">
                                                        <div className="flex justify-between items-start gap-2">
                                                            <div>
                                                                <div className="job-name">{booking.service.name}</div>
                                                                <div className="job-customer">Contract #{booking.bookingNumber}</div>
                                                            </div>
                                                            <div className="text-right flex-shrink-0">
                                                                <div className="text-sm font-bold text-slate-900">₹{booking.totalAmount}</div>
                                                                <div className="text-[10px] text-slate-400">Budget</div>
                                                            </div>
                                                        </div>
                                                        <div className="job-addr">
                                                            <MapPin className="w-3.5 h-3.5 text-[#1A56FF] flex-shrink-0" />
                                                            {booking.serviceAddress}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between">
                                                    <div className="flex items-center gap-1.5 text-xs text-slate-400">
                                                        <Clock className="w-3.5 h-3.5" />
                                                        <span>Closes in</span>
                                                    </div>
                                                    {booking.biddingEndsAt && <CountdownTimer endTime={booking.biddingEndsAt} onExpire={fetchBookings} />}
                                                </div>

                                                {booking.bids?.length > 0 && (
                                                    <div className="mt-3 bg-slate-50 rounded-xl p-3 border border-slate-100">
                                                        <div className="flex justify-between items-center mb-2">
                                                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Bids ({booking.bids.length})</span>
                                                            {lowestBid && <span className="text-xs font-extrabold text-[#1A56FF]">Lowest: ₹{lowestBid}</span>}
                                                        </div>
                                                        <div className="space-y-1 max-h-24 overflow-y-auto">
                                                            {booking.bids.map((b: any) => (
                                                                <div key={b.id} className="flex justify-between items-center text-xs py-0.5">
                                                                    <span className="font-medium text-slate-600 flex items-center gap-1">
                                                                        <span className="w-1.5 h-1.5 rounded-full bg-slate-300 flex-shrink-0" />
                                                                        {b.technician.firstName} {b.technician.lastName || ''}
                                                                        {b.technicianId === technician?.id && <span className="text-[9px] bg-[#EEF3FF] text-[#1A56FF] px-1.5 py-0.5 rounded font-bold">YOU</span>}
                                                                    </span>
                                                                    <span className={`font-bold ${b.amount === lowestBid ? 'text-green-600' : 'text-slate-700'}`}>₹{b.amount} {b.amount === lowestBid && '🏆'}</span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}

                                                <div className="mt-3 flex gap-2">
                                                    <div className="relative flex-1">
                                                        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-bold text-slate-400 pointer-events-none">₹</span>
                                                        <input
                                                            type="number"
                                                            value={bidAmounts[booking.id] || ''}
                                                            onChange={(e) => setBidAmounts(prev => ({ ...prev, [booking.id]: e.target.value }))}
                                                            placeholder={myBid ? `Current: ₹${myBid.amount}` : 'Your bid amount'}
                                                            className="w-full pl-8 pr-3 py-2.5 bg-slate-50 focus:bg-white border-2 border-slate-100 focus:border-[#1A56FF] rounded-xl text-base font-bold text-slate-900 outline-none transition-all placeholder:font-normal placeholder:text-slate-300"
                                                        />
                                                    </div>
                                                    <button
                                                        onClick={() => handlePlaceBid(booking.id)}
                                                        disabled={actionLoading === booking.id}
                                                        className="px-5 py-2.5 bg-[#1A56FF] hover:bg-[#1040CC] text-white font-bold text-sm rounded-xl shadow-md shadow-blue-500/20 transition-all cursor-pointer disabled:opacity-50 flex-shrink-0"
                                                    >
                                                        {actionLoading === booking.id ? <Loader2 className="w-4 h-4 animate-spin" /> : myBid ? 'Update Bid' : 'Place Bid'}
                                                    </button>
                                                </div>

                                                {booking.bids?.length > 0 && (
                                                    <button
                                                        onClick={() => handleFinalizeBidding(booking.id)}
                                                        disabled={actionLoading === booking.id}
                                                        className="w-full mt-2 py-2 border border-dashed border-[#1A56FF]/25 hover:border-[#1A56FF] bg-[#EEF3FF]/50 hover:bg-[#EEF3FF] text-[#1A56FF] font-bold text-xs uppercase tracking-wider rounded-xl transition-all cursor-pointer"
                                                    >
                                                        ⚡ Finalize & Award (Demo)
                                                    </button>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    {/* ── ASSIGNED JOBS ── */}
                    {activeTab === 'assigned' && (
                        <div className="space-y-8">
                            {sortedBookings.length === 0 ? (
                                <div className="glass-card p-12 text-center animate-slideUp">
                                    <div className="w-16 h-16 bg-slate-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
                                        <Briefcase className="w-8 h-8 text-slate-300" />
                                    </div>
                                    <p className="font-bold text-slate-600 text-base">No assignments yet</p>
                                    <p className="text-slate-400 text-sm mt-1.5">Check the Live Bidding tab for available jobs</p>
                                </div>
                            ) : (
                                <>
                                    {/* Row 1: Complete Status (Active & In Progress) */}
                                    <div className="space-y-4 animate-slideUp">
                                        <div className="flex items-center justify-between pb-2 border-b border-slate-200/60">
                                            <div className="flex items-center gap-2.5">
                                                <span className="w-2.5 h-2.5 rounded-full bg-orange-500 animate-pulse" />
                                                <h3 className="text-sm font-black uppercase tracking-wider text-slate-700">Complete Status Jobs ({activeJobsToComplete.length})</h3>
                                            </div>
                                            <span className="text-xs text-slate-400 font-bold">Active & Ready to Complete</span>
                                        </div>
                                        {activeJobsToComplete.length === 0 ? (
                                            <div className="bg-white/50 border border-dashed border-slate-200 rounded-2xl p-6 text-center text-xs font-bold text-slate-400">
                                                No active jobs to complete at the moment
                                            </div>
                                        ) : (
                                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                                                {activeJobsToComplete.map((booking) => renderJobCard(booking))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Row 2: Assigned Status */}
                                    <div className="space-y-4 animate-slideUp">
                                        <div className="flex items-center justify-between pb-2 border-b border-slate-200/60">
                                            <div className="flex items-center gap-2.5">
                                                <span className="w-2.5 h-2.5 rounded-full bg-[#1A56FF] animate-pulse" />
                                                <h3 className="text-sm font-black uppercase tracking-wider text-slate-700">Assigned Orders ({assignedJobs.length})</h3>
                                            </div>
                                            <span className="text-xs text-slate-400 font-bold">New & Awaiting Action</span>
                                        </div>
                                        {assignedJobs.length === 0 ? (
                                            <div className="bg-white/50 border border-dashed border-slate-200 rounded-2xl p-6 text-center text-xs font-bold text-slate-400">
                                                No orders waiting in assigned status
                                            </div>
                                        ) : (
                                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                                                {assignedJobs.map((booking) => renderJobCard(booking))}
                                            </div>
                                        )}
                                    </div>

                                    {/* Row 3: Completed Status */}
                                    <div className="space-y-4 animate-slideUp">
                                        <div className="flex items-center justify-between pb-2 border-b border-slate-200/60">
                                            <div className="flex items-center gap-2.5">
                                                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                                                <h3 className="text-sm font-black uppercase tracking-wider text-slate-700">Completed Orders ({completedJobs.length})</h3>
                                            </div>
                                            <span className="text-xs text-slate-400 font-bold">Finished & Verifications Approved</span>
                                        </div>
                                        {completedJobs.length === 0 ? (
                                            <div className="bg-white/50 border border-dashed border-slate-200 rounded-2xl p-6 text-center text-xs font-bold text-slate-400">
                                                No completed jobs listed yet
                                            </div>
                                        ) : (
                                            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                                                {completedJobs.map((booking) => renderJobCard(booking))}
                                            </div>
                                        )}
                                    </div>
                                </>
                            )}
                        </div>
                    )}
                </div>
            </div>

            {/* ─── Completion Modal ─── */}
            {completionModal && (
                <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-6 z-50 animate-fadeIn"
                    onClick={() => setCompletionModal(null)}>
                    <div className="bg-white rounded-3xl p-8 w-full max-w-md shadow-2xl animate-scaleIn relative"
                        onClick={(e) => e.stopPropagation()}>
                        <button
                            onClick={() => setCompletionModal(null)}
                            className="absolute top-4 right-4 p-2 rounded-xl hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-all cursor-pointer z-10"
                            title="Close"
                        >
                            <X className="w-5 h-5" />
                        </button>

                        {completionModal.step === 'DURATION' && (
                            <div className="text-center">
                                <div className="w-16 h-16 bg-[#EEF3FF] rounded-2xl flex items-center justify-center mx-auto mb-5">
                                    <Clock className="w-8 h-8 text-[#1A56FF]" />
                                </div>
                                <h3 className="text-xl font-extrabold text-slate-900 mb-2">Job Duration</h3>
                                <p className="text-slate-400 text-sm mb-7">How many minutes did this service take?</p>
                                <div className="flex items-center justify-center gap-8 mb-7">
                                    <button onClick={() => setCompletionModal({ ...completionModal, duration: Math.max(15, (completionModal.duration || 60) - 15) })}
                                        className="w-12 h-12 rounded-2xl border-2 border-slate-200 flex items-center justify-center font-bold text-2xl hover:bg-slate-50 cursor-pointer transition-all">−</button>
                                    <span className="text-4xl font-black text-slate-900 tabular-nums">{completionModal.duration}<span className="text-base font-bold text-slate-400 ml-1">min</span></span>
                                    <button onClick={() => setCompletionModal({ ...completionModal, duration: (completionModal.duration || 60) + 15 })}
                                        className="w-12 h-12 rounded-2xl border-2 border-slate-200 flex items-center justify-center font-bold text-2xl hover:bg-slate-50 cursor-pointer transition-all">+</button>
                                </div>
                                <button onClick={() => setCompletionModal({ ...completionModal, step: 'DETAILS' })}
                                    className="w-full py-3.5 bg-[#1A56FF] text-white font-bold text-sm rounded-2xl cursor-pointer hover:bg-[#1040CC] transition-all shadow-lg shadow-blue-500/20">Continue →</button>
                            </div>
                        )}

                        {completionModal.step === 'DETAILS' && (
                            <div>
                                <div className="w-16 h-16 bg-amber-50 rounded-2xl flex items-center justify-center mx-auto mb-5 text-3xl">📝</div>
                                <h3 className="text-xl font-extrabold text-slate-900 mb-2 text-center">Work Summary</h3>
                                <p className="text-slate-400 text-sm mb-5 text-center">Describe the work completed</p>
                                <textarea value={completionModal.completedDetails || ''} rows={4}
                                    onChange={(e) => setCompletionModal({ ...completionModal, completedDetails: e.target.value })}
                                    placeholder="e.g. Replaced capacitor, tested motor, cleaned filters…"
                                    className="w-full border-2 border-slate-100 focus:border-[#1A56FF] rounded-2xl p-4 mb-5 text-base font-semibold text-slate-900 outline-none transition-all placeholder:font-normal placeholder:text-slate-300 resize-none" />
                                <div className="flex gap-3">
                                    <button onClick={() => setCompletionModal({ ...completionModal, step: 'DURATION' })}
                                        className="flex-1 py-3 bg-slate-100 text-slate-500 rounded-xl font-bold text-sm cursor-pointer hover:bg-slate-200 transition-all">Back</button>
                                    <button onClick={() => { if (!completionModal.completedDetails?.trim()) { showAlert({ title: 'Input Required', message: 'Enter work details', type: 'warning' }); return; } setCompletionModal({ ...completionModal, step: 'PAYMENT' }); }}
                                        className="flex-[2] py-3 bg-[#1A56FF] text-white rounded-xl font-bold text-sm cursor-pointer hover:bg-[#1040CC] transition-all">Next →</button>
                                </div>
                            </div>
                        )}

                        {completionModal.step === 'PAYMENT' && (
                            <div>
                                <div className="w-16 h-16 bg-[#EEF3FF] rounded-2xl flex items-center justify-center mx-auto mb-5">
                                    <CreditCard className="w-8 h-8 text-[#1A56FF]" />
                                </div>
                                <h3 className="text-xl font-extrabold text-slate-900 mb-2 text-center">Collect Payment</h3>
                                <p className="text-slate-400 text-sm mb-6 text-center">Confirm payment with customer</p>

                                <div className="mb-5">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">Payment Method</label>
                                    <div className="flex gap-2">
                                        {['CASH', 'UPI', 'ONLINE'].map((mode) => (
                                            <label key={mode} className={`flex-1 flex flex-col items-center p-3 rounded-2xl border-2 cursor-pointer transition-all ${completionModal.paymentMode === mode ? 'border-[#1A56FF] bg-[#EEF3FF]' : 'border-slate-100 bg-slate-50 hover:border-slate-200'}`}>
                                                <input type="radio" name="paymentMode" checked={completionModal.paymentMode === mode}
                                                    onChange={() => setCompletionModal({ ...completionModal, paymentMode: mode as any })} className="sr-only" />
                                                <span className="text-xl mb-1">{mode === 'CASH' ? '💵' : mode === 'UPI' ? '📱' : '💳'}</span>
                                                <span className="text-xs font-bold text-slate-800">{mode}</span>
                                            </label>
                                        ))}
                                    </div>
                                </div>

                                <div className="mb-6">
                                    <label className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">Amount (₹)</label>
                                    <div className="relative">
                                        <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-slate-400 text-base pointer-events-none">₹</span>
                                        <input type="number" value={completionModal.amountPaid || ''}
                                            onChange={(e) => setCompletionModal({ ...completionModal, amountPaid: e.target.value })}
                                            className="w-full pl-9 pr-4 py-3 bg-slate-50 focus:bg-white border-2 border-slate-100 focus:border-[#1A56FF] rounded-2xl text-base font-bold text-slate-900 outline-none transition-all" />
                                    </div>
                                </div>

                                <div className="flex gap-3">
                                    <button onClick={() => setCompletionModal({ ...completionModal, step: 'DETAILS' })}
                                        className="flex-1 py-3 bg-slate-100 text-slate-500 rounded-xl font-bold text-sm cursor-pointer">Back</button>
                                    <button onClick={handlePaymentSubmit} disabled={actionLoading !== null}
                                        className="flex-[2] py-3 bg-[#1A56FF] text-white rounded-xl font-bold text-sm cursor-pointer disabled:opacity-60 flex items-center justify-center gap-2">
                                        {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Confirm Payment'}
                                    </button>
                                </div>
                            </div>
                        )}

                        {completionModal.step === 'OTP' && (
                            <div className="text-center">
                                <div className="w-16 h-16 bg-emerald-50 rounded-2xl flex items-center justify-center mx-auto mb-5">
                                    <CheckCircle className="w-8 h-8 text-emerald-500" />
                                </div>
                                <h3 className="text-xl font-extrabold text-slate-900 mb-2">Verify Completion</h3>
                                <p className="text-slate-400 text-sm mb-5">Enter the OTP the customer received</p>
                                {completionModal.serverOtp && (
                                    <div className="bg-emerald-50 border border-emerald-200/50 rounded-2xl p-4 mb-5">
                                        <p className="text-[10px] text-emerald-600 font-bold uppercase tracking-wider mb-2">Customer OTP</p>
                                        <p className="text-4xl font-black text-emerald-700 tracking-[0.5em]">{completionModal.serverOtp}</p>
                                    </div>
                                )}
                                <input type="text" maxLength={6} value={completionModal.otp || ''}
                                    onChange={(e) => setCompletionModal({ ...completionModal, otp: e.target.value.replace(/\D/g, '') })}
                                    placeholder="6-digit OTP"
                                    className="w-full text-center text-3xl font-black tracking-[0.5em] border-2 border-slate-100 focus:border-[#1A56FF] rounded-2xl py-4 mb-6 focus:outline-none transition-all text-slate-900" />
                                <div className="flex gap-3">
                                    <button onClick={() => setCompletionModal(null)}
                                        className="flex-1 py-3 bg-slate-50 text-slate-500 rounded-xl font-bold text-sm cursor-pointer">Cancel</button>
                                    <button onClick={handleOtpVerify} disabled={(completionModal.otp || '').length !== 6 || actionLoading !== null}
                                        className="flex-[2] py-3 bg-[#1A56FF] text-white rounded-xl font-bold text-sm cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2">
                                        {actionLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : '✓ Verify & Complete'}
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* ─── Booking Detail Drawer ─── */}
            {selectedBooking && (() => {
                const booking = bookings.find(b => b.id === selectedBooking.id) || selectedBooking;
                return (
                    <div className="fixed inset-0 bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-6 z-50 animate-fadeIn"
                        onClick={() => setSelectedBooking(null)}>
                        <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl animate-scaleIn overflow-y-auto max-h-[90vh]"
                            onClick={(e) => e.stopPropagation()}>
                            <div className="p-7">
                                <div className="flex items-start justify-between mb-5">
                                    <div>
                                        <div className="flex items-center gap-2 mb-2">
                                            <StatusPill status={booking.status} />
                                            <span className="text-[10px] text-slate-300 font-bold">#{booking.bookingNumber}</span>
                                        </div>
                                        <h3 className="text-2xl font-extrabold text-slate-900">{booking.service.name}</h3>
                                    </div>
                                    <button onClick={() => setSelectedBooking(null)} className="p-2 rounded-xl hover:bg-slate-100 text-slate-400 cursor-pointer ml-3 flex-shrink-0">
                                        <X className="w-5 h-5" />
                                    </button>
                                </div>

                                <div className="space-y-3">
                                    <div className="bg-slate-50 rounded-2xl p-4 flex items-center justify-between border border-slate-100">
                                        <div className="flex items-center gap-3">
                                            <div className="w-11 h-11 bg-[#EEF3FF] rounded-xl flex items-center justify-center">
                                                <User className="w-5 h-5 text-[#1A56FF]" />
                                            </div>
                                            <div>
                                                <p className="font-bold text-slate-900">{booking.customer.firstName} {booking.customer.lastName || ''}</p>
                                                <p className="text-xs text-slate-400 font-medium">Customer</p>
                                            </div>
                                        </div>
                                        <a href={`tel:${booking.customer.phone}`} className="bg-[#1A56FF] text-white p-3 rounded-xl hover:bg-[#1040CC] transition-all shadow-md shadow-blue-500/20">
                                            <Phone className="w-4 h-4" />
                                        </a>
                                    </div>

                                    <div className="grid grid-cols-2 gap-3">
                                        <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100">
                                            <div className="flex items-center gap-2 mb-2"><Clock className="w-4 h-4 text-orange-400" /><span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Scheduled</span></div>
                                            <p className="font-bold text-slate-800 text-sm">{new Date(booking.scheduledDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</p>
                                            <p className="text-xs text-slate-500 font-medium mt-0.5">{booking.scheduledTime}</p>
                                        </div>
                                        <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100">
                                            <div className="flex items-center gap-2 mb-2"><span className="text-lg">💰</span><span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Value</span></div>
                                            <p className="font-extrabold text-slate-900 text-xl">₹{booking.totalAmount.toLocaleString()}</p>
                                            <p className="text-xs text-slate-400 font-medium mt-0.5">Total payout</p>
                                        </div>
                                    </div>

                                    <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 flex items-start justify-between gap-3">
                                        <div className="flex gap-2.5">
                                            <MapPin className="w-5 h-5 text-emerald-500 mt-0.5 flex-shrink-0" />
                                            <p className="text-sm font-semibold text-slate-700 leading-relaxed">{booking.serviceAddress}</p>
                                        </div>
                                        <a href={`https://maps.google.com/?q=${encodeURIComponent(booking.serviceAddress)}`} target="_blank" rel="noopener noreferrer"
                                            className="bg-emerald-500 text-white p-2.5 rounded-xl hover:bg-emerald-600 transition-all shadow-md shadow-emerald-500/20 flex-shrink-0">
                                            <MapPin className="w-4 h-4" />
                                        </a>
                                    </div>

                                    {booking.addons && booking.addons.filter((a: any) => a.status === 'APPROVED').length > 0 && (
                                        <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100">
                                            <p className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-2">Approved Add-ons / Extensions</p>
                                            <div className="space-y-1.5">
                                                {booking.addons.filter((a: any) => a.status === 'APPROVED').map((addon: any) => (
                                                    <div key={addon.id} className="flex justify-between items-center text-xs font-bold text-slate-700 bg-white rounded-xl px-3 py-2 border border-slate-100/50">
                                                        <span className="flex items-center gap-1.5">
                                                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 flex-shrink-0" />
                                                            {addon.addon?.name || 'Extension/Addon'}
                                                        </span>
                                                        <span className="text-[#1A56FF] font-extrabold">₹{addon.price * addon.quantity}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    {booking.status === 'COMPLETED' && (
                                        <div className="bg-emerald-50 border border-emerald-200/40 rounded-2xl p-4">
                                            <p className="text-xs font-extrabold text-emerald-700 uppercase tracking-wider mb-2">✅ Job Completed</p>
                                            {booking.actualDuration && <p className="text-sm text-slate-600 mb-2"><span className="font-semibold text-slate-400">Duration:</span> {booking.actualDuration} min</p>}
                                            {booking.technicianNotes && <p className="text-sm text-slate-700 italic bg-white rounded-xl p-3 border border-emerald-100/50">"{booking.technicianNotes}"</p>}
                                        </div>
                                    )}

                                    {booking.status === 'CANCELLED' && (
                                        <div className="bg-red-50 border border-red-200/40 rounded-2xl p-4">
                                            <p className="text-xs font-extrabold text-red-700 uppercase tracking-wider mb-1">❌ Cancelled</p>
                                            <p className="text-sm text-red-800 italic">{booking.cancellationReason || 'Cancelled by customer'}</p>
                                        </div>
                                    )}
                                </div>

                                {booking.status !== 'COMPLETED' && booking.status !== 'CANCELLED' && (
                                    <div className="mt-5">
                                        {!isBookedTimePassed(booking) ? (
                                            <button disabled className="w-full bg-slate-100 text-slate-400 py-2.5 rounded-2xl font-bold cursor-not-allowed text-sm border border-slate-200 flex flex-col items-center justify-center gap-0.5 leading-normal">
                                                <span className="block">🔒 Locked · Scheduled {booking.scheduledTime}</span>
                                                <span className="block text-xs opacity-80 font-medium">{new Date(booking.scheduledDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                                            </button>
                                        ) : (
                                            <button
                                                onClick={() => { handleCompleteStart(booking.id); setSelectedBooking(null); }}
                                                className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-600 text-white rounded-2xl font-bold text-sm shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2 cursor-pointer transition-all"
                                            >
                                                <CheckCircle className="w-5 h-5" />
                                                Proceed to Complete
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* ── CANCEL ORDER MODAL ─────────────────────────────────────── */}
            {cancelModal && (
                <div
                    className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
                    style={{ background: 'rgba(15, 20, 40, 0.65)', backdropFilter: 'blur(6px)' }}
                    onClick={(e) => { if (e.target === e.currentTarget && !cancelLoading) setCancelModal(null); }}
                >
                    <div className="bg-white rounded-3xl w-full max-w-md shadow-2xl overflow-hidden animate-slideUp">
                        {/* Modal Header */}
                        <div className="bg-gradient-to-r from-red-500 to-rose-600 p-5 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-white/20 rounded-2xl flex items-center justify-center">
                                    <AlertTriangle className="w-5 h-5 text-white" />
                                </div>
                                <div>
                                    <p className="text-white font-bold text-base">Cancel Order</p>
                                    <p className="text-white/70 text-xs mt-0.5">#{cancelModal.bookingNumber}</p>
                                </div>
                            </div>
                            {!cancelLoading && (
                                <button
                                    onClick={() => setCancelModal(null)}
                                    className="w-8 h-8 bg-white/20 hover:bg-white/30 rounded-xl flex items-center justify-center transition-all cursor-pointer"
                                >
                                    <X className="w-4 h-4 text-white" />
                                </button>
                            )}
                        </div>

                        <div className="p-5 space-y-4">
                            {/* Warning notice */}
                            <div className="bg-amber-50 border border-amber-200/60 rounded-2xl p-4 flex gap-3">
                                <span className="text-2xl flex-shrink-0">⚠️</span>
                                <div>
                                    <p className="text-amber-800 font-bold text-sm">Are you sure you want to cancel?</p>
                                    <p className="text-amber-700 text-xs mt-1 leading-relaxed">
                                        The booking will be automatically forwarded to the next available technician
                                        at the <strong>same original price</strong>. This action will affect your reliability score.
                                    </p>
                                </div>
                            </div>

                            {/* Reason Type Grid */}
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                                    Reason for Cancellation *
                                </label>
                                <div className="grid grid-cols-2 gap-2">
                                    {(Object.keys(CANCEL_REASON_LABELS) as TechnicianCancelReason[]).map((reason) => {
                                        const parts = CANCEL_REASON_LABELS[reason].split(' ');
                                        const emoji = parts[0];
                                        const label = parts.slice(1).join(' ');
                                        return (
                                            <button
                                                key={reason}
                                                onClick={() => setCancelModal(prev => prev ? { ...prev, reasonType: reason } : null)}
                                                className={`flex items-center gap-2 px-3 py-2.5 rounded-xl text-xs font-bold text-left transition-all border cursor-pointer ${
                                                    cancelModal.reasonType === reason
                                                        ? 'bg-red-50 border-red-300 text-red-700 shadow-sm'
                                                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                                                }`}
                                            >
                                                <span className="text-base flex-shrink-0">{emoji}</span>
                                                <span className="truncate">{label}</span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Optional Note */}
                            <div>
                                <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                                    Additional Note <span className="font-normal normal-case text-slate-400">(optional)</span>
                                </label>
                                <textarea
                                    value={cancelModal.note}
                                    onChange={(e) => setCancelModal(prev => prev ? { ...prev, note: e.target.value } : null)}
                                    placeholder="E.g. Bike puncture, family emergency..."
                                    maxLength={500}
                                    rows={3}
                                    className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-sm text-slate-700 placeholder-slate-400 resize-none outline-none focus:ring-2 focus:ring-red-300 focus:border-red-300 transition-all font-medium"
                                />
                                <p className="text-[10px] text-slate-400 text-right mt-1">{cancelModal.note.length}/500</p>
                            </div>

                            {/* Action Buttons */}
                            <div className="flex gap-3">
                                <button
                                    onClick={() => setCancelModal(null)}
                                    disabled={cancelLoading}
                                    className="flex-1 py-3 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-2xl font-bold text-sm transition-all cursor-pointer disabled:opacity-60"
                                >
                                    Keep Order
                                </button>
                                <button
                                    id="confirm-cancel-order-btn"
                                    onClick={handleTechnicianCancel}
                                    disabled={cancelLoading}
                                    className="flex-1 py-3 bg-gradient-to-r from-red-500 to-rose-600 hover:from-red-600 hover:to-rose-700 text-white rounded-2xl font-bold text-sm shadow-lg shadow-red-500/25 flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                                >
                                    {cancelLoading ? (
                                        <><Loader2 className="w-4 h-4 animate-spin" /> Cancelling…</>
                                    ) : (
                                        <><AlertTriangle className="w-4 h-4" /> Confirm Cancel</>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {activeOffer && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-md animate-fadeIn">
                    <div className="relative w-full max-w-md mx-4 overflow-hidden rounded-3xl bg-white/95 border border-white/20 p-6 shadow-2xl backdrop-blur-xl transition-all duration-300 transform scale-100">
                        <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-orange-500 via-rose-500 to-amber-500 animate-pulse" />
                        
                        <div className="flex justify-between items-start mb-4">
                            <div>
                                <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-black bg-orange-100 text-orange-700 animate-bounce">
                                    🔥 Urgent Offer
                                </span>
                                <h3 className="text-2xl font-black text-slate-900 mt-2">New Booking Request</h3>
                            </div>
                            <button 
                                onClick={() => handleDeclineOffer(activeOffer.bookingId)}
                                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        
                        <div className="bg-slate-50/80 border border-slate-100 p-4 rounded-2xl mb-6 text-slate-800">
                            <div className="flex justify-between items-center mb-3">
                                <span className="text-sm font-semibold text-slate-500">Service Type</span>
                                <span className="text-base font-bold text-slate-950">{activeOffer.booking?.service?.name}</span>
                            </div>
                            <div className="flex justify-between items-center mb-3">
                                <span className="text-sm font-semibold text-slate-500">Est. Budget</span>
                                <span className="text-lg font-black text-[#1A56FF]">₹{activeOffer.booking?.totalAmount?.toLocaleString()}</span>
                            </div>
                            <div className="flex justify-between items-center">
                                <span className="text-sm font-semibold text-slate-500">Distance</span>
                                <span className="text-base font-bold text-slate-950">
                                    📍 {activeOffer.booking?.distance != null ? `${Number(activeOffer.booking.distance).toFixed(1)} km away` : 'Within radius'}
                                </span>
                            </div>
                        </div>

                        <div className="flex flex-col items-center justify-center p-4 bg-orange-50/60 border border-orange-100/60 rounded-2xl mb-6">
                            <span className="text-xs font-bold text-orange-600 uppercase tracking-widest mb-1">Time Left to Claim</span>
                            <CountdownTimer 
                                endTime={activeOffer.expiresAt} 
                                onExpire={() => {
                                    setPendingOffers(prev => prev.filter(o => o.bookingId !== activeOffer.bookingId));
                                }} 
                            />
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <button
                                onClick={() => handleDeclineOffer(activeOffer.bookingId)}
                                className="w-full py-3.5 px-4 rounded-2xl border border-slate-200 text-slate-700 font-bold text-sm hover:bg-slate-50 active:bg-slate-100 transition-all cursor-pointer text-center"
                            >
                                Decline
                            </button>
                            <button
                                onClick={() => handleClaimOffer(activeOffer.bookingId)}
                                disabled={claimingId === activeOffer.bookingId}
                                className="w-full py-3.5 px-4 rounded-2xl bg-gradient-to-r from-orange-500 to-rose-500 text-white font-black text-sm hover:from-orange-600 hover:to-rose-600 active:scale-[0.98] shadow-lg shadow-orange-500/20 disabled:opacity-50 transition-all cursor-pointer flex items-center justify-center gap-2"
                            >
                                {claimingId === activeOffer.bookingId ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        Claiming...
                                    </>
                                ) : (
                                    'Claim Job'
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ── TOAST NOTIFICATION ─────────────────────────────────────── */}

            {toast && (
                <div
                    className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] flex items-center gap-3 px-5 py-3.5 rounded-2xl shadow-2xl text-sm font-bold max-w-sm w-full mx-4 animate-slideUp transition-all ${
                        toast.type === 'success'
                            ? 'bg-emerald-600 text-white'
                            : toast.type === 'error'
                            ? 'bg-red-600 text-white'
                            : 'bg-slate-800 text-white'
                    }`}
                >
                    <span className="text-base flex-shrink-0">
                        {toast.type === 'success' ? '✅' : toast.type === 'error' ? '🚨' : 'ℹ️'}
                    </span>
                    <span className="flex-1 leading-snug">{toast.message}</span>
                    <button
                        onClick={() => setToast(null)}
                        className="ml-2 opacity-70 hover:opacity-100 transition-opacity cursor-pointer flex-shrink-0"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>
            )}

        </Layout>
    );
}
