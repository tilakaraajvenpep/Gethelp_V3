import { db } from '../db';
import { booking, service, payment, bookingAddon, addon } from '../db/schema';
import { eq, and, inArray } from 'drizzle-orm';
import { roundToTwo, calculatePercentage } from '../utils/helpers';

export interface PricingCalculation {
    basePrice: number;
    baseDuration: number;
    hourlyRate: number;
    actualDuration: number;
    extraMinutes: number;
    extraCharge: number;
    addonsTotal: number;
    subtotal: number;
    taxPercentage: number;
    taxAmount: number;
    totalAmount: number;
}

export class PricingService {
    /**
     * Calculate total price for a booking
     */
    async calculateBookingPrice(
        bookingId: string,
        actualDurationMinutes?: number
    ): Promise<PricingCalculation> {
        const tenantRecord = await db.query.tenant.findFirst();
        if (!tenantRecord) {
            throw new Error('Tenant settings not found');
        }

        const bookingRecord = await db.query.booking.findFirst({
            where: eq(booking.id, bookingId),
            with: {
                service: true,
                bookingAddons: {
                    where: eq(bookingAddon.status, 'APPROVED'),
                    with: { addon: true },
                },
            },
        });

        if (!bookingRecord) {
            throw new Error('Booking not found');
        }

        const basePrice = bookingRecord.basePrice;
        const baseDuration = bookingRecord.baseDuration;
        const hourlyRate = bookingRecord.hourlyRate;
        const actualDuration = actualDurationMinutes || bookingRecord.actualDuration || baseDuration;

        // Calculate extra time charges
        let extraMinutes = 0;
        let extraCharge = 0;

        if (actualDuration > baseDuration) {
            extraMinutes = actualDuration - baseDuration;
            // Pro-rata calculation: (hourlyRate / 60) * extraMinutes
            extraCharge = roundToTwo((hourlyRate / 60) * extraMinutes);
        }

        // Calculate addons total
        const addonsTotal = bookingRecord.bookingAddons.reduce((sum, bAddon) => {
            return sum + bAddon.price * bAddon.quantity;
        }, 0);

        // Calculate subtotal
        const subtotal = roundToTwo(basePrice + extraCharge + addonsTotal);

        // Calculate tax
        const taxPercentage = tenantRecord.taxPercentage;
        const taxAmount = roundToTwo(calculatePercentage(subtotal, taxPercentage));

        // Calculate total
        const totalAmount = roundToTwo(subtotal + taxAmount);

        return {
            basePrice,
            baseDuration,
            hourlyRate,
            actualDuration,
            extraMinutes,
            extraCharge,
            addonsTotal,
            subtotal,
            taxPercentage,
            taxAmount,
            totalAmount,
        };
    }

    /**
     * Update booking with calculated prices
     */
    async updateBookingPricing(bookingId: string, actualDurationMinutes: number): Promise<void> {
        const pricing = await this.calculateBookingPrice(bookingId, actualDurationMinutes);

        await db.update(booking)
            .set({
                actualDuration: pricing.actualDuration,
                addonsTotal: pricing.addonsTotal,
                subtotal: pricing.subtotal,
                taxAmount: pricing.taxAmount,
                totalAmount: pricing.totalAmount,
            })
            .where(eq(booking.id, bookingId));
    }

    /**
     * Get price estimate for a service
     */
    async getServicePriceEstimate(
        serviceId: string,
        estimatedDurationMinutes?: number,
        addonIds?: string[]
    ): Promise<PricingCalculation> {
        const addonCondition = addonIds && addonIds.length > 0
            ? and(inArray(addon.id, addonIds), eq(addon.isActive, true))
            : eq(addon.id, ''); // If empty, match nothing

        const tenantRecord = await db.query.tenant.findFirst();
        if (!tenantRecord) {
            throw new Error('Tenant settings not found');
        }

        const serviceRecord = await db.query.service.findFirst({
            where: eq(service.id, serviceId),
            with: {
                addons: {
                    where: addonCondition,
                },
            },
        });

        if (!serviceRecord) {
            throw new Error('Service not found');
        }

        const basePrice = serviceRecord.basePrice;
        const addonsDuration = serviceRecord.addons.reduce((sum, add) => sum + (add.duration || 0), 0);
        const baseDuration = serviceRecord.baseDuration + addonsDuration;
        const hourlyRate = serviceRecord.hourlyRate;
        const actualDuration = estimatedDurationMinutes || baseDuration;

        // Calculate extra time charges
        let extraMinutes = 0;
        let extraCharge = 0;

        if (actualDuration > baseDuration) {
            extraMinutes = actualDuration - baseDuration;
            extraCharge = roundToTwo((hourlyRate / 60) * extraMinutes);
        }

        // Calculate addons total
        const addonsTotal = serviceRecord.addons.reduce((sum, add) => {
            return sum + add.price;
        }, 0);

        // Calculate subtotal
        const subtotal = roundToTwo(basePrice + extraCharge + addonsTotal);

        // Calculate tax
        const taxPercentage = tenantRecord.taxPercentage;
        const taxAmount = roundToTwo(calculatePercentage(subtotal, taxPercentage));

        // Calculate total
        const totalAmount = roundToTwo(subtotal + taxAmount);

        return {
            basePrice,
            baseDuration,
            hourlyRate,
            actualDuration,
            extraMinutes,
            extraCharge,
            addonsTotal,
            subtotal,
            taxPercentage,
            taxAmount,
            totalAmount,
        };
    }

    /**
     * Calculate payout for technician
     */
    async calculatePayout(
        paymentId: string,
        platformFeePercentage: number = 5
    ): Promise<{ amount: number; platformFee: number; netAmount: number }> {
        const paymentRecord = await db.query.payment.findFirst({
            where: eq(payment.id, paymentId),
        });

        if (!paymentRecord) {
            throw new Error('Payment not found');
        }

        const amount = paymentRecord.amount;
        const platformFee = roundToTwo(calculatePercentage(amount, platformFeePercentage));
        const netAmount = roundToTwo(amount - platformFee);

        return {
            amount,
            platformFee,
            netAmount,
        };
    }
}

export default new PricingService();