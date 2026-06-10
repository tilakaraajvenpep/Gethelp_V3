'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { CheckCircle, XCircle, Loader2, CreditCard } from 'lucide-react';

/**
 * Razorpay Payment Callback Landing Page
 * File location: src/app/booking-status/[id]/page.tsx
 *
 * Razorpay redirects the customer here after payment with query params:
 *   ?razorpay_payment_link_id=...
 *   &razorpay_payment_id=...
 *   &razorpay_payment_link_status=paid   (or 'cancelled')
 *   &razorpay_signature=...
 *
 * This page:
 *  1. Reads the payment status from query params
 *  2. Shows a success or failure message to the customer
 *  3. Auto-redirects to /status?bookingId=<id> after 4 seconds
 */
export default function BookingStatusCallbackPage() {
    const params = useParams();
    const searchParams = useSearchParams();
    const router = useRouter();

    const bookingId = params?.id as string;
    const paymentLinkStatus = searchParams?.get('razorpay_payment_link_status');
    const razorpayPaymentId = searchParams?.get('razorpay_payment_id');

    const [status, setStatus] = useState<'loading' | 'success' | 'failed'>('loading');
    const [countdown, setCountdown] = useState(4);

    useEffect(() => {
        if (!bookingId) return;

        // Determine result from Razorpay callback params
        if (paymentLinkStatus === 'paid') {
            setStatus('success');
        } else if (paymentLinkStatus) {
            // cancelled or any other non-paid status
            setStatus('failed');
        } else {
            // No Razorpay params — direct visit, treat as success and show tracker
            setStatus('success');
        }
    }, [bookingId, paymentLinkStatus, razorpayPaymentId]);

    // Countdown + auto redirect to booking status tracker
    useEffect(() => {
        if (status === 'loading') return;

        const interval = setInterval(() => {
            setCountdown((prev) => {
                if (prev <= 1) {
                    clearInterval(interval);
                    router.push(`/status?bookingId=${bookingId}`);
                    return 0;
                }
                return prev - 1;
            });
        }, 1000);

        return () => clearInterval(interval);
    }, [status, bookingId, router]);

    return (
        <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-indigo-50 px-4">
            <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-slate-100 p-10 text-center space-y-6">

                {/* Loading State */}
                {status === 'loading' && (
                    <>
                        <div className="flex justify-center">
                            <Loader2 className="w-16 h-16 text-[#6C63FF] animate-spin" />
                        </div>
                        <h1 className="text-2xl font-bold text-slate-900">Processing Payment…</h1>
                        <p className="text-slate-500">Please wait while we confirm your payment.</p>
                    </>
                )}

                {/* Success State */}
                {status === 'success' && (
                    <>
                        <div className="flex justify-center">
                            <div className="w-20 h-20 rounded-full bg-emerald-100 flex items-center justify-center">
                                <CheckCircle className="w-12 h-12 text-emerald-500" />
                            </div>
                        </div>
                        <h1 className="text-2xl font-bold text-slate-900">Payment Successful! 🎉</h1>
                        <p className="text-slate-500">
                            Your booking has been confirmed. Redirecting to the tracking page in{' '}
                            <span className="font-bold text-[#6C63FF]">{countdown}s</span>.
                        </p>
                        <div className="flex items-center justify-center gap-2 bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-emerald-700 text-sm font-medium">
                            <CreditCard className="w-4 h-4" />
                            Payment received &amp; booking confirmed
                        </div>
                        <button
                            onClick={() => router.push(`/status?bookingId=${bookingId}`)}
                            className="w-full py-3 rounded-2xl bg-[#6C63FF] text-white font-bold hover:bg-[#5b54e5] transition-all"
                        >
                            Track My Booking
                        </button>
                    </>
                )}

                {/* Failed / Cancelled State */}
                {status === 'failed' && (
                    <>
                        <div className="flex justify-center">
                            <div className="w-20 h-20 rounded-full bg-rose-100 flex items-center justify-center">
                                <XCircle className="w-12 h-12 text-rose-500" />
                            </div>
                        </div>
                        <h1 className="text-2xl font-bold text-slate-900">Payment Incomplete</h1>
                        <p className="text-slate-500">
                            Your payment could not be completed. Your booking is saved — you can retry from the booking tracker.
                            Redirecting in <span className="font-bold text-[#6C63FF]">{countdown}s</span>.
                        </p>
                        <div className="flex items-center justify-center gap-2 bg-rose-50 border border-rose-200 rounded-xl p-4 text-rose-700 text-sm font-medium">
                            <XCircle className="w-4 h-4" />
                            Payment status: {paymentLinkStatus || 'unknown'}
                        </div>
                        <button
                            onClick={() => router.push(`/status?bookingId=${bookingId}`)}
                            className="w-full py-3 rounded-2xl bg-[#6C63FF] text-white font-bold hover:bg-[#5b54e5] transition-all"
                        >
                            View My Booking
                        </button>
                    </>
                )}

            </div>
        </div>
    );
}
