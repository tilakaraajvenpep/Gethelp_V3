import crypto from 'crypto';
import { db } from '../db';
import { otpVerification, booking } from '../db/schema';
import { eq, and, gt, desc, sql } from 'drizzle-orm';
import { config } from '../config';
import { hashPassword, comparePassword } from '../utils/crypto';

export class OTPService {
    /**
     * Generate a 6-digit OTP
     */
    private generateOTP(): string {
        const otp = crypto.randomInt(100000, 999999).toString();
        return otp;
    }

    /**
     * Create and store OTP for booking
     */
    async createOTP(bookingId: string): Promise<string> {
        const otp = this.generateOTP();
        const otpHash = await hashPassword(otp);
        const expiresAt = new Date(Date.now() + config.otp.expiryMinutes * 60 * 1000);

        // Invalidate any existing OTPs for this booking
        await db.update(otpVerification)
            .set({ verified: true })
            .where(and(
                eq(otpVerification.bookingId, bookingId),
                eq(otpVerification.verified, false)
            ));

        // Create new OTP
        await db.insert(otpVerification).values({
            id: crypto.randomUUID(),
            bookingId,
            otpHash,
            expiresAt: expiresAt.toISOString(),
        });

        return otp; // Return plain OTP to send to customer
    }

    /**
     * Verify OTP for booking
     */
    async verifyOTP(bookingId: string, otp: string): Promise<boolean> {
        const otpRecord = await db.query.otpVerification.findFirst({
            where: and(
                eq(otpVerification.bookingId, bookingId),
                eq(otpVerification.verified, false),
                gt(otpVerification.expiresAt, new Date().toISOString())
            ),
            orderBy: [desc(otpVerification.createdAt)],
        });

        if (!otpRecord) {
            return false;
        }

        // Check if max attempts exceeded
        if (otpRecord.attempts >= 3) {
            return false;
        }

        // Increment attempts
        await db.update(otpVerification)
            .set({
                attempts: sql`${otpVerification.attempts} + 1`
            })
            .where(eq(otpVerification.id, otpRecord.id));

        // Verify OTP
        const isValid = await comparePassword(otp, otpRecord.otpHash);

        if (isValid) {
            // Mark as verified
            await db.update(otpVerification)
                .set({
                    verified: true,
                    verifiedAt: new Date().toISOString(),
                })
                .where(eq(otpVerification.id, otpRecord.id));

            // Update booking
            await db.update(booking)
                .set({
                    otpVerified: true,
                    otpVerifiedAt: new Date().toISOString(),
                })
                .where(eq(booking.id, bookingId));

            return true;
        }

        return false;
    }

    /**
     * Check if OTP is verified for booking
     */
    async isOTPVerified(bookingId: string): Promise<boolean> {
        const result = await db.query.booking.findFirst({
            where: eq(booking.id, bookingId),
            columns: {
                otpVerified: true,
            },
        });

        return result?.otpVerified || false;
    }
}

export default new OTPService();
