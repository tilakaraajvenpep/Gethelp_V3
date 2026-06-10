import crypto from 'crypto';
import { db } from '../db';
import { booking, service, addon, bookingAddon, bookingEvent, technician, technicianCancellation, payout, bookingOffer, payment } from '../db/schema';
import { eq, and, inArray, sql, desc, isNull, ne } from 'drizzle-orm';
import { BookingStatus, BookingEventType } from '../db/schema';
import { generateBookingNumber, formatDateYYYYMMDD } from '../utils/helpers';
import { geocodeAddress } from '../utils/geocoder';
import TechnicianMatchingService from './TechnicianMatchingService';
import WebhookService from './WebhookService';
import OTPService from './OTPService';
import PricingService from './PricingService';
import logger from '../config/logger';
import WebSocketService from './WebSocketService';
import TechnicianAvailabilityService from './TechnicianAvailabilityService';
import { eventBus } from '../utils/eventBus';
import { CandidateFinder } from '../engines/technician-allocation/utils/CandidateFinder';
import { ConflictValidator } from '../engines/technician-allocation/validators/ConflictValidator';
import { TechnicianAllocationEngine } from '../engines/technician-allocation/TechnicianAllocationEngine';


export type TechnicianCancelReasonType =
    | 'EMERGENCY'
    | 'VEHICLE_ISSUE'
    | 'OUT_OF_SERVICE_AREA'
    | 'SAFETY_ISSUE'
    | 'DOUBLE_BOOKED'
    | 'OTHER';

// Statuses from which a technician may cancel
const CANCELLABLE_STATUSES = ['ASSIGNED', 'CONFIRMED'] as const;

export interface CreateBookingData {
    tenantId: string;
    customerId: string;
    serviceId: string;
    scheduledDate: Date;
    scheduledTime: string;
    serviceAddress: string;
    serviceLatitude?: number | null;
    serviceLongitude?: number | null;
    landmark?: string | null;
    locationSource?: string | null;
    customerNotes?: string;
    technicianId?: string;
    addonIds?: string[];
    paymentMode?: 'ONLINE' | 'OFFLINE';
}

