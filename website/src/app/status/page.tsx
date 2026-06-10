'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import {
    ArrowLeft, Search, Calendar, MapPin, Clock, CheckCircle,
    User, XCircle, AlertCircle, Loader2, Wifi, WifiOff, Activity
} from 'lucide-react'
import api from '../../api/client'
import { useTenantUrl } from '../../hooks/useTenantUrl'
import { useAlert } from '@/hooks/useAlert'
import { useBookingStore } from '@/store/useBookingStore'
import { useCustomerAuth } from '@/hooks/useCustomerAuth'

const API_BASE = process.env.NEXT_PUBLIC_API_URL?.replace('/api/v1', '') || 'http://localhost:3000'

const resolveImageUrl = (url: string) => {
    if (!url) return ''
    if (url.startsWith('http')) return url
    return `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`
}

const MILESTONES = [
    { label: 'Booking Accepted',     icon: '✅', pct: 0   },
    { label: 'Travelling',           icon: '🚗', pct: 0   },
    { label: 'Reached Location',     icon: '📍', pct: 0   },
    { label: 'Inspection Started',   icon: '🔍', pct: 0   },
    { label: 'Inspection Completed', icon: '📋', pct: 0   },
    { label: 'Work Started',         icon: '🔧', pct: 0   },
    { label: '25% Completed',        icon: '⚡', pct: 25  },
    { label: '50% Completed',        icon: '🔄', pct: 50  },
    { label: '75% Completed',        icon: '🚀', pct: 75  },
    { label: 'Completed',            icon: '🏆', pct: 100 },
]

function formatTime(date: string | Date) {
    return new Date(date).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })
}

function getBookingStatusQuote(pct: number, status: string, subStatus?: string, hasTechnician?: boolean) {
    if (status === 'COMPLETED' || pct >= 100) {
        return { text: 'Service Completed! 🎉', colorClass: 'text-white' }
    }
    if (status === 'CANCELLED') {
        return { text: 'Booking Cancelled ✕', colorClass: 'text-white' }
    }
    if (pct >= 80 || subStatus === '75% Completed') {
        return { text: 'Almost done! ⚡', colorClass: 'text-white' }
    }
    if (pct >= 50) {
        return { text: 'Work in progress... 🔧', colorClass: 'text-white' }
    }
    if (pct >= 20 || subStatus === 'Reached Location' || subStatus === 'Inspection Started' || subStatus === 'Inspection Completed') {
        return { text: 'Technician is on site 📍', colorClass: 'text-white' }
    }
    if (pct > 0 || subStatus === 'Travelling') {
        return { text: 'Technician is on the way! 🚗', colorClass: 'text-white' }
    }
    
    // pct === 0
    if (hasTechnician) {
        return { text: 'Technician assigned! 🤝', colorClass: 'text-white' }
    }
    return { text: 'Awaiting technician assignment... ⏳', colorClass: 'text-white/90' }
}

function ETADisplay({ 
    minutes, 
    progressPct = 0, 
    status = '', 
    subStatus = '',
    hasTechnician = false
}: { 
    minutes: number | null | undefined;
    progressPct?: number;
    status?: string;
    subStatus?: string;
    hasTechnician?: boolean;
}) {
    const [tick, setTick] = useState(0)
    useEffect(() => {
        const t = setInterval(() => setTick(v => v + 1), 60000)
        return () => clearInterval(t)
    }, [])

    if (minutes === null || minutes === undefined || minutes <= 0) {
        const quote = getBookingStatusQuote(progressPct, status, subStatus, hasTechnician)
        return <span className={`${quote.colorClass} font-black text-xl md:text-2xl transition-all duration-300`}>{quote.text}</span>
    }
    if (minutes >= 60) {
        const h = Math.floor(minutes / 60), m = minutes % 60
        return <span className="font-black text-2xl text-white">{h}h {m}m</span>
    }
    return <span className="font-black text-3xl text-white">{minutes} <span className="text-base font-semibold opacity-80">min left</span></span>
}

