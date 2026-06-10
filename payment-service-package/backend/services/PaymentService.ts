import Razorpay from 'razorpay';
import crypto from 'crypto';
import { db } from '../db';
import { booking, payment, payout, bookingEvent } from '../db/schema';
import { eq } from 'drizzle-orm';
import { config } from '../config';
import WebhookService from './WebhookService';
import PricingService from './PricingService';
import logger from '../config/logger';
import { eventBus } from '../utils/eventBus';

export class PaymentService {
    private razorpay: Razorpay;

    constructor() {
        this.razorpay = new Razorpay({
            key_id: config.razorpay.keyId,
            key_secret: config.razorpay.keySecret,
        });
    }

    /**
     * Sanitize a phone number to E.164 format for Razorpay.
     * Razorpay requires a valid mobile number (10 digits, no recurring pattern like 9999999999).
     * Returns the sanitized number with +91 prefix if Indian, or the raw number if already E.164.
     */
    private sanitizePhone(phone: string): string {
        // Strip whitespace and non-digit characters except leading +
        const stripped = phone.trim().replace(/[^\d+]/g, '');

        // Already E.164 (starts with +)
        if (stripped.startsWith('+')) {
            return stripped;
        }

        // 10-digit Indian number — add +91
        if (/^\d{10}$/.test(stripped)) {
            return `+91${stripped}`;
        }

        // 11-digit starting with 0 (Indian landline style)
        if (/^0\d{10}$/.test(stripped)) {
            return `+91${stripped.slice(1)}`;
        }

        // 12-digit starting with 91 (Indian without +)
        if (/^91\d{10}$/.test(stripped)) {
            return `+${stripped}`;
        }

        // Fallback: return as-is with + prefix
        return `+${stripped}`;
    }

    /**
     * Create a Razorpay payment link for a booking.
     *
     * Flow:
     *   1. Fetch tenant and booking records
     *   2. Calculate total booking price via PricingService
     *   3. Sanitize customer phone to E.164 format
     *   4. Call Razorpay API to create a hosted payment link
     *   5. Store a PENDING payment record in DB
     *   6. Return the short URL (e.g. https://rzp.io/...)
     *
     * After the customer pays, Razorpay calls back to:
     *   FRONTEND_URL/booking-status/<bookingId>?razorpay_payment_link_status=paid&...
     *
     * The webhook (handleRazorpayWebhook) then marks the booking CONFIRMED and records the payout.
     */
    async createPaymentLink(bookingId: string): Promise<string> {
        const tenantRecord = await db.query.tenant.findFirst();
        if (!tenantRecord) {
            throw new Error('Tenant settings not found');
        }

        const bookingRecord = await db.query.booking.findFirst({
            where: eq(booking.id, bookingId),
            with: {
                customer: true,
            },
        });

        if (!bookingRecord) {
            throw new Error('Booking not found');
        }

        // Calculate final amount
        const pricing = await PricingService.calculateBookingPrice(bookingId);

        // Sanitize customer phone to E.164 format (required by Razorpay)
        const sanitizedPhone = this.sanitizePhone(bookingRecord.customer.phone || '');

        let paymentLink: any;
        try {
            paymentLink = await this.razorpay.paymentLink.create({
                amount: Math.round(pricing.totalAmount * 100), // Convert to paise
                currency: tenantRecord.currency,
                description: `Payment for booking ${bookingRecord.bookingNumber}`,
                customer: {
                    name: `${bookingRecord.customer.firstName} ${bookingRecord.customer.lastName || ''}`.trim(),
                    contact: sanitizedPhone,
                    email: bookingRecord.customer.email || undefined,
                },
                notify: {
                    sms: true,
                    email: !!bookingRecord.customer.email,
                },
                reminder_enable: true,
                // Callback URL routes to the booking status page
                callback_url: `${process.env.FRONTEND_URL}/booking-status/${bookingRecord.id}`,
                callback_method: 'get',
            });
        } catch (rzpError: any) {
            // Surface the Razorpay error description so frontend can show it
            const description =
                rzpError?.error?.description ||
                rzpError?.message ||
                'Razorpay payment link creation failed';
            logger.error(`Razorpay createPaymentLink error for booking ${bookingId}: ${description}`, rzpError);
            throw new Error(description);
        }

        // Create payment record
        await db.insert(payment).values({
            id: crypto.randomUUID(),
            bookingId: bookingRecord.id,
            amount: pricing.totalAmount,
            currency: tenantRecord.currency,
            paymentMethod: 'FULL_PAYMENT',
            paymentMode: 'ONLINE',
            gatewayProvider: 'razorpay',
            gatewayOrderId: paymentLink.id,
            status: 'PENDING',
            updatedAt: new Date().toISOString(),
        });

        logger.info(`Payment link created for booking ${bookingId}: ${paymentLink.short_url}`);

        return paymentLink.short_url;
    }