export class BookingService {
    /**
     * Create a new booking
     */
    async createBooking(data: CreateBookingData): Promise<any> {
        // Get service details
        const serviceRecord = await db.query.service.findFirst({
            where: eq(service.id, data.serviceId),
        });

        if (!serviceRecord) {
            throw new Error('Service not found');
        }

        // Generate booking number
        const bookingNumber = generateBookingNumber();

        // Get selected addons
        const addons = data.addonIds && data.addonIds.length > 0 
            ? await db.query.addon.findMany({
                where: and(
                     inArray(addon.id, data.addonIds),
                     eq(addon.serviceId, data.serviceId),
                     eq(addon.isActive, true)
                )
            })
            : [];

        const addonsTotal = addons.reduce((sum, addonItem) => sum + addonItem.price, 0);
        const subtotal = serviceRecord.basePrice + addonsTotal;
        const taxAmount = 0; 
        const totalAmount = subtotal + taxAmount;

        const safetyBuffer = serviceRecord.bufferTime || 0;
        const travelBuffer = serviceRecord.travelBuffer !== undefined ? serviceRecord.travelBuffer : 30;
        const addonsDuration = addons.reduce((sum, addonItem) => sum + (addonItem.duration || 0), 0);
        const totalDuration = (serviceRecord.baseDuration || 60) + addonsDuration;
        const totalBookingDuration = totalDuration + safetyBuffer + travelBuffer;

        const yyyymmdd = formatDateYYYYMMDD(data.scheduledDate);
        const scheduledStart = new Date(`${yyyymmdd}T${data.scheduledTime}:00+05:30`);
        const reservedUntil = new Date(scheduledStart.getTime() + totalBookingDuration * 60 * 1000);

        const bookingId = crypto.randomUUID();

        let serviceLatitude = data.serviceLatitude;
        let serviceLongitude = data.serviceLongitude;

        if ((serviceLatitude === undefined || serviceLatitude === null || serviceLongitude === undefined || serviceLongitude === null) && data.serviceAddress) {
            try {
                const coords = await geocodeAddress(data.serviceAddress);
                if (coords) {
                    serviceLatitude = coords.latitude;
                    serviceLongitude = coords.longitude;
                    logger.info(`Successfully geocoded address on backend fallback: "${data.serviceAddress}" -> (${serviceLatitude}, ${serviceLongitude})`);
                }
            } catch (err: any) {
                logger.error(`Failed to geocode address on backend fallback: ${err.message || err}`);
            }
        }

        // Create booking inside transaction since we have to insert addons separately
        await db.transaction(async (tx) => {
            const initialStatus = data.paymentMode === 'OFFLINE' ? 'CONFIRMED' : (data.technicianId ? 'ASSIGNED' : 'PENDING');
            await tx.insert(booking).values({
                id: bookingId,
                customerId: data.customerId,
                serviceId: data.serviceId,
                technicianId: data.technicianId || null,
                bookingNumber,
                scheduledDate: data.scheduledDate.toISOString(),
                scheduledTime: data.scheduledTime,
                reservedUntil: reservedUntil.toISOString(),
                travelBuffer,
                safetyBuffer,
                serviceAddress: data.serviceAddress,
                serviceLatitude: serviceLatitude || null,
                serviceLongitude: serviceLongitude || null,
                landmark: data.landmark || null,
                locationSource: data.locationSource || 'MANUAL',
                customerNotes: data.customerNotes || null,
                basePrice: serviceRecord.basePrice,
                baseDuration: serviceRecord.baseDuration,
                addonsDuration,
                totalDuration,
                hourlyRate: serviceRecord.hourlyRate,
                addonsTotal,
                subtotal,
                taxAmount,
                totalAmount,
                depositAmount: serviceRecord.requiresDeposit ? serviceRecord.depositAmount : 0,
                status: initialStatus,
                updatedAt: new Date().toISOString(),
            });

            if (addons.length > 0) {
                await tx.insert(bookingAddon).values(
                    addons.map(addonItem => ({
                        id: crypto.randomUUID(),
                        bookingId,
                        addonId: addonItem.id,
                        price: addonItem.price,
                        quantity: 1,
                        status: 'APPROVED' as const,
                    }))
                );
            }

            // Create booking event (moved inside transaction)
            await tx.insert(bookingEvent).values({
                id: crypto.randomUUID(),
                bookingId: bookingId,
                eventType: data.paymentMode === 'OFFLINE' ? 'CONFIRMED' : 'CREATED',
                description: data.paymentMode === 'OFFLINE' ? 'Booking confirmed (Pay Offline)' : 'Booking created',
            });

            if (data.paymentMode === 'OFFLINE') {
                const tenantRecord = await tx.query.tenant.findFirst();
                await tx.insert(payment).values({
                    id: crypto.randomUUID(),
                    bookingId: bookingId,
                    amount: totalAmount,
                    currency: tenantRecord?.currency || 'INR',
                    paymentMethod: 'FULL_PAYMENT',
                    paymentMode: 'CASH',
                    status: 'PENDING',
                    updatedAt: new Date().toISOString(),
                });
            }

            // Explicitly sync technician availability since Prisma middleware is removed (moved inside transaction)
            if (data.technicianId) {
                await TechnicianAvailabilityService.syncFromBookingStatus(data.technicianId, initialStatus, tx);
            }
        });

        // Fetch booking details
        const bookingRecord = await db.query.booking.findFirst({
            where: eq(booking.id, bookingId),
            with: {
                customer: true,
                service: true,
                technician: true,
                bookingAddons: {
                    with: {
                        addon: true
                    }
                }
            },
        });

        if (!bookingRecord) {
            throw new Error('Failed to create booking');
        }

        // Map for backwards compatibility
        const mappedBooking = {
            ...bookingRecord,
            addons: bookingRecord.bookingAddons,
        };

        // Try to auto-assign technician if not manually picked - notify eligible candidates
        if (!data.technicianId) {
            try {
                // Find candidates using CandidateFinder
                const candidates = await CandidateFinder.findCandidates(
                    data.tenantId || 'demo-tenant-uuid',
                    data.serviceId,
                    serviceLatitude || null,
                    serviceLongitude || null,
                    data.scheduledDate,
                    data.scheduledTime
                );

                const expiresAt = new Date(Date.now() + 90 * 1000).toISOString(); // 90 seconds expiry

                // Create BookingOffer records
                for (const candidate of candidates) {
                    await db.insert(bookingOffer).values({
                        id: crypto.randomUUID(),
                        bookingId: bookingRecord.id,
                        technicianId: candidate.technicianId,
                        status: 'PENDING',
                        expiresAt,
                        createdAt: new Date().toISOString()
                    });

                    // Send the real-time event targeted via WebSocket
                    WebSocketService.sendToTechnician(candidate.technicianId, {
                        event: 'NEW_BOOKING_REQUEST',
                        data: {
                            bookingId: bookingRecord.id,
                            bookingNumber: bookingRecord.bookingNumber,
                            expiresAt,
                            serviceType: serviceRecord.name,
                            budget: totalAmount,
                            distance: candidate.distance,
                        }
                    });
                }

                logger.info(`Notified ${candidates.length} candidate technicians for booking ${bookingRecord.bookingNumber}`);
            } catch (err: any) {
                logger.error(`Failed to find or notify candidates for booking ${bookingRecord.bookingNumber}: ${err.message}`);
            }
        } else if (data.technicianId) {
            // Send notification to the manually picked technician
            await WebhookService.notifyTechnicianAssignment(bookingRecord.id);
        }


        logger.info(`Booking created: ${bookingRecord.bookingNumber}`);

        // Emit BookingCreated event for cross-tenant analytics
        eventBus.emit('BookingCreated', {
            tenantId: data.tenantId || 'demo-tenant-uuid',
            bookingId: bookingRecord.id,
            date: bookingRecord.scheduledDate
        });

        return mappedBooking;
    }

