import { Request, Response } from 'express';
import crypto from 'crypto';
import { db } from '../db';
import { 
    customer as customerTable, 
    booking as bookingTable, 
    bookingEvent as bookingEventTable, 
    technician as technicianTable, 
    service as serviceTable, 
    addon as addonTable, 
    bookingBid as bookingBidTable, 
    technicianAvailability as technicianAvailabilityTable,
    technicianService as technicianServiceTable
} from '../db/schema';
import { eq, and, inArray, desc, asc, sql, isNull, gte, or } from 'drizzle-orm';
import { TenantRequest } from '../middleware/tenant';
import BookingService, { TechnicianCancelReasonType } from '../services/BookingService';
import TechnicianMatchingService from '../services/TechnicianMatchingService';
import { TechnicianAllocationEngine } from '../engines/technician-allocation/TechnicianAllocationEngine';
import { ConflictValidator } from '../engines/technician-allocation/validators/ConflictValidator';
import { CapacityValidator } from '../engines/technician-allocation/validators/CapacityValidator';
import { isTimeInRange, getWeekStartDate, formatDateYYYYMMDD } from '../utils/helpers';
import logger from '../config/logger';
import { LeaveUtils } from '../utils/leaveUtils';

const VALID_CANCEL_REASONS: TechnicianCancelReasonType[] = [
    'EMERGENCY', 'VEHICLE_ISSUE', 'OUT_OF_SERVICE_AREA', 'SAFETY_ISSUE', 'DOUBLE_BOOKED', 'OTHER'
];


