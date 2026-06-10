import axios from 'axios';
import crypto from 'crypto';
import { db } from '../db';
import { webhookLog, booking, payment, payout, bookingAddon } from '../db/schema';
import { eq, sql } from 'drizzle-orm';
import { config } from '../config';
import logger from '../config/logger';
import { generateSignature } from '../utils/crypto';
import { sleep } from '../utils/helpers';

export interface WebhookPayload {
    event: string;
    data: any;
    timestamp: string;
    tenantId: string;
}

export class WebhookService {
    /**
     * Send webhook to external system
     */
    async sendWebhook(
        tenantId: string,
        url: string,
        event: string,
        data: any,
        secret?: string
    ): Promise<void> {
        const payload: WebhookPayload = {
            event,
            data,
            timestamp: new Date().toISOString(),
            tenantId,
        };

        const payloadString = JSON.stringify(payload);
        const signature = secret ? generateSignature(payloadString, secret) : undefined;

        const headers: any = {
            'Content-Type': 'application/json',
            'X-Tenant-ID': tenantId,
        };

        if (signature) {
            headers['X-Webhook-Signature'] = signature;
        }

        // Create webhook log
        const logId = crypto.randomUUID();
        await db.insert(webhookLog).values({
            id: logId,
            url,
            event,
            payload: payload as any,
            headers,
            status: 'PENDING',
            updatedAt: new Date().toISOString(),
        });

        try {
            const response = await axios.post(url, payload, {
                headers,
                timeout: config.webhook.timeoutMs,
            });

            // Update webhook log as success
            await db.update(webhookLog)
                .set({
                    status: 'SUCCESS',
                    attempts: 1,
                    lastAttemptAt: new Date().toISOString(),
                    responseStatus: response.status,
                    responseBody: JSON.stringify(response.data),
                })
                .where(eq(webhookLog.id, logId));

            logger.info(`Webhook sent successfully: ${event} to ${url}`);
        } catch (error: any) {
            logger.error(`Webhook failed: ${event} to ${url}`, error);

            // Update webhook log as failed
            await db.update(webhookLog)
                .set({
                    status: 'FAILED',
                    attempts: 1,
                    lastAttemptAt: new Date().toISOString(),
                    responseStatus: error.response?.status,
                    errorMessage: error.message,
                })
                .where(eq(webhookLog.id, logId));

            // Retry logic
            await this.retryWebhook(logId);
        }
    }

    /**
     * Retry failed webhook
     */
    private async retryWebhook(webhookLogId: string): Promise<void> {
        const logRecord = await db.query.webhookLog.findFirst({
            where: eq(webhookLog.id, webhookLogId),
        });

        if (!logRecord || logRecord.attempts >= config.webhook.retryAttempts) {
            return;
        }

        // Exponential backoff
        const delay = Math.pow(2, logRecord.attempts) * 1000;
        await sleep(delay);

        const payload = logRecord.payload as unknown as WebhookPayload;

        try {
            const response = await axios.post(logRecord.url, payload, {
                headers: logRecord.headers as any,
                timeout: config.webhook.timeoutMs,
            });

            await db.update(webhookLog)
                .set({
                    status: 'SUCCESS',
                    attempts: sql`${webhookLog.attempts} + 1`,
                    lastAttemptAt: new Date().toISOString(),
                    responseStatus: response.status,
                    responseBody: JSON.stringify(response.data),
                })
                .where(eq(webhookLog.id, webhookLogId));

            logger.info(`Webhook retry successful: ${payload.event}`);
        } catch (error: any) {
            const newAttempts = logRecord.attempts + 1;

            await db.update(webhookLog)
                .set({
                    status: newAttempts >= config.webhook.retryAttempts ? 'FAILED' : 'RETRYING',
                    attempts: newAttempts,
                    lastAttemptAt: new Date().toISOString(),
                    responseStatus: error.response?.status,
                    errorMessage: error.message,
                })
                .where(eq(webhookLog.id, webhookLogId));

            // Retry again if not exceeded max attempts
            if (newAttempts < config.webhook.retryAttempts) {
                await this.retryWebhook(webhookLogId);
            }
        }
    }

    /**
     * Send technician assignment notification
     */
    async notifyTechnicianAssignment(bookingId: string): Promise<void> {
        const tenantRecord = await db.query.tenant.findFirst();
        if (!tenantRecord || !tenantRecord.whatsappWebhookUrl) {
            return;
        }

        const bookingRecord = await db.query.booking.findFirst({
            where: eq(booking.id, bookingId),
            with: {
                technician: true,
                customer: true,
                service: true,
            },
        });

        if (!bookingRecord) {
            return;
        }

        await this.sendWebhook(
            tenantRecord.id,
            tenantRecord.whatsappWebhookUrl,
            'technician.assigned',
            {
                bookingId: bookingRecord.id,
                bookingNumber: bookingRecord.bookingNumber,
                technician: {
                    id: bookingRecord.technician?.id,
                    name: `${bookingRecord.technician?.firstName} ${bookingRecord.technician?.lastName}`,
                    phone: bookingRecord.technician?.whatsappNumber,
                },
                customer: {
                    id: bookingRecord.customer.id,
                    name: `${bookingRecord.customer.firstName} ${bookingRecord.customer.lastName || ''}`,
                    phone: bookingRecord.customer.whatsappNumber,
                },
                service: {
                    id: bookingRecord.service.id,
                    name: bookingRecord.service.name,
                },
                scheduledDate: bookingRecord.scheduledDate,
                scheduledTime: bookingRecord.scheduledTime,
                address: bookingRecord.serviceAddress,
            },
            tenantRecord.whatsappWebhookSecret || undefined
        );
    }