    /**
     * Update booking status
     */
    async updateBookingStatus(
        bookingId: string,
        status: BookingStatus,
        metadata?: any
    ): Promise<void> {
        // Fetch booking to get technicianId before updating status
        const bookingRecord = await db.query.booking.findFirst({
            where: eq(booking.id, bookingId),
            columns: { technicianId: true },
        });

        await db.update(booking)
            .set({
                status,
                updatedAt: new Date().toISOString(),
            })
            .where(eq(booking.id, bookingId));

        // Sync technician availability explicitly
        if (bookingRecord?.technicianId) {
            await TechnicianAvailabilityService.syncFromBookingStatus(bookingRecord.technicianId, status);
        }

        // Create booking event
        const eventTypeMap: Record<BookingStatus, BookingEventType> = {
            PENDING: 'CREATED',
            ASSIGNED: 'ASSIGNED',
            CONFIRMED: 'CONFIRMED',
            TECHNICIAN_REACHED: 'TECHNICIAN_REACHED',
            IN_PROGRESS: 'STARTED',
            COMPLETED: 'COMPLETED',
            CANCELLED: 'CANCELLED',
            DISPUTED: 'DISPUTED',
            REASSIGNING: 'ASSIGNED',
            ESCALATION_REQUIRED: 'DISPUTED',
        };

        await db.insert(bookingEvent).values({
            id: crypto.randomUUID(),
            bookingId,
            eventType: eventTypeMap[status],
            description: `Booking status changed to ${status}`,
            metadata: metadata || null,
        });

        logger.info(`Booking ${bookingId} status updated to ${status}`);

        // Emit BookingCompleted event for cross-tenant analytics
        if (status === 'COMPLETED') {
            try {
                const tenantRecord = await db.query.tenant.findFirst();
                const fullBooking = await db.query.booking.findFirst({
                    where: eq(booking.id, bookingId),
                    columns: { scheduledDate: true }
                });
                if (tenantRecord && fullBooking) {
                    eventBus.emit('BookingCompleted', {
                        tenantId: tenantRecord.id,
                        bookingId,
                        date: fullBooking.scheduledDate
                    });
                }
            } catch (err) {
                logger.error('Failed to emit BookingCompleted event:', err);
            }
        }
    }

    /**
     * Technician accepts booking
     */
    async technicianAccept(bookingId: string, technicianId: string): Promise<void> {
        const bookingRecord = await db.query.booking.findFirst({
            where: eq(booking.id, bookingId),
        });

        if (!bookingRecord) {
            throw new Error('Booking not found');
        }

        await db.transaction(async (tx) => {
            // Re-validate availability/conflicts inside transaction
            const conflictCheck = await ConflictValidator.checkConflict(
                technicianId,
                new Date(bookingRecord.scheduledDate),
                bookingRecord.scheduledTime,
                bookingRecord.serviceId,
                undefined,
                tx
            );
            if (conflictCheck.hasConflict) {
                throw new Error(conflictCheck.error || 'Schedule conflict detected');
            }

            // Verify offer exists, is pending, and has not expired server-side
            const offer = await tx.query.bookingOffer.findFirst({
                where: and(
                    eq(bookingOffer.bookingId, bookingId),
                    eq(bookingOffer.technicianId, technicianId),
                    eq(bookingOffer.status, 'PENDING'),
                    sql`${bookingOffer.expiresAt} > ${new Date().toISOString()}`
                )
            });

            if (!offer) {
                throw new Error('Offer has expired or is no longer valid');
            }

            // Atomic claim update
            const updated = await tx.update(booking)
                .set({
                    technicianId,
                    status: 'CONFIRMED',
                    updatedAt: new Date().toISOString()
                })
                .where(and(
                    eq(booking.id, bookingId),
                    isNull(booking.technicianId)
                ));

            if (updated.rowCount === 0) {
                throw new Error('This service has already been claimed by another technician');
            }

            // Update booking offer status to ACCEPTED
            await tx.update(bookingOffer)
                .set({ status: 'ACCEPTED' })
                .where(and(
                    eq(bookingOffer.bookingId, bookingId),
                    eq(bookingOffer.technicianId, technicianId)
                ));

            // Terminal state cleanup: mark other offers for this booking as CLAIMED_BY_OTHER
            await tx.update(bookingOffer)
                .set({ status: 'CLAIMED_BY_OTHER' })
                .where(and(
                    eq(bookingOffer.bookingId, bookingId),
                    ne(bookingOffer.technicianId, technicianId)
                ));

            // Log event inside transaction
            await tx.insert(bookingEvent).values({
                id: crypto.randomUUID(),
                bookingId,
                eventType: 'ACCEPTED',
                description: 'Technician accepted the booking',
            });
        });

        // Query all other candidates who were offered this booking to send dismissal alert
        const otherOffers = await db.query.bookingOffer.findMany({
            where: and(
                eq(bookingOffer.bookingId, bookingId),
                ne(bookingOffer.technicianId, technicianId)
            )
        });

        // Send dismissal event BOOKING_CLAIMED to other technicians
        for (const otherOffer of otherOffers) {
            WebSocketService.sendToTechnician(otherOffer.technicianId, {
                event: 'BOOKING_CLAIMED',
                data: { bookingId }
            });
        }
    }