export default function BookingStatusPage() {
    const { showAlert, showConfirm } = useAlert()
    const url = useTenantUrl()
    const { activeBookingId, setActiveBooking } = useBookingStore()
    const { isAuthenticated } = useCustomerAuth()

    const [bookingId, setBookingId] = useState('')
    const [booking, setBooking] = useState<any>(null)
    const [loading, setLoading] = useState(false)
    const [error, setError] = useState('')
    const [liveConnected, setLiveConnected] = useState(false)
    const [lastUpdated, setLastUpdated] = useState<Date | null>(null)
    const [showRescheduleModal, setShowRescheduleModal] = useState(false)
    const [rescheduleDate, setRescheduleDate] = useState('')
    const [rescheduleTime, setRescheduleTime] = useState('')
    const [rescheduling, setRescheduling] = useState(false)
    const [rescheduleError, setRescheduleError] = useState('')
    const [slots, setSlots] = useState<Array<{ time: string; state: 'FREE' | 'ALLOCATED' | 'UNAVAILABLE' }>>([])
    const [slotsError, setSlotsError] = useState('')
    const [loadingSlots, setLoadingSlots] = useState(false)
    const pollingRef = useRef<NodeJS.Timeout | null>(null)
    const bookingIdRef = useRef('')

    // Fetch user's bookings to choose from if activeBookingId is not set
    const [customerBookings, setCustomerBookings] = useState<any[]>([])
    const [loadingCustomerBookings, setLoadingCustomerBookings] = useState(false)

    const fetchCustomerActiveBookings = async () => {
        try {
            setLoadingCustomerBookings(true)
            const response = await api.get('/customer/bookings')
            if (response.data.success) {
                setCustomerBookings(response.data.data || [])
            }
        } catch (error) {
            console.error('Failed to fetch customer bookings for status check:', error)
        } finally {
            setLoadingCustomerBookings(false)
        }
    }

    useEffect(() => {
        if (isAuthenticated && !booking && !activeBookingId) {
            fetchCustomerActiveBookings()
        }
    }, [isAuthenticated, booking, activeBookingId])

    // Pass bookingId explicitly to avoid stale closure bug
    const fetchSlots = async (bookingId: string, dateStr: string) => {
        if (!bookingId || !dateStr) return
        try {
            setLoadingSlots(true)
            setSlotsError('')
            setSlots([])
            const response = await api.get(`/public/bookings/${bookingId}/technician-slots?date=${dateStr}`)
            if (response.data.success) {
                setSlots(response.data.data || [])
            } else {
                setSlotsError(response.data.error || 'Could not load time slots.')
            }
        } catch (err: any) {
            console.error('Failed to fetch technician slots:', err)
            setSlotsError(err.response?.data?.error || 'Failed to load slots. Please try again.')
        } finally {
            setLoadingSlots(false)
        }
    }

    useEffect(() => {
        if (showRescheduleModal && booking?.id && rescheduleDate) {
            fetchSlots(booking.id, rescheduleDate)
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rescheduleDate, showRescheduleModal, booking?.id])

    const isActive = (b: any) =>
        b && !['COMPLETED', 'CANCELLED'].includes(b.status)

    const fetchBooking = async (id: string, silent = false) => {
        if (!silent) { setLoading(true); setError('') }
        try {
            const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api/v1'
            const res = await fetch(`${apiUrl}/public/bookings/${id}/status`)
            if (!res.ok) {
                if (!silent) setError(res.status === 404 ? 'Booking not found.' : 'Error fetching booking.')
                return
            }
            const data = await res.json()
            if (data.success && data.data) {
                setBooking(data.data)
                setActiveBooking(data.data.id) // Save to Zustand store
                setLastUpdated(new Date())
                setLiveConnected(true)
                if (!silent) setError('')
            } else {
                if (!silent) setError('Booking not found.')
            }
        } catch {
            setLiveConnected(false)
            if (!silent) setError('Connection error.')
        } finally {
            if (!silent) setLoading(false)
        }
    }

    // Start/stop live polling
    useEffect(() => {
        if (booking && isActive(booking)) {
            bookingIdRef.current = booking.id
            pollingRef.current = setInterval(() => {
                fetchBooking(bookingIdRef.current, true)
            }, 15000)
        } else {
            if (pollingRef.current) clearInterval(pollingRef.current)
        }
        return () => { if (pollingRef.current) clearInterval(pollingRef.current) }
    }, [booking?.id, booking?.status])

    useEffect(() => {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search)
            const id = params.get('id')
            if (id) {
                window.history.replaceState({}, '', '/status')
                setBookingId(id)
                fetchBooking(id)
            } else if (activeBookingId) {
                setBookingId(activeBookingId)
                fetchBooking(activeBookingId)
            }
        }
    }, [activeBookingId])

    const handleSearch = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!bookingId.trim()) return
        await fetchBooking(bookingId)
    }

    const handleCancel = async () => {
        if (!booking) return
        const now = new Date()
        const yyyymmdd = new Date(booking.scheduledDate).toISOString().split('T')[0]
        const sched = new Date(`${yyyymmdd}T${booking.scheduledTime}:00+05:30`)
        const hoursDiff = (sched.getTime() - now.getTime()) / 3600000
        const willHavePenalty = hoursDiff < 12
        const msg = willHavePenalty
            ? 'Cancelling within 12 hours adds a penalty to your next booking.\n\nProceed?'
            : 'Cancel this booking?'
        
        showConfirm({
            title: 'Cancel Booking',
            message: msg,
            type: 'warning',
            confirmLabel: 'Yes, Cancel',
            cancelLabel: 'No, Keep',
            onConfirm: async () => {
                try {
                    setLoading(true)
                    const res = await api.delete(`/public/bookings/${booking.id}/cancel`)
                    if (res.data.success) {
                        showAlert({
                            title: 'Cancelled',
                            message: res.data.penaltyApplied ? 'Cancelled. Penalty applied to next booking.' : 'Booking cancelled.',
                            type: 'success'
                        })
                        await fetchBooking(booking.id)
                    }
                } catch (err: any) {
                    showAlert({
                        title: 'Error',
                        message: err.response?.data?.error || 'Failed to cancel.',
                        type: 'error'
                    })
                } finally { setLoading(false) }
            }
        })
    }

    const handleReschedule = async (e: React.FormEvent) => {
        e.preventDefault()
        if (!booking || !rescheduleDate || !rescheduleTime) return
        setRescheduleError('')
        try {
            setRescheduling(true)
            const res = await api.patch(`/public/bookings/${booking.id}/reschedule`, {
                scheduledDate: rescheduleDate, scheduledTime: rescheduleTime
            })
            if (res.data.success) {
                setShowRescheduleModal(false)
                await fetchBooking(booking.id)
            }
        } catch (err: any) {
            const apiError: string = err.response?.data?.error || 'Failed to reschedule.'
            // Detect scheduling conflict errors and show a friendly guided message
            const isConflict = apiError.toLowerCase().includes('conflict') ||
                apiError.toLowerCase().includes('booking at') ||
                apiError.toLowerCase().includes('reserved until')
            if (isConflict) {
                setRescheduleError(
                    `⚠️ ${apiError}\n\nTry another Date and Time.\nIf not possible, contact customer service.`
                )
            } else {
                setRescheduleError(apiError)
            }
        } finally { setRescheduling(false) }
    }

    const progressPct: number = booking?.progressPercent ?? 0
    const currentMilestoneIdx = booking?.subStatus
        ? MILESTONES.findIndex(m => m.label === booking.subStatus)
        : -1

    // Build timeline from events (only milestone/status events)
    const timelineEvents = (booking?.events ?? []).filter((e: any) =>
        e.description && e.description.length > 0
    )

    const getProgressGradient = (pct: number, status: string) => {
        if (status === 'CANCELLED') return 'from-rose-500 to-red-700'
        if (status === 'COMPLETED' || pct >= 100) return 'from-emerald-600 to-teal-900'
        
        // Transition from light (gold-amber) to dark slate based on progress percentage
        if (pct === 0) {
            return 'from-amber-400 to-amber-500' // Light gold-amber
        }
        if (pct <= 20) {
            return 'from-orange-500 to-amber-600' // Warm orange
        }
        if (pct <= 40) {
            return 'from-blue-500 to-indigo-600' // Saturated indigo
        }
        if (pct <= 65) {
            return 'from-indigo-600 to-violet-800' // Rich dark purple/violet
        }
        return 'from-slate-800 to-slate-950' // Deep dark charcoal/slate
    }

    return (
        <div className="min-h-screen bg-gray-50">
            {/* Header */}
            <header className="bg-white shadow-sm sticky top-0 z-20">
                <div className="max-w-3xl mx-auto px-4 py-3 flex justify-between items-center">
                    <Link href={booking ? url('bookings') : url()} className="flex items-center gap-2 text-gray-600 hover:text-indigo-600 font-semibold text-sm transition-colors">
                        <ArrowLeft className="w-4 h-4" />
                        {booking ? 'Back to Bookings' : 'Back to Home'}
                    </Link>
                    <div className="flex items-center gap-2">
                        <span className="font-black text-gray-900">
                            {booking?.tenant?.name ? booking.tenant.name : 'Service Portal'}
                        </span>
                    </div>
                    {booking && isActive(booking) && (
                        <div className={`flex items-center gap-1.5 text-xs font-bold px-2.5 py-1 rounded-full ${liveConnected ? 'text-green-600 bg-green-50' : 'text-gray-400 bg-gray-100'}`}>
                            {liveConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                            {liveConnected ? 'Live' : 'Offline'}
                        </div>
                    )}
                </div>
            </header>

            <div className="max-w-3xl mx-auto px-4 py-8">

                {/* Search form (when no booking loaded) */}
                {!booking && (
                    <div className="mb-8 space-y-6">
                        <div className="text-center mb-8">
                            <div className="w-16 h-16 bg-indigo-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                                <Activity className="w-8 h-8 text-indigo-600" />
                            </div>
                            <h1 className="text-3xl font-black text-gray-900 mb-2">Track Your Service</h1>
                            <p className="text-gray-500">Enter your booking ID or number for real-time progress updates</p>
                        </div>
                        <div className="bg-white rounded-2xl shadow-lg p-6">
                            <form onSubmit={handleSearch} className="flex gap-3">
                                <input
                                    type="text"
                                    value={bookingId}
                                    onChange={e => setBookingId(e.target.value)}
                                    placeholder="Booking ID or number (e.g. BK-10025)..."
                                    className="flex-1 px-4 py-3 border-2 border-gray-100 focus:border-indigo-500 rounded-xl outline-none font-semibold text-gray-900 transition-all"
                                />
                                <button
                                    type="submit"
                                    disabled={loading || !bookingId.trim()}
                                    className="bg-indigo-600 hover:bg-indigo-700 text-white px-6 py-3 rounded-xl font-bold flex items-center gap-2 transition-all disabled:opacity-50 shadow-lg shadow-indigo-200"
                                >
                                    {loading ? <Loader2 className="w-5 h-5 animate-spin" /> : <><Search className="w-4 h-4" />Track</>}
                                </button>
                            </form>
                            {error && <p className="text-red-500 mt-3 text-sm font-semibold">{error}</p>}
                        </div>

                        {/* Customer Bookings Quick Select */}
                        {isAuthenticated && customerBookings.length > 0 && (
                            <div className="bg-white rounded-2xl shadow-lg p-6 space-y-4">
                                <h3 className="text-lg font-bold text-gray-900 border-b border-gray-100 pb-2">Your Active Bookings</h3>
                                {loadingCustomerBookings ? (
                                    <div className="flex justify-center py-4">
                                        <Loader2 className="w-6 h-6 text-[#6C63FF] animate-spin" />
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 gap-3 max-h-60 overflow-y-auto pr-1">
                                        {customerBookings
                                            .filter(b => ['PENDING', 'ASSIGNED', 'CONFIRMED', 'TECHNICIAN_REACHED', 'IN_PROGRESS'].includes(b.status))
                                            .map((b) => (
                                                <button
                                                    key={b.id}
                                                    type="button"
                                                    onClick={() => {
                                                        setBookingId(b.bookingNumber || b.id)
                                                        fetchBooking(b.bookingNumber || b.id)
                                                    }}
                                                    className="w-full text-left p-4 border border-gray-100 hover:border-[#6C63FF] rounded-xl flex justify-between items-center transition-all bg-gray-50/50 hover:bg-[#6C63FF]/5 group"
                                                >
                                                    <div>
                                                        <p className="font-bold text-gray-800 group-hover:text-[#6C63FF] transition-colors">{b.service?.name}</p>
                                                        <p className="text-xs text-gray-400 font-bold uppercase mt-0.5">#{b.bookingNumber || b.id.substring(0, 8)}</p>
                                                    </div>
                                                    <div className="text-right">
                                                        <span className="text-xs font-bold px-2.5 py-1 bg-indigo-50 text-indigo-600 rounded-full border border-indigo-100">
                                                            {b.status}
                                                        </span>
                                                        <p className="text-[10px] text-gray-400 mt-1">{new Date(b.scheduledDate).toLocaleDateString()} at {b.scheduledTime}</p>
                                                    </div>
                                                </button>
                                            ))}
                                        {customerBookings.filter(b => ['PENDING', 'ASSIGNED', 'CONFIRMED', 'TECHNICIAN_REACHED', 'IN_PROGRESS'].includes(b.status)).length === 0 && (
                                            <p className="text-sm text-gray-500 font-medium py-2">No active bookings found. Track a guest booking using the input field above.</p>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {/* Booking loaded */}
                {booking && (
                    <div className="space-y-5">
                        {/* Booking header */}
                        <div className="flex items-center justify-between bg-white rounded-2xl shadow-sm p-5 border border-gray-100">
                            <div>
                                <h1 className="text-2xl font-black text-gray-900">{booking.service?.name}</h1>
                                <p className="text-xs text-gray-400 font-bold mt-0.5 uppercase tracking-widest">
                                    #{booking.bookingNumber || booking.id.substring(0, 8)}
                                </p>
                            </div>
                            <button
                                onClick={() => {
                                    setBooking(null); setBookingId('')
                                    setActiveBooking(null)
                                }}
                                className="text-xs font-bold text-gray-500 hover:text-gray-800 border border-gray-200 px-3 py-1.5 rounded-lg transition-colors"
                            >
                                Track Another
                            </button>
                        </div>

                        {/* ── LIVE TRACKING CARD (active bookings) ─────────────────────── */}
                        {isActive(booking) && (
                            <div className={`bg-gradient-to-br ${getProgressGradient(progressPct, booking.status)} rounded-3xl p-6 text-white shadow-2xl relative overflow-hidden transition-all duration-1000`}>
                                {/* Decorative circles */}
                                <div className="absolute -top-10 -right-10 w-40 h-40 rounded-full bg-white/10" />
                                <div className="absolute -bottom-8 -left-8 w-32 h-32 rounded-full bg-white/5" />

                                {/* ETA + Status */}
                                <div className="relative z-10">
                                    <div className="flex items-start justify-between mb-4">
                                        <div>
                                            <p className="text-white/70 text-xs font-bold uppercase tracking-widest mb-1">Estimated Time Remaining</p>
                                            <ETADisplay 
                                                minutes={booking.estimatedMinutesLeft} 
                                                progressPct={progressPct} 
                                                status={booking.status} 
                                                subStatus={booking.subStatus} 
                                                hasTechnician={!!booking.technician} 
                                            />
                                        </div>
                                        <div className="text-right">
                                            <p className="text-white/70 text-xs font-bold uppercase tracking-widest mb-1">Progress</p>
                                            <p className="text-3xl font-black">{progressPct}%</p>
                                        </div>
                                    </div>

                                    {/* Progress bar */}
                                    <div className="relative h-3 bg-white/20 rounded-full overflow-hidden mb-5">
                                        <div
                                            className="h-full bg-white rounded-full transition-all duration-1000 ease-out relative"
                                            style={{ width: `${progressPct}%` }}
                                        >
                                            {progressPct > 0 && progressPct < 100 && (
                                                <span className="absolute right-0 top-1/2 -translate-y-1/2 w-4 h-4 bg-white rounded-full shadow-lg border-2 border-indigo-400 translate-x-1/2" />
                                            )}
                                        </div>
                                    </div>

                                    {/* Current milestone */}
                                    {booking.subStatus && (
                                        <div className="flex items-center gap-2 bg-white/15 rounded-xl px-4 py-2.5 backdrop-blur-sm">
                                            <span className="text-xl">{MILESTONES.find(m => m.label === booking.subStatus)?.icon ?? '🔄'}</span>
                                            <div>
                                                <p className="text-white/70 text-[10px] font-bold uppercase tracking-widest">Currently</p>
                                                <p className="text-white font-black text-sm">{booking.subStatus}</p>
                                            </div>
                                            {lastUpdated && (
                                                <p className="text-white/50 text-[10px] ml-auto">
                                                    Updated {formatTime(lastUpdated)}
                                                </p>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Completed / Cancelled status banner */}
                        {!isActive(booking) && (
                            <div className={`rounded-2xl p-5 flex items-center gap-4 ${booking.status === 'COMPLETED' ? 'bg-emerald-50 border border-emerald-100' : 'bg-rose-50 border border-rose-100'}`}>
                                {booking.status === 'COMPLETED'
                                    ? <CheckCircle className="w-8 h-8 text-emerald-600 shrink-0" />
                                    : <XCircle className="w-8 h-8 text-rose-600 shrink-0" />}
                                <div>
                                    <p className={`font-black text-lg ${booking.status === 'COMPLETED' ? 'text-emerald-800' : 'text-rose-800'}`}>
                                        {booking.status === 'COMPLETED' ? 'Service Completed! 🎉' : 'Booking Cancelled'}
                                    </p>
                                    <p className={`text-sm font-semibold ${booking.status === 'COMPLETED' ? 'text-emerald-600' : 'text-rose-500'}`}>
                                        {booking.status === 'COMPLETED'
                                            ? `Completed on ${booking.completedAt ? new Date(booking.completedAt).toLocaleDateString() : '—'}`
                                            : `Cancelled on ${booking.cancelledAt ? new Date(booking.cancelledAt).toLocaleDateString() : '—'}`}
                                    </p>
                                </div>
                            </div>
                        )}

                        {/* Technician Card */}
                        {booking.technician && (
                            <div className="bg-white rounded-2xl shadow-sm p-5 border border-gray-100 flex items-center gap-4">
                                <div className="w-14 h-14 rounded-2xl bg-indigo-100 overflow-hidden ring-2 ring-indigo-200 shrink-0">
                                    {booking.technician.profilePhotoUrl ? (
                                        <img
                                            src={resolveImageUrl(booking.technician.profilePhotoUrl)}
                                            alt={booking.technician.firstName}
                                            className="w-full h-full object-cover"
                                            onError={e => { e.currentTarget.src = `https://ui-avatars.com/api/?name=${booking.technician.firstName}&background=6C63FF&color=fff` }}
                                        />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center font-black text-indigo-600 text-xl">
                                            {booking.technician.firstName[0]}
                                        </div>
                                    )}
                                </div>
                                <div className="flex-1">
                                    <p className="text-[10px] text-gray-400 uppercase tracking-widest font-bold mb-0.5">Your Technician</p>
                                    <p className="font-black text-gray-900 text-lg">{booking.technician.firstName} {booking.technician.lastName}</p>
                                    {booking.technician.experienceLevel && (
                                        <span className={`inline-block text-[10px] px-2 py-0.5 rounded-full font-black mt-1 ${
                                            booking.technician.experienceLevel === 'EXPERT' ? 'bg-amber-100 text-amber-700' :
                                            booking.technician.experienceLevel === 'INTERMEDIATE' ? 'bg-blue-100 text-blue-700' :
                                            'bg-gray-100 text-gray-600'}`}>
                                            {booking.technician.experienceLevel}
                                        </span>
                                    )}
                                </div>
                                {booking.technician.phone && (
                                    <a href={`tel:${booking.technician.phone}`}
                                        className="w-10 h-10 bg-indigo-600 hover:bg-indigo-700 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-200 transition-all">
                                        <svg className="w-4 h-4 fill-white" viewBox="0 0 24 24"><path d="M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z" /></svg>
                                    </a>
                                )}
                            </div>
                        )}

                        {/* Booking Info Grid */}
                        <div className="bg-white rounded-2xl shadow-sm p-5 border border-gray-100">
                            <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest mb-4">Booking Details</h3>
                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <p className="text-xs text-gray-400 font-bold mb-1">Date & Time</p>
                                    <div className="flex items-center gap-2 text-gray-900 font-semibold text-sm">
                                        <Calendar className="w-4 h-4 text-indigo-400" />
                                        {new Date(booking.scheduledDate).toLocaleDateString()} at {booking.scheduledTime}
                                    </div>
                                </div>
                                <div>
                                    <p className="text-xs text-gray-400 font-bold mb-1">Amount</p>
                                    <p className="text-gray-900 font-black text-lg">₹{booking.totalAmount}</p>
                                </div>
                                <div className="col-span-2">
                                    <p className="text-xs text-gray-400 font-bold mb-1">Service Address</p>
                                    <div className="flex items-start gap-2 text-gray-700 font-semibold text-sm">
                                        <MapPin className="w-4 h-4 text-indigo-400 mt-0.5 shrink-0" />
                                        {booking.serviceAddress}
                                    </div>
                                </div>
                                {booking.addons && booking.addons.filter((a: any) => a.status === 'APPROVED').length > 0 && (
                                    <div className="col-span-2 border-t border-gray-100 pt-3">
                                        <p className="text-[10px] text-gray-400 font-black uppercase tracking-wider mb-2">Approved Add-ons / Extensions</p>
                                        <div className="space-y-1.5">
                                            {booking.addons.filter((a: any) => a.status === 'APPROVED').map((addon: any) => (
                                                <div key={addon.id} className="flex justify-between items-center text-xs font-bold text-gray-700 bg-gray-50/50 rounded-xl px-3 py-2 border border-gray-100">
                                                    <span className="flex items-center gap-1.5">
                                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 flex-shrink-0" />
                                                        {addon.addon?.name || 'Extension/Addon'}
                                                    </span>
                                                    <span className="text-indigo-600 font-black">₹{addon.price * addon.quantity}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Milestone Stepper (horizontal dots for active) */}
                        {isActive(booking) && (
                            <div className="bg-white rounded-2xl shadow-sm p-5 border border-gray-100">
                                <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest mb-4">Service Milestones</h3>
                                <div className="space-y-0">
                                    {MILESTONES.map((m, i) => {
                                        const isDone = (booking.progressPercent ?? 0) >= m.pct && booking.subStatus !== null
                                        const isCurrent = booking.subStatus === m.label
                                        const isLast = i === MILESTONES.length - 1
                                        return (
                                            <div key={m.label} className="flex items-start gap-3">
                                                {/* Dot + line */}
                                                <div className="flex flex-col items-center">
                                                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-base transition-all duration-500 ${
                                                        isCurrent ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-300 scale-110 ring-4 ring-indigo-100' :
                                                        isDone ? 'bg-emerald-500 text-white' : 'bg-gray-100 text-gray-400'}`}>
                                                        {isCurrent ? <span className="text-sm">{m.icon}</span> :
                                                         isDone ? '✓' : <span className="text-xs">{m.icon}</span>}
                                                    </div>
                                                    {!isLast && (
                                                        <div className={`w-0.5 h-6 mt-1 transition-colors duration-500 ${isDone ? 'bg-emerald-400' : 'bg-gray-100'}`} />
                                                    )}
                                                </div>
                                                {/* Label */}
                                                <div className="pb-2 pt-1.5">
                                                    <p className={`text-sm font-bold leading-tight transition-colors ${
                                                        isCurrent ? 'text-indigo-700' : isDone ? 'text-gray-600' : 'text-gray-300'}`}>
                                                        {m.label}
                                                    </p>
                                                </div>
                                            </div>
                                        )
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Activity Timeline */}
                        {timelineEvents.length > 0 && (
                            <div className="bg-white rounded-2xl shadow-sm p-5 border border-gray-100">
                                <h3 className="text-xs font-black text-gray-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                                    <Clock className="w-4 h-4" /> Activity Timeline
                                </h3>
                                <div className="space-y-0">
                                    {timelineEvents.map((ev: any, i: number) => {
                                        const isFirst = i === 0
                                        const milestone = MILESTONES.find(m => m.label === ev.description)
                                        return (
                                            <div key={ev.id} className="flex gap-3">
                                                <div className="flex flex-col items-center">
                                                    <div className={`w-7 h-7 rounded-full flex items-center justify-center text-sm shrink-0 ${
                                                        isFirst ? 'bg-indigo-100 text-indigo-600' : 'bg-gray-100 text-gray-500'}`}>
                                                        {milestone ? milestone.icon : '🔔'}
                                                    </div>
                                                    {i < timelineEvents.length - 1 && (
                                                        <div className="w-px h-5 bg-gray-100 mt-1 mb-0" />
                                                    )}
                                                </div>
                                                <div className="pb-4">
                                                    <p className="text-sm font-bold text-gray-900">{ev.description}</p>
                                                    <p className="text-xs text-gray-400 font-semibold">{formatTime(ev.createdAt)}</p>
                                                </div>
                                            </div>
                                        )
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Actions (cancel / reschedule) */}
                        {['PENDING', 'ASSIGNED', 'CONFIRMED'].includes(booking.status) && (
                            <div className="flex gap-3">
                                <button
                                    onClick={() => {
                                        const d = new Date(booking.scheduledDate).toISOString().split('T')[0]
                                        // Reset all state first, then set values so useEffect fires cleanly
                                        setSlots([])
                                        setSlotsError('')
                                        setRescheduleError('')
                                        setRescheduleTime('')
                                        setRescheduleDate('')
                                        // Use setTimeout to ensure the date reset triggers the effect
                                        setTimeout(() => {
                                            setRescheduleDate(d)
                                            setShowRescheduleModal(true)
                                        }, 0)
                                    }}
                                    className="flex-1 py-3.5 bg-amber-50 hover:bg-amber-100 text-amber-700 font-black rounded-2xl border border-amber-100 transition-all text-sm"
                                >
                                    Reschedule
                                </button>
                                <button
                                    onClick={handleCancel}
                                    className="flex-1 py-3.5 bg-rose-50 hover:bg-rose-100 text-rose-600 font-black rounded-2xl border border-rose-100 transition-all text-sm"
                                >
                                    Cancel Booking
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Reschedule Modal */}
            {showRescheduleModal && (
                <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-4">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden animate-slideUp">
                        <div className="bg-gradient-to-r from-indigo-600 to-purple-600 px-6 py-5 text-white flex justify-between items-center">
                            <div>
                                <h3 className="text-xl font-black">Reschedule Service</h3>
                                <p className="text-xs text-white/80">Select a free time slot for your technician</p>
                            </div>
                            <button onClick={() => { setShowRescheduleModal(false); setSlots([]); setSlotsError(''); setRescheduleError(''); }}><XCircle className="w-6 h-6 text-white/80 hover:text-white transition-colors" /></button>
                        </div>
                        <form onSubmit={handleReschedule} className="p-6 space-y-5">
                            <div>
                                <label className="block text-xs font-black text-gray-500 uppercase tracking-wider mb-2">1. Select New Date</label>
                                <input type="date" required min={new Date().toISOString().split('T')[0]}
                                    value={rescheduleDate} onChange={e => { setRescheduleDate(e.target.value); setRescheduleTime(''); setSlotsError(''); setRescheduleError(''); }}
                                    className="w-full px-4 py-3 bg-gray-50 border-2 border-gray-100 focus:border-indigo-500 rounded-xl text-gray-900 font-bold outline-none transition-all" />
                            </div>

                            <div>
                                <div className="flex justify-between items-center mb-2">
                                    <label className="block text-xs font-black text-gray-500 uppercase tracking-wider">2. Pick a Free Time Slot</label>
                                    <span className="text-[10px] font-black text-indigo-600 bg-indigo-50 px-2 py-0.5 rounded">Hourly Grid</span>
                                </div>

                                {loadingSlots ? (
                                    <div className="py-12 bg-gray-50 border-2 border-gray-100 rounded-2xl flex flex-col items-center justify-center gap-2">
                                        <Loader2 className="w-6 h-6 text-indigo-600 animate-spin" />
                                        <p className="text-xs text-gray-400 font-bold uppercase tracking-wider">Checking technician availability...</p>
                                    </div>
                                ) : slotsError ? (
                                    <div className="py-8 bg-red-50 border-2 border-red-100 rounded-2xl text-center px-4">
                                        <AlertCircle className="w-6 h-6 text-red-400 mx-auto mb-2" />
                                        <p className="text-sm font-bold text-red-700">{slotsError}</p>
                                        <button type="button" onClick={() => booking?.id && rescheduleDate && fetchSlots(booking.id, rescheduleDate)}
                                            className="mt-3 text-xs font-black text-indigo-600 underline underline-offset-2">
                                            Retry
                                        </button>
                                    </div>
                                ) : !rescheduleDate ? (
                                    <div className="py-8 bg-gray-50 border-2 border-dashed border-gray-200 rounded-2xl text-center">
                                        <Calendar className="w-7 h-7 text-gray-300 mx-auto mb-2" />
                                        <p className="text-xs font-bold text-gray-400">Select a date above to see available slots</p>
                                    </div>
                                ) : slots.length === 0 ? (
                                    <div className="py-8 bg-amber-50 border-2 border-amber-100 rounded-2xl text-center">
                                        <AlertCircle className="w-6 h-6 text-amber-400 mx-auto mb-2" />
                                        <p className="text-sm font-bold text-amber-700">No slots available for this date</p>
                                        <p className="text-xs text-amber-600 mt-1">Please try another date</p>
                                    </div>
                                ) : (
                                    <div className="space-y-4">
                                        {/* Time Slots Grid */}
                                        <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 max-h-56 overflow-y-auto pr-1">
                                            {slots.map((slot) => {
                                                const hourNum = parseInt(slot.time.split(':')[0]);
                                                const formattedHour = hourNum >= 12 
                                                    ? `${hourNum === 12 ? 12 : hourNum - 12} PM` 
                                                    : `${hourNum} AM`;

                                                const isSelected = rescheduleTime === slot.time;
                                                
                                                let stateClass = '';
                                                if (slot.state !== 'FREE') {
                                                    stateClass = 'bg-gray-100/60 text-gray-300 border border-gray-200/50 cursor-not-allowed';
                                                } else {
                                                    // FREE
                                                    stateClass = isSelected
                                                        ? 'bg-emerald-500 text-white border-2 border-emerald-500 shadow-md shadow-emerald-200 scale-105 font-black ring-4 ring-emerald-100'
                                                        : 'border-2 border-emerald-500 text-emerald-600 hover:bg-emerald-50/70 hover:scale-105 cursor-pointer active:scale-95';
                                                }

                                                return (
                                                    <button
                                                        key={slot.time}
                                                        type="button"
                                                        disabled={slot.state !== 'FREE'}
                                                        onClick={() => { setRescheduleTime(slot.time); setRescheduleError(''); }}
                                                        title={slot.state === 'ALLOCATED' ? 'Technician is busy at this time' : slot.state === 'UNAVAILABLE' ? 'Outside working hours' : 'Available'}
                                                        className={`py-2 px-1 rounded-xl flex flex-col items-center justify-center gap-0.5 font-bold transition-all ${stateClass}`}
                                                    >
                                                        <span className="text-sm font-black tracking-tight">{hourNum}</span>
                                                        <span className="text-[8px] font-bold opacity-60 leading-none">{formattedHour}</span>
                                                        {slot.state === 'ALLOCATED' && (
                                                            <span className="text-[7px] font-black text-gray-400 leading-none mt-0.5">BUSY</span>
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>

                                        {/* Grid Legend */}
                                        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-gray-50 border border-gray-100 rounded-xl p-3 text-[10px] font-bold text-gray-500 justify-center">
                                            <div className="flex items-center gap-1.5">
                                                <span className="w-3 h-3 rounded-md border-2 border-emerald-500 bg-white" />
                                                <span>Free / Available</span>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                <span className="w-3 h-3 rounded-md border-2 border-amber-400 bg-amber-50" />
                                                <span>Busy / Allocated</span>
                                            </div>
                                            <div className="flex items-center gap-1.5">
                                                <span className="w-3 h-3 rounded-md border border-gray-200 bg-gray-100" />
                                                <span>Offline / Unavailable</span>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Conflict / error banner */}
                            {rescheduleError && (
                                <div className="bg-amber-50 border-2 border-amber-300 rounded-2xl p-4 flex gap-3 items-start">
                                    <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                                    <div className="space-y-1">
                                        {rescheduleError.split('\n').filter(Boolean).map((line, i) => (
                                            <p key={i} className={`text-sm font-${i === 0 ? 'bold text-amber-800' : 'semibold text-amber-600'}`}>{line}</p>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div className="flex gap-3 pt-2">
                                <button type="button" onClick={() => { setShowRescheduleModal(false); setRescheduleError(''); }}
                                    className="flex-1 py-3 border border-gray-200 text-gray-600 rounded-xl font-bold hover:bg-gray-50 transition-all">Cancel</button>
                                <button type="submit" disabled={rescheduling || !rescheduleTime}
                                    className="flex-1 py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-black shadow-lg shadow-indigo-200 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed transition-all">
                                    {rescheduling ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Confirm Reschedule'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    )
}