    /**
     * Record an offline (Cash / UPI) payment directly as SUCCESS.
     *
     * Flow:
     *   1. Insert a SUCCESS payment record
     *   2. Notify via webhook
     *   3. Create technician payout record
     *   4. Emit analytics event
     */
    async recordOfflinePayment(
        bookingId: string,
        amount: number,
        paymentMode: 'CASH' | 'UPI' | 'ONLINE',
        metadata?: any
    ): Promise<string> {
        const tenantRecord = await db.query.tenant.findFirst();
        if (!tenantRecord) {
            throw new Error('Tenant settings not found');
        }

        const bookingRecord = await db.query.booking.findFirst({
            where: eq(booking.id, bookingId),
        });

        if (!bookingRecord) {
            throw new Error('Booking not found');
        }

        const newPaymentId = crypto.randomUUID();
        await db.insert(payment).values({
            id: newPaymentId,
            bookingId: bookingRecord.id,
            amount,
            currency: tenantRecord.currency,
            paymentMethod: 'FULL_PAYMENT',
            paymentMode,
            status: 'SUCCESS',
            paidAt: new Date().toISOString(),
            metadata: metadata || {},
            updatedAt: new Date().toISOString(),
        });

        logger.info(`Offline payment recorded for booking ${bookingId}: ${paymentMode} ${amount}`);

        // Trigger webhook
        await WebhookService.notifyPaymentSuccess(newPaymentId);

        // Create payout record
        await this.createPayout(newPaymentId);

        // Emit PaymentCaptured event for cross-tenant analytics
        const platformFeePercentage = tenantRecord.platformFeePercentage !== undefined
            ? tenantRecord.platformFeePercentage
            : 5.0;

        eventBus.emit('PaymentCaptured', {
            tenantId: tenantRecord.id,
            paymentId: newPaymentId,
            amount,
            paymentMethod: paymentMode,
            platformFee: amount * (platformFeePercentage / 100),
            date: new Date().toISOString()
        });

        return newPaymentId;
    }

    /**
     * Handle Razorpay webhook events.
     *
     * Listens for: payment_link.paid
     *   - Updates payment record to SUCCESS
     *   - Marks booking as CONFIRMED
     *   - Records a BookingEvent
     *   - Creates technician payout
     *   - Emits analytics event
     *
     * Register this at POST /api/v1/payments/webhook (see payment.routes.ts)
     */
    async handleRazorpayWebhook(event: string, payload: any): Promise<void> {
        if (event === 'payment_link.paid') {
            const paymentLinkId = payload.payment_link.id;
            const razorpayPaymentId = payload.payment.id;

            // Find payment record
            const paymentRecord = await db.query.payment.findFirst({
                where: eq(payment.gatewayOrderId, paymentLinkId),
            });

            if (!paymentRecord) {
                logger.warn(`Payment not found for payment link: ${paymentLinkId}`);
                return;
            }

            // Update payment status
            await db.update(payment)
                .set({
                    status: 'SUCCESS',
                    gatewayPaymentId: razorpayPaymentId,
                    paidAt: new Date().toISOString(),
                    metadata: payload,
                })
                .where(eq(payment.id, paymentRecord.id));

            // ALSO update the Booking status to 'CONFIRMED'
            await db.update(booking)
                .set({
                    status: 'CONFIRMED',
                    updatedAt: new Date().toISOString(),
                })
                .where(eq(booking.id, paymentRecord.bookingId));

            // Insert BookingEvent for confirmation
            await db.insert(bookingEvent).values({
                id: crypto.randomUUID(),
                bookingId: paymentRecord.bookingId,
                eventType: 'CONFIRMED',
                description: 'Booking confirmed via online payment',
            });

            logger.info(`Payment successful and booking confirmed for booking ${paymentRecord.bookingId}`);

            // Trigger webhook
            await WebhookService.notifyPaymentSuccess(paymentRecord.id);

            // Create payout record
            await this.createPayout(paymentRecord.id);

            // Emit PaymentCaptured event for cross-tenant analytics
            try {
                const tenantRecord = await db.query.tenant.findFirst();
                if (tenantRecord) {
                    const platformFeePercentage = tenantRecord.platformFeePercentage !== undefined
                        ? tenantRecord.platformFeePercentage
                        : 5.0;

                    eventBus.emit('PaymentCaptured', {
                        tenantId: tenantRecord.id,
                        paymentId: paymentRecord.id,
                        amount: paymentRecord.amount,
                        paymentMethod: 'ONLINE',
                        platformFee: paymentRecord.amount * (platformFeePercentage / 100),
                        date: new Date().toISOString()
                    });
                }
            } catch (err) {
                logger.error('Failed to emit PaymentCaptured event:', err);
            }
        }
    }