    /**
     * Technician rejects booking (pre-accept)
     */
    async technicianReject(bookingId: string, technicianId: string, reason?: string): Promise<void> {
        // Set offer status to DECLINED if it exists
        await db.update(bookingOffer)
            .set({ status: 'DECLINED' })
            .where(and(
                eq(bookingOffer.bookingId, bookingId),
                eq(bookingOffer.technicianId, technicianId)
            ));

        await db.insert(bookingEvent).values({
            id: crypto.randomUUID(),
            bookingId,
            eventType: 'REJECTED',
            description: `Technician rejected the booking${reason ? `: ${reason}` : ''}`,
        });

        // Try to reassign to another technician
        const newTechnicianId = await TechnicianMatchingService.reassignTechnician(
            bookingId,
            technicianId
        );

        if (newTechnicianId) {
            await WebhookService.notifyTechnicianAssignment(bookingId);
        } else {
            // No technicians available
            await this.updateBookingStatus(bookingId, 'PENDING');
        }
    }


    /**
     * Technician explicitly cancels a booking they had already accepted/confirmed.
     */
    async technicianCancel(
        bookingId: string,
        technicianId: string,
        reasonType: TechnicianCancelReasonType = 'OTHER',
        note?: string
    ): Promise<{
        reassigned: boolean;
        escalated: boolean;
        newTechnicianId: string | null;
        message: string;
    }> {
        // ── 1. Fetch & validate booking ──────────────────────────────────
        const bookingRecord = await db.query.booking.findFirst({
            where: eq(booking.id, bookingId),
        });

        if (!bookingRecord) {
            throw new Error('Booking not found');
        }

        if (!(CANCELLABLE_STATUSES as readonly string[]).includes(bookingRecord.status)) {
            throw new Error(
                `Cannot cancel booking in status "${bookingRecord.status}". Only ASSIGNED or CONFIRMED bookings can be cancelled by technician.`
            );
        }

        // ── 2. Race condition guard ──
        if (bookingRecord.technicianId !== technicianId) {
            throw new Error('You are not the assigned technician for this booking.');
        }

        const now = new Date();
        
        let reassigned = false;
        let escalated = false;
        let finalNewTechnicianId: string | null = null;
        let message = '';

        // ── 3. Atomic transaction covering all operations ────────────────
        await db.transaction(async (tx) => {
            // Row-level lock
            await tx.execute(sql`SELECT id FROM "Booking" WHERE id = ${bookingId} FOR UPDATE`);

            // Re-read inside transaction
            const locked = await tx.query.booking.findFirst({
                where: eq(booking.id, bookingId),
            });

            if (!locked || locked.technicianId !== technicianId) {
                throw new Error('Concurrent modification detected. Please retry.');
            }

            // Sync cancelling technician availability to available/idle inside transaction
            await TechnicianAvailabilityService.syncFromBookingStatus(technicianId, 'CANCELLED', tx);

            // Fetch previous cancellations for loop prevention
            const pastCancellations = await tx.query.technicianCancellation.findMany({
                where: eq(technicianCancellation.bookingId, bookingId),
            });
            const pastCancelledIds = pastCancellations.map(c => c.technicianId).filter(Boolean) as string[];

            const attemptedTechnicianIds = [...pastCancelledIds, technicianId];
            const currentAttempts = locked.reassignmentAttempts;
            const maxAttempts = locked.maxReassignmentAttempts ?? 3;
            const nextAttempts = currentAttempts + 1;
            const escalate = nextAttempts > maxAttempts;

            // Transition status
            await tx.update(booking)
                .set({
                    status: escalate ? 'ESCALATION_REQUIRED' : 'REASSIGNING',
                    technicianId: null,
                    cancelledByTechnicianId: technicianId,
                    reassignmentAttempts: nextAttempts,
                    updatedAt: new Date().toISOString(),
                })
                .where(eq(booking.id, bookingId));

            // Log event
            await tx.insert(bookingEvent).values({
                id: crypto.randomUUID(),
                bookingId,
                eventType: 'TECHNICIAN_CANCELLED',
                description: `Technician cancelled (Attempt ${nextAttempts}/${maxAttempts}). Reason: ${reasonType}${note ? ` — ${note}` : ''}.`,
                metadata: {
                    technicianId,
                    reasonType,
                    note: note || null,
                    attemptNumber: nextAttempts,
                },
            });

            // Create cancellation audit record
            await tx.insert(technicianCancellation).values({
                id: crypto.randomUUID(),
                bookingId,
                technicianId,
                reasonType,
                note: note || null,
                attemptNumber: nextAttempts,
            });

            if (escalate) {
                escalated = true;
                message = `Booking escalated for manual review after ${maxAttempts} failed reassignment attempts.`;

                await tx.insert(bookingEvent).values({
                    id: crypto.randomUUID(),
                    bookingId,
                    eventType: 'REASSIGNMENT_FAILED',
                    description: `Max reassignment attempts (${maxAttempts}) exceeded. Booking escalated for manual review.`,
                    metadata: { attempts: nextAttempts, maxAttempts },
                });

                // Update cancellation audit record with outcome
                await tx.update(technicianCancellation)
                    .set({ wasReassigned: false })
                    .where(and(
                        eq(technicianCancellation.bookingId, bookingId),
                        eq(technicianCancellation.technicianId, technicianId),
                        eq(technicianCancellation.attemptNumber, nextAttempts)
                    ));
                
                return;
            }

            // Run smart allocation inside transaction
            const allocationResponse = await TechnicianAllocationEngine.allocate({
                bookingId,
                strategyType: 'AUTO_ASSIGN',
                excludeTechnicianId: technicianId,
                attemptedTechnicianIds,
            }, tx);

            if (allocationResponse.success && allocationResponse.technicianId) {
                reassigned = true;
                finalNewTechnicianId = allocationResponse.technicianId;
                message = `Booking cancelled and reassigned to next available technician. Original price ₹${locked.totalAmount} preserved.`;

                await tx.insert(bookingEvent).values({
                    id: crypto.randomUUID(),
                    bookingId,
                    eventType: 'TECHNICIAN_REASSIGNED',
                    description: `Booking reassigned to technician ${finalNewTechnicianId} at original price ₹${locked.totalAmount}.`,
                    metadata: {
                        previousTechnicianId: technicianId,
                        newTechnicianId: finalNewTechnicianId,
                        pricingPreserved: {
                            basePrice: locked.basePrice,
                            subtotal: locked.subtotal,
                            totalAmount: locked.totalAmount,
                        },
                    },
                });

                // Update cancellation audit record
                await tx.update(technicianCancellation)
                    .set({ wasReassigned: true, reassignedTo: finalNewTechnicianId })
                    .where(and(
                        eq(technicianCancellation.bookingId, bookingId),
                        eq(technicianCancellation.technicianId, technicianId),
                        eq(technicianCancellation.attemptNumber, nextAttempts)
                    ));
            } else {
                // Allocation failed - update booking status to fall back to 'PENDING' inside tx
                message = 'No available technician found. Booking returned to pending queue with original pricing.';

                await tx.update(booking)
                    .set({
                        status: 'PENDING',
                        technicianId: null,
                        updatedAt: new Date().toISOString(),
                    })
                    .where(eq(booking.id, bookingId));

                await tx.insert(bookingEvent).values({
                    id: crypto.randomUUID(),
                    bookingId,
                    eventType: 'REASSIGNMENT_FAILED',
                    description: `No available technician found after cancellation (attempt ${nextAttempts}). Booking returned to pending queue.`,
                    metadata: { attemptNumber: nextAttempts },
                });

                // Update cancellation audit record
                await tx.update(technicianCancellation)
                    .set({ wasReassigned: false })
                    .where(and(
                        eq(technicianCancellation.bookingId, bookingId),
                        eq(technicianCancellation.technicianId, technicianId),
                        eq(technicianCancellation.attemptNumber, nextAttempts)
                    ));
            }
        });

        // ── 4. Update technician reliability score (outside transaction) ──
        try {
            await this.updateTechnicianReliability(technicianId, now);
        } catch (relErr) {
            logger.error(`Failed to update reliability for technician ${technicianId}:`, relErr);
        }

        // ── 5. Broadcast real-time events & notifications (outside transaction) ──
        WebSocketService.broadcast({
            event: 'BOOKING_REASSIGNING',
            data: {
                bookingId,
                bookingNumber: bookingRecord.bookingNumber,
                message: 'Your technician is unavailable. We are finding the next available technician.',
            },
        });

        if (escalated) {
            WebSocketService.broadcast({
                event: 'BOOKING_ESCALATED',
                data: {
                    bookingId,
                    bookingNumber: bookingRecord.bookingNumber,
                    message: 'Booking moved to manual review — admin has been alerted.',
                },
            });
            logger.warn(`Booking ${bookingId} escalated after cancellation.`);
        } else if (reassigned && finalNewTechnicianId) {
            // Notify new technician via webhook
            await WebhookService.notifyTechnicianAssignment(bookingId);

            // Broadcast real-time update
            WebSocketService.broadcast({
                event: 'BOOKING_REASSIGNED',
                data: {
                    bookingId,
                    bookingNumber: bookingRecord.bookingNumber,
                    newTechnicianId: finalNewTechnicianId,
                    message: 'A new technician has been assigned to your booking.',
                },
            });
            logger.info(`Booking ${bookingId} successfully reassigned from ${technicianId} to ${finalNewTechnicianId}.`);
        } else {
            // Reopened/Pending queue
            const updatedBooking = await db.query.booking.findFirst({
                where: eq(booking.id, bookingId),
                with: {
                    service: true,
                    customer: true,
                },
            });

            WebSocketService.broadcast({
                event: 'BOOKING_REOPENED',
                data: updatedBooking,
            });
            logger.info(`Booking ${bookingId} returned to PENDING status after technician cancellation.`);
        }

        return {
            reassigned,
            escalated,
            newTechnicianId: finalNewTechnicianId,
            message,
        };
    }