    /**
     * Send OTP to customer
     */
    async sendOTP(bookingId: string, otp: string): Promise<void> {
        const tenantRecord = await db.query.tenant.findFirst();
        if (!tenantRecord || !tenantRecord.whatsappWebhookUrl) {
            return;
        }

        const bookingRecord = await db.query.booking.findFirst({
            where: eq(booking.id, bookingId),
            with: {
                customer: true,
            },
        });

        if (!bookingRecord) {
            return;
        }

        await this.sendWebhook(
            tenantRecord.id,
            tenantRecord.whatsappWebhookUrl,
            'otp.send',
            {
                bookingId: bookingRecord.id,
                bookingNumber: bookingRecord.bookingNumber,
                customer: {
                    phone: bookingRecord.customer.whatsappNumber,
                    name: bookingRecord.customer.firstName,
                },
                otp,
            },
            tenantRecord.whatsappWebhookSecret || undefined
        );
    }

    /**
     * Send addon approval request
     */
    async requestAddonApproval(bookingId: string, addonId: string): Promise<void> {
        const tenantRecord = await db.query.tenant.findFirst();
        if (!tenantRecord || !tenantRecord.whatsappWebhookUrl) {
            return;
        }

        const bookingRecord = await db.query.booking.findFirst({
            where: eq(booking.id, bookingId),
            with: {
                customer: true,
                bookingAddons: {
                    where: eq(bookingAddon.id, addonId),
                    with: { addon: true },
                },
            },
        });

        if (!bookingRecord) {
            return;
        }

        const bAddon = bookingRecord.bookingAddons[0];
        if (!bAddon) return;

        await this.sendWebhook(
            tenantRecord.id,
            tenantRecord.whatsappWebhookUrl,
            'addon.approval_request',
            {
                bookingId: bookingRecord.id,
                bookingNumber: bookingRecord.bookingNumber,
                customer: {
                    phone: bookingRecord.customer.whatsappNumber,
                    name: bookingRecord.customer.firstName,
                },
                addon: {
                    id: bAddon.addon.id,
                    name: bAddon.addon.name,
                    description: bAddon.addon.description,
                    price: bAddon.price,
                    quantity: bAddon.quantity,
                },
            },
            tenantRecord.whatsappWebhookSecret || undefined
        );
    }

    /**
     * Send payment success notification
     */
    async notifyPaymentSuccess(paymentId: string): Promise<void> {
        const tenantRecord = await db.query.tenant.findFirst();
        if (!tenantRecord || !tenantRecord.whatsappWebhookUrl) {
            return;
        }

        const paymentRecord = await db.query.payment.findFirst({
            where: eq(payment.id, paymentId),
            with: {
                booking: {
                    with: {
                        customer: true,
                    },
                },
            },
        });

        if (!paymentRecord) {
            return;
        }

        await this.sendWebhook(
            tenantRecord.id,
            tenantRecord.whatsappWebhookUrl,
            'payment.success',
            {
                paymentId: paymentRecord.id,
                bookingId: paymentRecord.bookingId,
                bookingNumber: paymentRecord.booking.bookingNumber,
                amount: paymentRecord.amount,
                currency: paymentRecord.currency,
                customer: {
                    phone: paymentRecord.booking.customer.whatsappNumber,
                    name: paymentRecord.booking.customer.firstName,
                },
            },
        );
    }

    /**
     * Send payout creation notification
     */
    async notifyPayoutCreated(payoutId: string): Promise<void> {
        const tenantRecord = await db.query.tenant.findFirst();
        if (!tenantRecord || !tenantRecord.whatsappWebhookUrl) {
            return;
        }

        const payoutRecord = await db.query.payout.findFirst({
            where: eq(payout.id, payoutId),
            with: {
                technician: true,
                payment: {
                    with: {
                        booking: true,
                    },
                },
            },
        });

        if (!payoutRecord) {
            return;
        }

        await this.sendWebhook(
            tenantRecord.id,
            tenantRecord.whatsappWebhookUrl,
            'payout.created',
            {
                payoutId: payoutRecord.id,
                technicianId: payoutRecord.technicianId,
                technicianName: `${payoutRecord.technician.firstName} ${payoutRecord.technician.lastName}`,
                bookingNumber: payoutRecord.payment.booking.bookingNumber,
                amount: payoutRecord.amount,
                platformFee: payoutRecord.platformFee,
                netAmount: payoutRecord.netAmount,
                status: payoutRecord.status,
            },
            tenantRecord.whatsappWebhookSecret || undefined
        );
    }
}

export default new WebhookService();