class BookingController {
    /**
     * Create a new booking
     */
    async createBooking(req: TenantRequest, res: Response): Promise<void> {
        try {
            logger.info('Received booking request:', req.body);
            let { 
                customerId, 
                customerName, 
                customerPhone, 
                customerEmail, 
                serviceId, 
                scheduledDate, 
                scheduledTime, 
                serviceAddress, 
                serviceLatitude, 
                serviceLongitude, 
                landmark,
                locationSource,
                customerNotes,
                technicianId,
                addonIds,
                paymentMode
            } = req.body;

            let previousPenalty = 0;
            // Check if customer has pending penalty to roll into this booking
            if (customerId) {
                const customer = await db.query.customer.findFirst({
                    where: eq(customerTable.id, customerId)
                });
                
                if (customer && customer.isBlocked) {
                    res.status(403).json({
                        success: false,
                        error: 'Your account has been suspended/blocked. Please contact customer support.'
                    });
                    return;
                }
                
                if (customer && customer.cancellationPenalty > 0) {
                    previousPenalty = customer.cancellationPenalty;
                }
            }

            // Handle guest booking
            if (!customerId && customerPhone) {
                // Check if customer exists
                let customer = await db.query.customer.findFirst({
                    where: eq(customerTable.phone, customerPhone),
                });

                if (customer && customer.isBlocked) {
                    res.status(403).json({
                        success: false,
                        error: 'Your account has been suspended/blocked. Please contact customer support.'
                    });
                    return;
                }

                if (!customer) {
                    // Create new customer
                    const newCustomerId = crypto.randomUUID();
                    const [newCustomer] = await db.insert(customerTable).values({
                        id: newCustomerId,
                        firstName: customerName || 'Guest',
                        lastName: '',
                        phone: customerPhone,
                        whatsappNumber: customerPhone, // Default to phone
                        email: customerEmail || null,
                        address: serviceAddress || null,
                        updatedAt: new Date().toISOString()
                    }).returning();
                    customer = newCustomer;
                }

                customerId = customer.id;
            }

            const booking = await BookingService.createBooking({
                tenantId: req.tenantId!,
                customerId,
                serviceId,
                scheduledDate: new Date(scheduledDate),
                scheduledTime,
                serviceAddress,
                serviceLatitude,
                serviceLongitude,
                landmark,
                locationSource,
                customerNotes,
                technicianId,
                addonIds,
                paymentMode
            });

            if (previousPenalty > 0) {
                // Wrap updates in a transaction as per guidelines
                await db.transaction(async (tx) => {
                    // Add penalty to booking totalAmount
                    await tx.update(bookingTable).set({
                        totalAmount: sql`${bookingTable.totalAmount} + ${previousPenalty}`,
                        subtotal: sql`${bookingTable.subtotal} + ${previousPenalty}`,
                        updatedAt: new Date().toISOString()
                    }).where(eq(bookingTable.id, booking.id));

                    // Clear customer penalty since it's rolled into the new booking
                    await tx.update(customerTable).set({
                        cancellationPenalty: 0,
                        updatedAt: new Date().toISOString()
                    }).where(eq(customerTable.id, booking.customerId));

                    // Add an event note about the service charge
                    await tx.insert(bookingEventTable).values({
                        id: crypto.randomUUID(),
                        bookingId: booking.id,
                        eventType: 'CREATED',
                        description: `Added ₹${previousPenalty} cancellation service charge from previous booking.`
                    });
                });

                booking.totalAmount += previousPenalty;
                booking.subtotal += previousPenalty;
            }

            res.status(201).json({
                success: true,
                data: booking,
            });
        } catch (error: any) {
            logger.error('Create booking error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Get booking details
     */
    async getBooking(req: Request, res: Response): Promise<void> {
        try {
            const { id } = req.params;

            const booking = await BookingService.getBooking(id);

            if (!booking) {
                res.status(404).json({
                    success: false,
                    error: 'Booking not found',
                });
                return;
            }

            res.json({
                success: true,
                data: booking,
            });
        } catch (error: any) {
            logger.error('Get booking error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Technician accepts booking
     */
    async acceptBooking(req: Request, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const { technicianId } = req.body;

            await BookingService.technicianAccept(id, technicianId);

            res.json({
                success: true,
                message: 'Booking accepted',
            });
        } catch (error: any) {
            logger.error('Accept booking error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Technician rejects booking
     */
    async rejectBooking(req: Request, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const { technicianId, reason } = req.body;

            await BookingService.technicianReject(id, technicianId, reason);

            res.json({
                success: true,
                message: 'Booking rejected',
            });
        } catch (error: any) {
            logger.error('Reject booking error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Mark technician as reached
     */
    async technicianReached(req: Request, res: Response): Promise<void> {
        try {
            const { id } = req.params;

            await BookingService.technicianReached(id);

            res.json({
                success: true,
                message: 'Technician marked as reached',
            });
        } catch (error: any) {
            logger.error('Technician reached error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Start job
     */
    async startJob(req: Request, res: Response): Promise<void> {
        try {
            const { id } = req.params;

            await BookingService.startJob(id);

            res.json({
                success: true,
                message: 'Job started',
            });
        } catch (error: any) {
            logger.error('Start job error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Request addon
     */
    async requestAddon(req: Request, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const { addonId, quantity = 1 } = req.body;

            const bookingAddonId = await BookingService.requestAddon(id, addonId, quantity);

            res.json({
                success: true,
                data: { bookingAddonId },
                message: 'Addon requested',
            });
        } catch (error: any) {
            logger.error('Request addon error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Approve addon
     */
    async approveAddon(req: Request, res: Response): Promise<void> {
        try {
            const { addonId } = req.params;

            await BookingService.approveAddon(addonId);

            res.json({
                success: true,
                message: 'Addon approved',
            });
        } catch (error: any) {
            logger.error('Approve addon error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Reject addon
     */
    async rejectAddon(req: Request, res: Response): Promise<void> {
        try {
            const { addonId } = req.params;

            await BookingService.rejectAddon(addonId);

            res.json({
                success: true,
                message: 'Addon rejected',
            });
        } catch (error: any) {
            logger.error('Reject addon error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Complete job
     */
    async completeJob(req: Request, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const { actualDurationMinutes, technicianNotes } = req.body;

            const otp = await BookingService.completeJob(id, actualDurationMinutes, technicianNotes);

            res.json({
                success: true,
                message: 'Job completed, OTP sent to customer',
                data: { otp }, // In production, don't return OTP in response
            });
        } catch (error: any) {
            logger.error('Complete job error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Verify OTP
     */
    async verifyOTP(req: Request, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const { otp } = req.body;

            const isValid = await BookingService.verifyAndFinalize(id, otp);

            if (isValid) {
                res.json({
                    success: true,
                    message: 'OTP verified successfully',
                });
            } else {
                res.status(400).json({
                    success: false,
                    error: 'Invalid or expired OTP',
                });
            }
        } catch (error: any) {
            logger.error('Verify OTP error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Cancel booking
     */
    async cancelBooking(req: Request, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const { reason } = req.body;

            await BookingService.cancelBooking(id, reason);

            res.json({
                success: true,
                message: 'Booking cancelled',
            });
        } catch (error: any) {
            logger.error('Cancel booking error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Update technician progress sub-status (no GPS tracking)
     * PATCH /api/v1/bookings/:id/progress
     */
    async updateProgress(req: Request, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const { subStatus } = req.body;

            const validMilestones = [
                'Booking Accepted', 'Travelling', 'Reached Location',
                'Inspection Started', 'Inspection Completed', 'Work Started',
                '25% Completed', '50% Completed', '75% Completed', 'Completed',
            ];

            if (!subStatus || !validMilestones.includes(subStatus)) {
                res.status(400).json({
                    success: false,
                    error: `Invalid subStatus. Must be one of: ${validMilestones.join(', ')}`,
                });
                return;
            }

            await BookingService.updateProgress(id, subStatus);

            res.json({ success: true, message: `Progress updated to: ${subStatus}` });
        } catch (error: any) {
            logger.error('Update progress error:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    }

    /**
     * Get public booking status (no auth required)
     * Returns sanitized booking information for customer tracking
     */
    async getPublicBookingStatus(req: Request, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
            const bookingResult = await db.query.booking.findFirst({
                where: isUuid ? eq(bookingTable.id, id) : eq(bookingTable.bookingNumber, id),
                with: {
                    bookingAddons: {
                        with: {
                            addon: {
                                columns: {
                                    name: true,
                                    description: true,
                                }
                            }
                        },
                        columns: {
                            id: true,
                            price: true,
                            quantity: true,
                            status: true,
                        }
                    },
                    service: {
                        columns: {
                            name: true,
                            description: true,
                            baseDuration: true,
                        }
                    },
                    technician: {
                        columns: {
                            firstName: true,
                            lastName: true,
                            phone: true,
                            profilePhotoUrl: true,
                            experienceLevel: true,
                        }
                    },
                    customer: {
                        columns: {
                            firstName: true,
                            phone: true,
                        }
                    },
                    bookingEvents: {
                        orderBy: [asc(bookingEventTable.createdAt)],
                        limit: 50,
                        columns: {
                            id: true,
                            eventType: true,
                            description: true,
                            createdAt: true,
                            metadata: true,
                        }
                    }
                }
            });

            if (!bookingResult) {
                res.status(404).json({
                    success: false,
                    error: 'Booking not found',
                });
                return;
            }

            const { bookingAddons, bookingEvents, ...rest } = bookingResult;
            const mappedBooking = {
                ...rest,
                addons: bookingAddons.map(ba => ({
                    id: ba.id,
                    price: ba.price,
                    quantity: ba.quantity,
                    status: ba.status,
                    addon: ba.addon
                })),
                events: bookingEvents
            };

            res.json({
                success: true,
                data: mappedBooking,
            });
        } catch (error: any) {
            logger.error('Get public booking status error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Get all bookings for a tenant (Admin)
     */
    async getAllBookings(_req: any, res: Response): Promise<void> {
        try {
            const bookings = await db.query.booking.findMany({
                with: {
                    service: true,
                    customer: {
                        columns: {
                            firstName: true,
                            lastName: true,
                            phone: true,
                        }
                    },
                    technician: {
                        columns: {
                            firstName: true,
                            lastName: true,
                        }
                    },
                    payments: true
                },
                orderBy: [desc(bookingTable.createdAt)],
            });

            res.json({
                success: true,
                data: bookings,
            });
        } catch (error: any) {
            logger.error('Get all bookings error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Get available technicians for a service
     */
    async getAvailableTechnicians(req: Request, res: Response): Promise<void> {
        try {
            const { id: serviceId } = req.params;
            const { date, time, lat, lng } = req.query;

            if (!date || !time) {
                res.status(400).json({
                    success: false,
                    error: 'Date and time are required',
                });
                return;
            }

            const parsedLat = lat ? parseFloat(lat as string) : NaN;
            const parsedLng = lng ? parseFloat(lng as string) : NaN;
            const latitude = isNaN(parsedLat) ? null : parsedLat;
            const longitude = isNaN(parsedLng) ? null : parsedLng;

            const matches = await TechnicianMatchingService.findAvailableTechnicians(
                (req as any).tenantId,
                serviceId,
                latitude,
                longitude,
                new Date(date as string),
                time as string
            );

            // Fetch full technician details for the matches
            const matchIds = matches.map(m => m.technicianId);
            const technicians = matchIds.length > 0
                ? await db.query.technician.findMany({
                    where: inArray(technicianTable.id, matchIds),
                    columns: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        profilePhotoUrl: true,
                        averageRating: true,
                        totalRatings: true,
                        phone: true,
                    }
                })
                : [];

            // Merge distance into technician objects
            const result = technicians.map(t => {
                const match = matches.find(m => m.technicianId === t.id);
                return {
                    ...t,
                    distance: match?.distance
                };
            });

            res.json({
                success: true,
                data: result,
            });
        } catch (error: any) {
            logger.error('Get available technicians error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Get available timeslots for a service on a specific date (scoped strictly to tenant ID)
     */
    async getServiceSlotsAvailability(req: Request, res: Response): Promise<void> {
        try {
            const { id: serviceId } = req.params;
            const { date, lat, lng, addonIds } = req.query;

            const tenantId = (req as any).tenantId;
            if (!tenantId) {
                res.status(400).json({
                    success: false,
                    error: 'Tenant ID is required',
                });
                return;
            }

            if (!date) {
                res.status(400).json({
                    success: false,
                    error: 'Date is required',
                });
                return;
            }

            const parsedLat = lat ? parseFloat(lat as string) : NaN;
            const parsedLng = lng ? parseFloat(lng as string) : NaN;
            const latitude = isNaN(parsedLat) ? null : parsedLat;
            const longitude = isNaN(parsedLng) ? null : parsedLng;

            // Load strictly validated selected addons
            const addonIdList = addonIds ? (addonIds as string).split(',') : [];
            const selectedAddons = addonIdList.length > 0
                ? await db.query.addon.findMany({
                    where: and(
                        inArray(addonTable.id, addonIdList),
                        eq(addonTable.serviceId, serviceId),
                        eq(addonTable.isActive, true)
                    )
                })
                : [];
            const addonsDuration = selectedAddons.reduce((sum, addon) => sum + (addon.duration || 0), 0);
            const service = await db.query.service.findFirst({
                where: eq(serviceTable.id, serviceId),
                columns: { baseDuration: true }
            });
            const durationOverride = service ? service.baseDuration + addonsDuration : undefined;

            // Standard business timeslots matching customer BookingWizard (09:00 to 18:00)
            const slots = [];
            for (let i = 9; i <= 18; i++) {
                slots.push(`${i.toString().padStart(2, '0')}:00`);
                if (i !== 18) slots.push(`${i.toString().padStart(2, '0')}:30`);
            }

            const availabilityMap: Record<string, boolean> = {};

            // Check availability in parallel scoped strictly to the current tenant
            await Promise.all(
                slots.map(async (time) => {
                    try {
                        const matches = await TechnicianMatchingService.findAvailableTechnicians(
                            tenantId,
                            serviceId,
                            latitude,
                            longitude,
                            new Date(date as string),
                            time,
                            durationOverride
                        );
                        // Available if at least one qualified and verified technician is free
                        availabilityMap[time] = matches.length > 0;
                    } catch (err) {
                        logger.error(`Error checking slot availability for ${time} under tenant ${tenantId}:`, err);
                        availabilityMap[time] = false;
                    }
                })
            );

            res.json({
                success: true,
                data: availabilityMap,
            });
        } catch (error: any) {
            logger.error('Get service slots availability error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }
    /**
     * Get bookings for the authenticated customer
     */
    async getCustomerBookings(req: any, res: Response): Promise<void> {
        try {
            const customerId = req.user?.userId;
            const tenantId = req.tenantId;

            logger.info(`Customer ${customerId} fetching bookings for tenant ${tenantId}`);

            if (!customerId) {
                res.status(401).json({ success: false, error: 'Unauthorized' });
                return;
            }

            const bookings = await db.query.booking.findMany({
                where: eq(bookingTable.customerId, customerId),
                with: {
                    service: true,
                    technician: {
                        columns: {
                            id: true,
                            firstName: true,
                            lastName: true,
                            phone: true,
                            profilePhotoUrl: true
                        }
                    }
                },
                orderBy: [desc(bookingTable.createdAt)],
            });

            logger.info(`Found ${bookings.length} bookings for customer ${customerId}`);

            const custResult = await db.query.customer.findFirst({
                where: eq(customerTable.id, customerId)
            });

            res.json({
                success: true,
                data: bookings,
                meta: {
                    cancellationPenalty: custResult?.cancellationPenalty || 0
                }
            });
        } catch (error: any) {
            logger.error('Get customer bookings error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Cancel a booking (Customer)
     */
    async cancelCustomerBooking(req: any, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const customerId = req.user?.userId;

            if (!customerId) {
                res.status(401).json({ success: false, error: 'Unauthorized' });
                return;
            }

            const bookingVal = await db.query.booking.findFirst({
                where: eq(bookingTable.id, id),
                with: { customer: true }
            });

            if (!bookingVal || bookingVal.customerId !== customerId) {
                res.status(404).json({ success: false, error: 'Booking not found' });
                return;
            }

            if (bookingVal.status === 'CANCELLED' || bookingVal.status === 'COMPLETED') {
                res.status(400).json({ success: false, error: `Booking is already ${bookingVal.status.toLowerCase()}` });
                return;
            }

            // Check cancellation policy (12 hours) - robust timezone-independent check
            const now = new Date();
            const yyyymmdd = formatDateYYYYMMDD(bookingVal.scheduledDate);
            const scheduledDate = new Date(`${yyyymmdd}T${bookingVal.scheduledTime}:00+05:30`);

            const hoursDiff = (scheduledDate.getTime() - now.getTime()) / (1000 * 60 * 60);
            
            let penaltyApplied = false;
            if (hoursDiff < 12) {
                // Apply 200 cancellation service charge to next booking
                await db.update(customerTable).set({
                    cancellationPenalty: sql`${customerTable.cancellationPenalty} + 200`,
                    updatedAt: now.toISOString()
                }).where(eq(customerTable.id, customerId));
                penaltyApplied = true;
            }

            const [updatedBooking] = await db.update(bookingTable).set({
                status: 'CANCELLED',
                cancelledAt: now.toISOString(),
                cancellationReason: 'Cancelled by customer',
                updatedAt: now.toISOString()
            }).where(eq(bookingTable.id, id)).returning();

            // Create event
            await db.insert(bookingEventTable).values({
                id: crypto.randomUUID(),
                bookingId: id,
                eventType: 'CANCELLED',
                description: penaltyApplied 
                    ? 'Cancelled by customer within 12h. ₹200 cancellation service charge added to next booking.' 
                    : 'Cancelled by customer.'
            });

            res.json({
                success: true,
                message: 'Booking cancelled successfully',
                data: {
                    booking: updatedBooking,
                    penaltyApplied
                }
            });
        } catch (error: any) {
            logger.error('Cancel booking error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Cancel a booking (Public/Guest, no auth required)
     */
    async cancelPublicBooking(req: Request, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const { reason } = req.body || {};

            const bookingVal = await db.query.booking.findFirst({
                where: eq(bookingTable.id, id),
                with: { customer: true }
            });

            if (!bookingVal) {
                res.status(404).json({ success: false, error: 'Booking not found' });
                return;
            }

            if (bookingVal.status === 'CANCELLED' || bookingVal.status === 'COMPLETED') {
                res.status(400).json({ success: false, error: `Booking is already ${bookingVal.status.toLowerCase()}` });
                return;
            }

            // Check cancellation policy (12 hours) - robust timezone-independent check
            const now = new Date();
            const yyyymmdd = formatDateYYYYMMDD(bookingVal.scheduledDate);
            const scheduledDate = new Date(`${yyyymmdd}T${bookingVal.scheduledTime}:00+05:30`);

            const hoursDiff = (scheduledDate.getTime() - now.getTime()) / (1000 * 60 * 60);
            
            let penaltyApplied = false;
            if (hoursDiff < 12 && bookingVal.customerId) {
                // Apply 200 cancellation service charge to next booking
                await db.update(customerTable).set({
                    cancellationPenalty: sql`${customerTable.cancellationPenalty} + 200`,
                    updatedAt: now.toISOString()
                }).where(eq(customerTable.id, bookingVal.customerId));
                penaltyApplied = true;
            }

            const [updatedBooking] = await db.update(bookingTable).set({
                status: 'CANCELLED',
                cancelledAt: now.toISOString(),
                cancellationReason: reason || 'Cancelled by customer',
                updatedAt: now.toISOString()
            }).where(eq(bookingTable.id, id)).returning();

            // Create event
            await db.insert(bookingEventTable).values({
                id: crypto.randomUUID(),
                bookingId: id,
                eventType: 'CANCELLED',
                description: penaltyApplied 
                    ? 'Cancelled by customer within 12h. ₹200 cancellation service charge added to next booking.' 
                    : 'Cancelled by customer.'
            });

            res.json({
                success: true,
                message: 'Booking cancelled successfully',
                data: {
                    booking: updatedBooking,
                    penaltyApplied
                }
            });
        } catch (error: any) {
            logger.error('Cancel public booking error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Reschedule a booking (Public/Guest, no auth required)
     */
    async rescheduleBooking(req: Request, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const { scheduledDate, scheduledTime } = req.body;

            if (!scheduledDate || !scheduledTime) {
                res.status(400).json({
                    success: false,
                    error: 'Both scheduledDate and scheduledTime are required'
                });
                return;
            }

            const booking = await db.query.booking.findFirst({
                where: eq(bookingTable.id, id)
            });

            if (!booking) {
                res.status(404).json({ success: false, error: 'Booking not found' });
                return;
            }

            if (booking.status === 'CANCELLED' || booking.status === 'COMPLETED') {
                res.status(400).json({ 
                    success: false, 
                    error: `Cannot reschedule a booking that is already ${booking.status.toLowerCase()}` 
                });
                return;
            }

             // Parse dates to log old vs new
             const oldDateStr = formatDateYYYYMMDD(booking.scheduledDate);
             const oldTimeStr = booking.scheduledTime;
 
             const newDate = new Date(scheduledDate);
             if (isNaN(newDate.getTime())) {
                 res.status(400).json({ success: false, error: 'Invalid scheduledDate format' });
                 return;
             }
 
             // Fetch service details for durations and buffers outside transaction scope
             const service = await db.query.service.findFirst({
                 where: eq(serviceTable.id, booking.serviceId),
                 columns: { baseDuration: true, bufferTime: true, travelBuffer: true }
             });

             const duration = service?.baseDuration || booking.baseDuration || 60;
             const safetyBuffer = service?.bufferTime || 0;
             const travelBuffer = service?.travelBuffer || 30;
             const totalDuration = duration + safetyBuffer + travelBuffer;

             const yyyymmdd = formatDateYYYYMMDD(newDate);
             const scheduledStart = new Date(`${yyyymmdd}T${scheduledTime}:00+05:30`);
             const reservedUntil = new Date(scheduledStart.getTime() + totalDuration * 60 * 1000);

             // Wrap rescheduling database updates and conflict validations inside a transaction
             const updatedBooking = await db.transaction(async (tx) => {
                 if (booking.technicianId) {
                     // Acquire row-level lock on technician inside transaction scope
                     await tx.execute(sql`SELECT id FROM "Technician" WHERE id = ${booking.technicianId} FOR UPDATE`);

                     // Validate conflict for the newly rescheduled slot inside transaction scope
                     const conflictCheck = await TechnicianMatchingService.checkTechnicianConflict(
                         booking.technicianId,
                         newDate,
                         scheduledTime,
                         booking.serviceId,
                         booking.id,
                         tx
                     );

                     if (conflictCheck.hasConflict) {
                         throw new Error(conflictCheck.error || 'Technician has scheduling conflict for rescheduled slot.');
                     }
                 }

                 // Update database
                 const [updated] = await tx.update(bookingTable).set({
                     scheduledDate: newDate.toISOString(),
                     scheduledTime: scheduledTime,
                     reservedUntil: reservedUntil.toISOString(),
                     travelBuffer,
                     safetyBuffer,
                     updatedAt: new Date().toISOString()
                 }).where(eq(bookingTable.id, id)).returning();

                 return updated;
             });
 
             // Log history event (use CONFIRMED type with a custom description) outside transaction
             await db.insert(bookingEventTable).values({
                 id: crypto.randomUUID(),
                 bookingId: id,
                 eventType: 'CONFIRMED',
                 description: `Rescheduled from ${oldDateStr} at ${oldTimeStr} to ${scheduledDate} at ${scheduledTime}.`
             });

             // Revalidate schedule if technician is assigned
             if (booking.technicianId) {
                 await TechnicianMatchingService.revalidateTechnicianSchedule(booking.technicianId);
             }
 
             res.json({
                 success: true,
                 message: 'Booking rescheduled successfully',
                 data: updatedBooking
             });
        } catch (error: any) {
            logger.error('Reschedule booking error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }


    /**
     * Get available technicians for a specific booking (Admin)
     */
    async getAvailableTechniciansForAdmin(req: any, res: Response): Promise<void> {
        try {
            const { id } = req.params;

            const booking = await db.query.booking.findFirst({
                where: eq(bookingTable.id, id),
                with: { service: true }
            });

            if (!booking) {
                res.status(404).json({ success: false, error: 'Booking not found' });
                return;
            }

            // Simple version: technicians who serve this service and are active
            const technicians = await db.select({
                id: technicianTable.id,
                firstName: technicianTable.firstName,
                lastName: technicianTable.lastName,
                phone: technicianTable.phone,
                whatsappNumber: technicianTable.whatsappNumber,
                email: technicianTable.email,
                profilePhotoUrl: technicianTable.profilePhotoUrl,
                status: technicianTable.status,
                isAvailable: technicianTable.isAvailable,
                averageRating: technicianTable.averageRating,
                totalRatings: technicianTable.totalRatings,
                createdAt: technicianTable.createdAt,
                updatedAt: technicianTable.updatedAt
            })
            .from(technicianTable)
            .innerJoin(technicianServiceTable, and(
                eq(technicianServiceTable.technicianId, technicianTable.id),
                eq(technicianServiceTable.serviceId, booking.serviceId),
                eq(technicianServiceTable.isActive, true)
            ))
            .where(and(
                eq(technicianTable.status, 'ACTIVE'),
                eq(technicianTable.isAvailable, true)
            ));

            res.json({
                success: true,
                data: technicians
            });
        } catch (error: any) {
            logger.error('Get available techs admin error:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    }

    /**
     * Manually assign technician (Admin)
     */
    async assignTechnicianManually(req: any, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const { technicianId } = req.body;

            const bookingDetails = await db.query.booking.findFirst({
                where: eq(bookingTable.id, id),
                columns: {
                    scheduledDate: true,
                    scheduledTime: true,
                    baseDuration: true,
                    safetyBuffer: true
                }
            });

            if (!bookingDetails) {
                res.status(404).json({ success: false, error: 'Booking not found' });
                return;
            }

            // Check if technician is on leave
            const isBlockedByLeave = await LeaveUtils.isTechnicianOnLeaveOnDate(
                technicianId,
                new Date(bookingDetails.scheduledDate),
                bookingDetails.scheduledTime,
                bookingDetails.baseDuration,
                bookingDetails.safetyBuffer || 0
            );

            if (isBlockedByLeave) {
                res.status(400).json({
                    success: false,
                    error: 'Cannot assign technician. The technician is on scheduled leave during this booking date/time range.'
                });
                return;
            }

            const [booking] = await db.update(bookingTable).set({
                technicianId,
                status: 'ASSIGNED',
                updatedAt: new Date().toISOString()
            }).where(eq(bookingTable.id, id)).returning();

            // Create event
            await db.insert(bookingEventTable).values({
                id: crypto.randomUUID(),
                bookingId: id,
                eventType: 'ASSIGNED',
                description: `Technician manually assigned by Admin.`
            });

            res.json({
                success: true,
                message: 'Technician assigned successfully',
                data: booking
            });
        } catch (error: any) {
            logger.error('Assign tech admin error:', error);
            res.status(500).json({ success: false, error: error.message });
        }
    }

    /**
     * Reopen booking (Admin/SuperAdmin)
     */
    async reopenBooking(req: Request, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            await BookingService.reopenBooking(id);

            res.json({
                success: true,
                message: 'Booking session restored successfully',
            });
        } catch (error: any) {
            logger.error('Reopen booking error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Get bookings open for bidding matching technician's services
     */
    async getAvailableBids(req: any, res: Response): Promise<void> {
        try {
            const { technicianId } = req.query;

            if (!technicianId) {
                res.status(400).json({
                    success: false,
                    error: 'technicianId query parameter is required',
                });
                return;
            }

            const technician = await db.query.technician.findFirst({
                where: eq(technicianTable.id, technicianId),
                with: { technicianServices: true }
            });

            if (!technician) {
                res.status(404).json({
                    success: false,
                    error: 'Technician not found',
                });
                return;
            }

            const serviceIds = technician.technicianServices.map(s => s.serviceId);

            const bookingsList = serviceIds.length > 0
                ? await db.query.booking.findMany({
                    where: and(
                        eq(bookingTable.status, 'PENDING'),
                        inArray(bookingTable.serviceId, serviceIds),
                        isNull(bookingTable.technicianId),
                        gte(bookingTable.biddingEndsAt, new Date().toISOString())
                    ),
                    with: {
                        service: true,
                        customer: {
                            columns: {
                                firstName: true,
                                lastName: true,
                                phone: true,
                            }
                        },
                        bookingBids: {
                            with: {
                                technician: {
                                    columns: {
                                        firstName: true,
                                        lastName: true,
                                    }
                                }
                            }
                        }
                    },
                    orderBy: [desc(bookingTable.createdAt)]
                })
                : [];

            const bookings = bookingsList.map(b => {
                const { bookingBids, ...rest } = b;
                return {
                    ...rest,
                    bids: bookingBids.map(bid => ({
                        ...bid,
                        technician: bid.technician
                    }))
                };
            });

            res.json({
                success: true,
                data: bookings,
            });
        } catch (error: any) {
            logger.error('Get available bids error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Technician places a bid on a booking
     */
    async placeBid(req: Request, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const { technicianId, amount } = req.body;

            if (!technicianId || !amount) {
                res.status(400).json({
                    success: false,
                    error: 'technicianId and amount are required',
                });
                return;
            }

            const technician = await db.query.technician.findFirst({ where: eq(technicianTable.id, technicianId) });
            if (!technician || !technician.lastName || !technician.bankAccountNumber || !technician.profilePhotoUrl) {
                res.status(403).json({
                    success: false,
                    error: 'You must complete your profile (Photo, Last Name, and Bank Details) before placing a bid.',
                });
                return;
            }

            const booking = await db.query.booking.findFirst({ where: eq(bookingTable.id, id) });
            if (!booking) {
                res.status(404).json({
                    success: false,
                    error: 'Booking not found',
                });
                return;
            }

            if (booking.status !== 'PENDING') {
                res.status(400).json({
                    success: false,
                    error: 'This booking is not open for bidding',
                });
                return;
            }

            if (booking.biddingEndsAt && new Date(booking.biddingEndsAt) < new Date()) {
                res.status(400).json({
                    success: false,
                    error: 'The bidding window for this booking has closed',
                });
                return;
            }

            if (parseFloat(amount) >= booking.totalAmount) {
                res.status(400).json({
                    success: false,
                    error: `Bid amount must be less than the actual price (₹${booking.totalAmount})`,
                });
                return;
            }

            // Find the lowest bid placed on this booking so far
            const lowestBid = await db.query.bookingBid.findFirst({
                where: eq(bookingBidTable.bookingId, id),
                orderBy: [asc(bookingBidTable.amount)]
            });

            if (lowestBid && parseFloat(amount) >= lowestBid.amount) {
                res.status(400).json({
                    success: false,
                    error: `Bid amount must be less than the current lowest bid (₹${lowestBid.amount})`,
                });
                return;
            }

            // Check conflicts using the reusable helper
            const conflictCheck = await TechnicianMatchingService.checkTechnicianConflict(
                technicianId,
                new Date(booking.scheduledDate),
                booking.scheduledTime,
                booking.serviceId,
                booking.id
            );

            if (conflictCheck.hasConflict) {
                res.status(400).json({
                    success: false,
                    error: conflictCheck.error || 'You have a conflicting booking at this scheduled date and time.',
                });
                return;
            }

            const bidId = crypto.randomUUID();
            const [bid] = await db.insert(bookingBidTable).values({
                id: bidId,
                bookingId: id,
                technicianId,
                amount: parseFloat(amount),
            })
            .onConflictDoUpdate({
                target: [bookingBidTable.bookingId, bookingBidTable.technicianId],
                set: {
                    amount: parseFloat(amount)
                }
            })
            .returning();

            await db.insert(bookingEventTable).values({
                id: crypto.randomUUID(),
                bookingId: id,
                eventType: 'ADDON_REQUESTED',
                description: `Technician placed a bid of ₹${amount}`,
            });

            res.json({
                success: true,
                data: bid,
                message: 'Bid placed successfully',
            });
        } catch (error: any) {
            logger.error('Place bid error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }
    /**
     * Finalize bidding and award to lowest bidder
     */
    async finalizeBidding(req: Request, res: Response): Promise<void> {
        try {
            const { id } = req.params;

            // Fetch bids outside the transaction scope
            const bids = await db.query.bookingBid.findMany({
                where: eq(bookingBidTable.bookingId, id),
                with: {
                    technician: true
                },
                orderBy: [asc(bookingBidTable.amount)]
            });

            if (bids.length === 0) {
                logger.info(`No bids found for booking ${id}. Falling back to auto-assign.`);
                const assignedTechId = await TechnicianMatchingService.assignTechnician(id);
                if (assignedTechId) {
                    const booking = await db.query.booking.findFirst({
                        where: eq(bookingTable.id, id),
                        with: { technician: true }
                    });
                    res.json({
                        success: true,
                        data: booking,
                        message: `No bids placed. Automatically assigned to technician ${booking?.technician?.firstName || ''} ${booking?.technician?.lastName || ''} based on availability.`,
                    });
                } else {
                    res.status(400).json({
                        success: false,
                        error: 'No bids placed and no available technicians found for auto-assignment.',
                    });
                }
                return;
            }

            const winningBid = bids[0];

            // Re-verify that booking status is still PENDING
            const currentBooking = await db.query.booking.findFirst({
                where: eq(bookingTable.id, id)
            });

            if (!currentBooking || currentBooking.status !== 'PENDING') {
                res.status(400).json({ success: false, error: 'This booking is no longer open for bidding.' });
                return;
            }

            const allocationResponse = await TechnicianAllocationEngine.allocate({
                bookingId: id,
                strategyType: 'BIDDING',
                technicianId: winningBid.technicianId,
                bidAmount: winningBid.amount
            });

            if (!allocationResponse.success) {
                res.status(400).json({
                    success: false,
                    error: allocationResponse.message
                });
                return;
            }

            const booking = await db.query.booking.findFirst({
                where: eq(bookingTable.id, id),
                with: { technician: true }
            });

            res.json({
                success: true,
                data: booking,
                message: `Booking awarded to ${booking?.technician?.firstName || ''} for ₹${winningBid.amount}`,
            });
        } catch (error: any) {
            logger.error('Finalize bidding error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Get available, allocated, or unavailable hourly time slots for the technician assigned to a booking on a given date.
     */
    async getTechnicianSlotsForDate(req: Request, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const { date } = req.query; // format 'YYYY-MM-DD'

            if (!date) {
                res.status(400).json({
                    success: false,
                    error: 'Date query parameter is required (format: YYYY-MM-DD).'
                });
                return;
            }

            const booking = await db.query.booking.findFirst({
                where: eq(bookingTable.id, id),
                with: { service: true }
            });

            if (!booking) {
                res.status(404).json({
                    success: false,
                    error: 'Booking not found.'
                });
                return;
            }

            const parsedDate = new Date(date as string);
            const dayOfWeek = parsedDate.getDay();

            // Hourly slots from 9 AM to 5 PM
            const hours = [
                '09:00', '10:00', '11:00', '12:00', '13:00', '14:00', '15:00', '16:00', '17:00'
            ];

            if (!booking.technicianId) {
                // If no technician is assigned yet, check if at least one technician matches 
                // and is available (shifts, capacity, conflicts, coordinates) for each slot.
                const slots: any[] = [];
                const serviceLatitude = booking.serviceLatitude !== null ? Number(booking.serviceLatitude) : null;
                const serviceLongitude = booking.serviceLongitude !== null ? Number(booking.serviceLongitude) : null;

                await Promise.all(
                    hours.map(async (time) => {
                        try {
                            const matches = await TechnicianMatchingService.findAvailableTechnicians(
                                (req as any).tenantId!,
                                booking.serviceId,
                                serviceLatitude,
                                serviceLongitude,
                                parsedDate,
                                time
                            );
                            slots.push({
                                time,
                                state: matches.length > 0 ? 'FREE' : 'UNAVAILABLE'
                            });
                        } catch (err) {
                            logger.error(`Error checking slot availability for reschedule slot ${time}:`, err);
                            slots.push({ time, state: 'UNAVAILABLE' });
                        }
                    })
                );

                // Sort slots to maintain chronological order (09:00, 10:00, etc.)
                slots.sort((a, b) => a.time.localeCompare(b.time));

                res.json({
                    success: true,
                    data: slots
                });
                return;
            }

            const targetWeekStart = getWeekStartDate(parsedDate);

            // Fetch technician details with availability shifts for this date
            const technician = await db.query.technician.findFirst({
                where: eq(technicianTable.id, booking.technicianId),
                with: {
                    technicianAvailabilities: {
                        where: and(
                            eq(technicianAvailabilityTable.dayOfWeek, dayOfWeek),
                            or(
                                eq(technicianAvailabilityTable.weekStartDate, targetWeekStart.toISOString()),
                                isNull(technicianAvailabilityTable.weekStartDate)
                            )
                        )
                    }
                }
            });

            if (!technician) {
                res.status(404).json({
                    success: false,
                    error: 'Assigned technician not found.'
                });
                return;
            }

            const slots = [];

            // 0. Full-Day Leave Check (Highest Priority)
            const isFullDayLeave = await LeaveUtils.isTechnicianOnLeaveOnDate(technician.id, parsedDate);
            if (isFullDayLeave) {
                // Return all slots as UNAVAILABLE
                for (const time of hours) {
                    slots.push({ time, state: 'UNAVAILABLE' });
                }
                res.json({
                    success: true,
                    data: slots
                });
                return;
            }

            const service = await db.query.service.findFirst({
                where: eq(serviceTable.id, booking.serviceId),
                columns: { baseDuration: true, bufferTime: true, travelBuffer: true }
            });

            const duration = service?.baseDuration || booking.baseDuration || 60;
            const safety = service?.bufferTime || 0;
            const travel = service?.travelBuffer || 30;

            // Priority override resolution
            const availability = technician.technicianAvailabilities;
            const overrideAvail = availability.find(
                (avail: any) => avail.weekStartDate && new Date(avail.weekStartDate).getTime() === targetWeekStart.getTime()
            );
            const defaultAvail = availability.find(
                (avail: any) => avail.weekStartDate === null
            );
            const resolvedAvail = overrideAvail || defaultAvail;

            for (const time of hours) {
                // 0. Partial Leave Check (Highest Priority)
                const isBlockedByLeave = await LeaveUtils.isTechnicianOnLeaveOnDate(
                    technician.id,
                    parsedDate,
                    time,
                    duration,
                    safety
                );

                if (isBlockedByLeave) {
                    slots.push({ time, state: 'UNAVAILABLE' });
                    continue;
                }

                // 1. Shift check: Is the slot within the technician's working availability windows?
                let isWithinShift = false;
                if (!resolvedAvail) {
                    isWithinShift = true; // Default working hours match hours array
                } else {
                    isWithinShift = resolvedAvail.isActive && isTimeInRange(time, resolvedAvail.startTime, resolvedAvail.endTime);
                }

                if (!isWithinShift) {
                    slots.push({ time, state: 'UNAVAILABLE' });
                    continue;
                }

                // 2. Conflict check: Does the slot overlap with any of the technician's bookings on that day?
                // We exclude the current booking itself to allow rescheduling back to its original time!
                const conflictCheck = await ConflictValidator.checkConflict(
                    technician.id,
                    parsedDate,
                    time,
                    booking.serviceId,
                    booking.id
                );

                if (conflictCheck.hasConflict) {
                    slots.push({ time, state: 'ALLOCATED' });
                    continue;
                }

                // 3. Capacity check: Does it exceed daily maximum working minutes?
                const capacityCheck = await CapacityValidator.validateCapacity(
                    technician.id,
                    parsedDate,
                    duration,
                    safety,
                    travel,
                    booking.id
                );

                if (!capacityCheck.valid) {
                    slots.push({ time, state: 'ALLOCATED' });
                    continue;
                }

                slots.push({ time, state: 'FREE' });
            }

            res.json({
                success: true,
                data: slots
            });
        } catch (error: any) {
            logger.error('Error getting technician slots:', error);
            res.status(500).json({
                success: false,
                error: error.message || 'Internal server error.'
            });
        }
    }

    /**
     * Technician explicitly cancels a confirmed/assigned booking.
     * Triggers automatic reassignment to next available technician at the SAME original price.
     * If no technician is available, booking is reopened for bidding.
     * If max reassignment attempts exceeded, booking is escalated for manual review.
     *
     * @route PATCH /api/v1/bookings/:id/technician-cancel
     * @body  { technicianId: UUID, reasonType: TechnicianCancelReason, note?: string }
     */
    async technicianCancelBooking(req: Request, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const { technicianId, reasonType, note } = req.body;

            // ── Validate required fields ───────────────────────────────────
            if (!technicianId || typeof technicianId !== 'string') {
                res.status(400).json({
                    success: false,
                    error: 'technicianId is required and must be a valid UUID.',
                });
                return;
            }

            const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
            if (!uuidRegex.test(technicianId)) {
                res.status(400).json({
                    success: false,
                    error: 'technicianId must be a valid UUID.',
                });
                return;
            }

            // ── Validate reasonType ────────────────────────────────────────
            const resolvedReason: TechnicianCancelReasonType =
                reasonType && VALID_CANCEL_REASONS.includes(reasonType as TechnicianCancelReasonType)
                    ? (reasonType as TechnicianCancelReasonType)
                    : 'OTHER';

            // ── Validate optional note ────────────────────────────────────
            const resolvedNote: string | undefined =
                note && typeof note === 'string' && note.trim().length > 0
                    ? note.trim()
                    : undefined;

            logger.info(`Technician ${technicianId} requesting cancellation of booking ${id}. Reason: ${resolvedReason}`);

            const result = await BookingService.technicianCancel(
                id,
                technicianId,
                resolvedReason,
                resolvedNote
            );

            // Determine HTTP-level outcome message
            let outcomeCode: 'REASSIGNED' | 'PENDING' | 'ESCALATED';
            if (result.escalated) {
                outcomeCode = 'ESCALATED';
            } else if (result.reassigned) {
                outcomeCode = 'REASSIGNED';
            } else {
                outcomeCode = 'PENDING';
            }

            res.json({
                success: true,
                outcome: outcomeCode,
                message: result.message,
                data: {
                    bookingId: id,
                    reassigned: result.reassigned,
                    escalated: result.escalated,
                    newTechnicianId: result.newTechnicianId,
                },
            });
        } catch (error: any) {
            // Surface domain validation errors as 400, unexpected as 500
            const isValidationError =
                error.message?.includes('Cannot cancel') ||
                error.message?.includes('not the assigned') ||
                error.message?.includes('Booking not found') ||
                error.message?.includes('Concurrent modification');

            logger.error(`Technician cancel booking error for booking ${req.params.id}:`, error);
            res.status(isValidationError ? 400 : 500).json({
                success: false,
                error: error.message,
            });
        }
    }
}
export default new BookingController();