    /**
     * Updates technician reliability score and cancellation stats.
     */
    private async updateTechnicianReliability(technicianId: string, cancelledAt: Date): Promise<void> {
        const technicianRecord = await db.query.technician.findFirst({
            where: eq(technician.id, technicianId),
            columns: { cancellationCount: true, reliabilityScore: true },
        });

        if (!technicianRecord) return;

        const newCount = (technicianRecord.cancellationCount || 0) + 1;
        const newScore = Math.max(0, (technicianRecord.reliabilityScore ?? 100) - 5);

        await db.update(technician)
            .set({
                cancellationCount: newCount,
                lastCancellationAt: cancelledAt.toISOString(),
                reliabilityScore: newScore,
                updatedAt: new Date().toISOString(),
            })
            .where(eq(technician.id, technicianId));

        logger.info(`Technician ${technicianId} reliability updated: score=${newScore}, count=${newCount}`);
    }

    /**
     * Mark technician as reached
     */
    async technicianReached(bookingId: string): Promise<void> {
        await db.update(booking)
            .set({
                status: 'TECHNICIAN_REACHED',
                technicianReachedAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
            })
            .where(eq(booking.id, bookingId));

        await db.insert(bookingEvent).values({
            id: crypto.randomUUID(),
            bookingId,
            eventType: 'TECHNICIAN_REACHED',
            description: 'Technician reached the location',
        });
    }