    /**
     * Create payout record for technician.
     *
     * Idempotent: skips if a PENDING/COMPLETED payout already exists for this payment.
     * If a REJECTED payout exists (admin/tech rejected previously), it is removed and
     * a fresh PENDING payout is created so the technician can re-settle the fee.
     */
    private async createPayout(paymentId: string): Promise<void> {
        const tenantRecord = await db.query.tenant.findFirst();
        if (!tenantRecord) {
            throw new Error('Tenant settings not found');
        }

        const paymentRecord = await db.query.payment.findFirst({
            where: eq(payment.id, paymentId),
            with: {
                booking: {
                    with: {
                        technician: true,
                    },
                },
            },
        });

        if (!paymentRecord || !paymentRecord.booking.technicianId) {
            return;
        }

        // Idempotency guard — prevent duplicate payouts from webhook retries
        const existingPayout = await db.query.payout.findFirst({
            where: eq(payout.paymentId, paymentId),
        });

        if (existingPayout) {
            if (existingPayout.status !== 'REJECTED') {
                // A live (PENDING / COMPLETED / APPROVED) payout already exists — skip
                logger.info(`Payout already exists for payment ${paymentId} (status: ${existingPayout.status}), skipping duplicate creation.`);
                return;
            }
            // A REJECTED payout exists — delete it so we can recreate a fresh PENDING one
            await db.delete(payout).where(eq(payout.id, existingPayout.id));
            logger.info(`Deleted REJECTED payout for payment ${paymentId}, recreating as PENDING.`);
        }

        // Calculate payout dynamically based on tenant settings
        const platformFeePercentage = tenantRecord.platformFeePercentage !== undefined
            ? tenantRecord.platformFeePercentage
            : 5.0;

        const payoutCalc = await PricingService.calculatePayout(paymentId, platformFeePercentage);

        const newPayoutId = crypto.randomUUID();
        await db.insert(payout).values({
            id: newPayoutId,
            technicianId: paymentRecord.booking.technicianId,
            paymentId: paymentRecord.id,
            amount: payoutCalc.amount,
            platformFee: payoutCalc.platformFee,
            netAmount: payoutCalc.netAmount,
            status: 'PENDING',
            updatedAt: new Date().toISOString(),
        });

        logger.info(`Payout created for technician ${paymentRecord.booking.technicianId}`);

        // Notify tenant/admin
        await WebhookService.notifyPayoutCreated(newPayoutId);
    }

    /**
     * Approve payout (admin action)
     */
    async approvePayout(payoutId: string, approvedBy: string): Promise<void> {
        await db.update(payout)
            .set({
                status: 'APPROVED',
                approvedBy,
                approvedAt: new Date().toISOString(),
            })
            .where(eq(payout.id, payoutId));

        logger.info(`Payout ${payoutId} approved by ${approvedBy}`);
    }

    /**
     * Process payout transfer to technician.
     * In production, integrate with Razorpay Payouts API here.
     */
    async processPayout(payoutId: string): Promise<void> {
        const payoutRecord = await db.query.payout.findFirst({
            where: eq(payout.id, payoutId),
            with: {
                technician: true,
            },
        });

        if (!payoutRecord || payoutRecord.status !== 'APPROVED') {
            throw new Error('Payout not approved');
        }

        await db.update(payout)
            .set({ status: 'PROCESSING' })
            .where(eq(payout.id, payoutId));

        // TODO: In production, use Razorpay Payouts API to transfer funds
        // After successful transfer:
        await db.update(payout)
            .set({
                status: 'COMPLETED',
                transferDate: new Date().toISOString(),
                transferMethod: payoutRecord.technician.upiId ? 'upi' : 'bank',
            })
            .where(eq(payout.id, payoutId));

        logger.info(`Payout ${payoutId} completed`);
    }
}

export default new PaymentService();