    /**
     * Start job
     */
    async startJob(bookingId: string): Promise<void> {
        await db.update(booking)
            .set({
                status: 'IN_PROGRESS',
                startedAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
            })
            .where(eq(booking.id, bookingId));

        await db.insert(bookingEvent).values({
            id: crypto.randomUUID(),
            bookingId,
            eventType: 'STARTED',
            description: 'Job started',
        });
    }

    /**
     * Update progress
     */
    async updateProgress(bookingId: string, subStatus: string): Promise<void> {
        const milestoneMap: Record<string, number> = {
            'Booking Accepted':     0,
            'Travelling':           0,
            'Reached Location':     0,
            'Inspection Started':   0,
            'Inspection Completed': 0,
            'Work Started':         0,
            '25% Completed':       25,
            '50% Completed':       50,
            '75% Completed':       75,
            'Completed':          100,
        };

        const progressPercent = milestoneMap[subStatus] ?? 0;

        // Derive BookingStatus
        let newStatus: BookingStatus | null = null;
        if (subStatus === 'Booking Accepted') newStatus = 'CONFIRMED';
        else if (subStatus === 'Travelling') newStatus = 'CONFIRMED';
        else if (subStatus === 'Reached Location') newStatus = 'TECHNICIAN_REACHED';
        else if (['Inspection Started', 'Inspection Completed', 'Work Started',
                  '25% Completed', '50% Completed', '75% Completed'].includes(subStatus)) {
            newStatus = 'IN_PROGRESS';
        }

        const bookingRecord = await db.query.booking.findFirst({
            where: eq(booking.id, bookingId),
            with: {
                technician: true,
                service: true,
            },
        });

        if (!bookingRecord) throw new Error('Booking not found');

        const baseDuration: number = bookingRecord.basePrice ? bookingRecord.baseDuration : (bookingRecord.service?.baseDuration || 60);
        const expLevel = bookingRecord.technician?.experienceLevel ?? 'INTERMEDIATE';
        const multiplierMap: Record<string, number> = { NOVICE: 1.2, INTERMEDIATE: 1.0, EXPERT: 0.8 };
        const multiplier = multiplierMap[expLevel] ?? 1.0;
        const estimatedMinutesLeft = Math.round(baseDuration * (1 - progressPercent / 100) * multiplier);

        await db.update(booking)
            .set({
                subStatus,
                progressPercent,
                estimatedMinutesLeft,
                ...(newStatus ? { status: newStatus } : {}),
                updatedAt: new Date().toISOString(),
            })
            .where(eq(booking.id, bookingId));

        await db.insert(bookingEvent).values({
            id: crypto.randomUUID(),
            bookingId,
            eventType: 'STARTED',
            description: subStatus,
            metadata: { progressPercent, estimatedMinutesLeft },
        });

        logger.info(`Booking ${bookingId} progress updated: ${subStatus} (${progressPercent}%)`);
    }

    /**
     * Request addon
     */
    async requestAddon(bookingId: string, addonId: string, quantity: number = 1): Promise<string> {
        const addonRecord = await db.query.addon.findFirst({
            where: eq(addon.id, addonId),
        });

        if (!addonRecord) {
            throw new Error('Addon not found');
        }

        const newBookingAddonId = crypto.randomUUID();
        await db.insert(bookingAddon).values({
            id: newBookingAddonId,
            bookingId,
            addonId,
            quantity,
            price: addonRecord.price,
            status: 'PENDING',
        });

        await db.insert(bookingEvent).values({
            id: crypto.randomUUID(),
            bookingId,
            eventType: 'ADDON_REQUESTED',
            description: `Addon requested: ${addonRecord.name}`,
            metadata: {
                addonId,
                quantity,
                price: addonRecord.price,
            },
        });

        // Send webhook
        await WebhookService.requestAddonApproval(bookingId, newBookingAddonId);

        return newBookingAddonId;
    }

    /**
     * Approve addon
     */
    async approveAddon(bookingAddonId: string): Promise<void> {
        await db.update(bookingAddon)
            .set({
                status: 'APPROVED',
                respondedAt: new Date().toISOString(),
            })
            .where(eq(bookingAddon.id, bookingAddonId));

        const bAddon = await db.query.bookingAddon.findFirst({
            where: eq(bookingAddon.id, bookingAddonId),
        });

        if (!bAddon) throw new Error('Booking addon not found');

        await db.insert(bookingEvent).values({
            id: crypto.randomUUID(),
            bookingId: bAddon.bookingId,
            eventType: 'ADDON_APPROVED',
            description: 'Addon approved by customer',
            metadata: {
                bookingAddonId,
            },
        });

        // Recalculate pricing
        const pricing = await PricingService.calculateBookingPrice(bAddon.bookingId);
        await db.update(booking)
            .set({
                addonsTotal: pricing.addonsTotal,
                subtotal: pricing.subtotal,
                taxAmount: pricing.taxAmount,
                totalAmount: pricing.totalAmount,
                updatedAt: new Date().toISOString(),
            })
            .where(eq(booking.id, bAddon.bookingId));
    }

    /**
     * Reject addon
     */
    async rejectAddon(bookingAddonId: string): Promise<void> {
        await db.update(bookingAddon)
            .set({
                status: 'REJECTED',
                respondedAt: new Date().toISOString(),
            })
            .where(eq(bookingAddon.id, bookingAddonId));

        const bAddon = await db.query.bookingAddon.findFirst({
            where: eq(bookingAddon.id, bookingAddonId),
        });

        if (!bAddon) throw new Error('Booking addon not found');

        await db.insert(bookingEvent).values({
            id: crypto.randomUUID(),
            bookingId: bAddon.bookingId,
            eventType: 'ADDON_REJECTED',
            description: 'Addon rejected by customer',
            metadata: {
                bookingAddonId,
            },
        });

        // Recalculate pricing
        const pricing = await PricingService.calculateBookingPrice(bAddon.bookingId);
        await db.update(booking)
            .set({
                addonsTotal: pricing.addonsTotal,
                subtotal: pricing.subtotal,
                taxAmount: pricing.taxAmount,
                totalAmount: pricing.totalAmount,
                updatedAt: new Date().toISOString(),
            })
            .where(eq(booking.id, bAddon.bookingId));
    }

    /**
     * Complete job
     */
    async completeJob(bookingId: string, actualDurationMinutes: number, technicianNotes?: string): Promise<string> {
        // Update pricing
        await PricingService.updateBookingPricing(bookingId, actualDurationMinutes);

        // Generate OTP
        const otp = await OTPService.createOTP(bookingId);

        // Update booking
        await db.update(booking)
            .set({
                completedAt: new Date().toISOString(),
                technicianNotes: technicianNotes || null,
                updatedAt: new Date().toISOString(),
            })
            .where(eq(booking.id, bookingId));

        await db.insert(bookingEvent).values({
            id: crypto.randomUUID(),
            bookingId,
            eventType: 'COMPLETED',
            description: 'Job completed, awaiting OTP verification',
        });

        // Send OTP
        await WebhookService.sendOTP(bookingId, otp);

        return otp;
    }

    /**
     * Verify OTP and finalize booking
     */
    async verifyAndFinalize(bookingId: string, otp: string): Promise<boolean> {
        const isValid = await OTPService.verifyOTP(bookingId, otp);

        if (isValid) {
            await this.updateBookingStatus(bookingId, 'COMPLETED');

            await db.insert(bookingEvent).values({
                id: crypto.randomUUID(),
                bookingId,
                eventType: 'OTP_VERIFIED',
                description: 'OTP verified successfully',
            });

            return true;
        }

        return false;
    }

    /**
     * Cancel booking
     */
    async cancelBooking(bookingId: string, reason?: string): Promise<void> {
        // Fetch booking to get technicianId before updating status
        const bookingRecord = await db.query.booking.findFirst({
            where: eq(booking.id, bookingId),
            columns: { technicianId: true },
        });

        await db.update(booking)
            .set({
                status: 'CANCELLED',
                cancelledAt: new Date().toISOString(),
                cancellationReason: reason || null,
                updatedAt: new Date().toISOString(),
            })
            .where(eq(booking.id, bookingId));

        // Sync technician availability explicitly to free them up
        if (bookingRecord?.technicianId) {
            await TechnicianAvailabilityService.syncFromBookingStatus(bookingRecord.technicianId, 'CANCELLED');
        }

        await db.insert(bookingEvent).values({
            id: crypto.randomUUID(),
            bookingId,
            eventType: 'CANCELLED',
            description: `Booking cancelled${reason ? `: ${reason}` : ''}`,
        });
    }

    /**
     * Reopen a completed or cancelled booking
     */
    async reopenBooking(bookingId: string): Promise<void> {
        const bookingRecord = await db.query.booking.findFirst({
            where: eq(booking.id, bookingId),
            with: {
                payments: {
                    with: {
                        payouts: true,
                    }
                }
            }
        });

        if (!bookingRecord) throw new Error('Booking not found');

        // Revert status
        await db.update(booking)
            .set({
                status: 'IN_PROGRESS',
                completedAt: null,
                cancelledAt: null,
                otpVerified: false,
                updatedAt: new Date().toISOString(),
            })
            .where(eq(booking.id, bookingId));

        // If there's a pending payout, delete it to prevent double payment later
        for (const paymentRecord of bookingRecord.payments) {
            for (const payoutRecord of paymentRecord.payouts) {
                if (payoutRecord.status === 'PENDING') {
                    await db.delete(payout).where(eq(payout.id, payoutRecord.id));
                }
            }
        }

        await db.insert(bookingEvent).values({
            id: crypto.randomUUID(),
            bookingId,
            eventType: 'RESUMED',
            description: 'Booking session restored by administrator. Pending payouts (if any) were voided.',
        });

        logger.info(`Booking ${bookingId} reopened/restored`);
    }

    /**
     * Get booking details
     */
    async getBooking(bookingId: string): Promise<any> {
        const result = await db.query.booking.findFirst({
            where: eq(booking.id, bookingId),
            with: {
                customer: true,
                service: true,
                technician: true,
                bookingAddons: {
                    with: {
                        addon: true,
                    },
                },
                bookingEvents: {
                    orderBy: [desc(bookingEvent.createdAt)],
                },
                payments: true,
            },
        });

        if (result) {
            // Map fields for backward compatibility
            const mappedResult = {
                ...result,
                addons: result.bookingAddons,
                events: result.bookingEvents,
            };
            return mappedResult;
        }

        return null;
    }
}

export default new BookingService();
