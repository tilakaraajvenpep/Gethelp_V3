import { Response } from 'express';
import crypto from 'crypto';
import { db } from '../db';
import { technician, technicianService, technicianAvailability, booking, payout, tenant, service, bookingOffer as bookingOfferTable } from '../db/schema';
import { eq, and, inArray, desc, asc, sum, sql, isNull, gte, lte } from 'drizzle-orm';
import { TenantRequest } from '../middleware/tenant';
import logger from '../config/logger';
import { getWeekStartDate } from '../utils/helpers';
import { LeaveUtils } from '../utils/leaveUtils';

class TechnicianController {
    /**
     * Get all technicians for a tenant
     */
    async getAllTechnicians(_req: TenantRequest, res: Response): Promise<void> {
        try {
            const techniciansList = await db.query.technician.findMany({
                with: {
                    technicianServices: {
                        where: eq(technicianService.isActive, true),
                        with: {
                            service: true,
                        },
                    },
                    technicianAvailabilities: true,
                    technicianLeaves: true,
                },
                orderBy: [desc(technician.createdAt)],
            });

            const technicians = techniciansList.map(t => ({
                ...t,
                services: t.technicianServices,
                availability: t.technicianAvailabilities,
                leaves: t.technicianLeaves,
            }));

            res.json({
                success: true,
                data: technicians,
            });
        } catch (error: any) {
            logger.error('Get technicians error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Get technician schedule by day
     */
    async getTechnicianSchedule(req: TenantRequest, res: Response): Promise<void> {
        try {
            const dayParam = req.query.day;
            const dayOfWeek = (dayParam !== undefined && dayParam !== '') 
                ? parseInt(dayParam as string, 10) 
                : new Date().getDay();

            const startOfDay = new Date();
            startOfDay.setHours(0, 0, 0, 0);
            const endOfDay = new Date();
            endOfDay.setHours(23, 59, 59, 999);

            // Find all technicians for the tenant
            const techniciansList = await db.query.technician.findMany({
                with: {
                    technicianAvailabilities: {
                        where: and(
                            eq(technicianAvailability.dayOfWeek, dayOfWeek),
                            eq(technicianAvailability.isActive, true)
                        )
                    },
                    technicianServices: {
                        where: eq(technicianService.isActive, true),
                        with: {
                            service: true,
                        },
                    },
                    technicianLeaves: true,
                    bookings: {
                        where: and(
                            inArray(booking.status, ['ASSIGNED', 'CONFIRMED', 'TECHNICIAN_REACHED', 'IN_PROGRESS']),
                            gte(booking.scheduledDate, startOfDay.toISOString()),
                            lte(booking.scheduledDate, endOfDay.toISOString())
                        ),
                        with: {
                            service: true,
                            customer: true
                        }
                    }
                },
                orderBy: [desc(technician.createdAt)],
            });

            const technicians = techniciansList.map(t => ({
                ...t,
                availability: t.technicianAvailabilities,
                services: t.technicianServices,
                leaves: t.technicianLeaves,
                bookings: t.bookings.map(b => ({
                    ...b,
                    customer: b.customer ? {
                        firstName: b.customer.firstName,
                        lastName: b.customer.lastName,
                        phone: b.customer.phone
                    } : null
                }))
            }));

            res.json({
                success: true,
                data: technicians,
            });
        } catch (error: any) {
            logger.error('Get technician schedule error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Get a single technician by ID
     */
    async getTechnician(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id } = req.params;

            const techRecord = await db.query.technician.findFirst({
                where: eq(technician.id, id),
                with: {
                    technicianServices: {
                        with: {
                            service: true,
                        },
                    },
                    technicianAvailabilities: true,
                    technicianLeaves: true,
                },
            });

            if (!techRecord) {
                res.status(404).json({
                    success: false,
                    error: 'Technician not found',
                });
                return;
            }

            const mappedTech = {
                ...techRecord,
                services: techRecord.technicianServices,
                availability: techRecord.technicianAvailabilities,
                leaves: techRecord.technicianLeaves,
            };

            res.json({
                success: true,
                data: mappedTech,
            });
        } catch (error: any) {
            logger.error('Get technician error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Create a new technician
     */
    async createTechnician(req: TenantRequest, res: Response): Promise<void> {
        try {
            const {
                firstName,
                lastName,
                phone,
                email,
                latitude,
                longitude,
                serviceRadius,
                serviceIds,
            } = req.body;

            const newId = crypto.randomUUID();

            await db.transaction(async (tx) => {
                // Create technician
                await tx.insert(technician).values({
                    id: newId,
                    firstName,
                    lastName,
                    phone,
                    email: email || null,
                    whatsappNumber: phone, // Default to phone number
                    latitude: latitude ? parseFloat(latitude) : null,
                    longitude: longitude ? parseFloat(longitude) : null,
                    serviceRadius: serviceRadius ? parseFloat(serviceRadius) : 10,
                    status: 'ACTIVE',
                    isAvailable: true,
                    isVerified: true,
                    updatedAt: new Date().toISOString(),
                });

                // Create default availability (Mon-Sun, 08:00 - 20:00)
                const days = [0, 1, 2, 3, 4, 5, 6];
                await tx.insert(technicianAvailability).values(
                    days.map(day => ({
                        id: crypto.randomUUID(),
                        technicianId: newId,
                        dayOfWeek: day,
                        startTime: '08:00',
                        endTime: '20:00',
                        isActive: true,
                        updatedAt: new Date().toISOString(),
                    }))
                );

                // Associate services if provided
                if (serviceIds && serviceIds.length > 0) {
                    const uniqueServiceIds = [...new Set(serviceIds as string[])];
                    const validServices = await tx.query.service.findMany({
                        where: inArray(service.id, uniqueServiceIds),
                        columns: { id: true }
                    });
                    
                    const finalServiceIds = validServices.map(s => s.id);

                    if (finalServiceIds.length > 0) {
                        await tx.insert(technicianService).values(
                            finalServiceIds.map((serviceId: string) => ({
                                id: crypto.randomUUID(),
                                technicianId: newId,
                                serviceId,
                                isActive: true,
                            }))
                        );
                    }
                }
            });

            // Fetch complete technician data with services
            const completeTechnician = await db.query.technician.findFirst({
                where: eq(technician.id, newId),
                with: {
                    technicianServices: {
                        with: {
                            service: true,
                        },
                    },
                },
            });

            const mappedTech = completeTechnician ? {
                ...completeTechnician,
                services: completeTechnician.technicianServices,
            } : null;

            res.status(201).json({
                success: true,
                data: mappedTech,
                message: 'Technician created successfully',
            });
        } catch (error: any) {
            logger.error('Create technician error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Update a technician
     */
    async updateTechnician(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const {
                firstName,
                lastName,
                phone,
                email,
                whatsappNumber,
                profilePhotoUrl,
                idProofUrl,
                addressProofUrl,
                bankAccountNumber,
                bankIfscCode,
                bankAccountName,
                upiId,
                latitude,
                longitude,
                serviceRadius,
                isAvailable,
                status,
                isVerified,
                serviceIds,
            } = req.body;

            await db.transaction(async (tx) => {
                // Update technician
                await tx.update(technician)
                    .set({
                        firstName,
                        lastName,
                        phone,
                        email: email !== undefined ? (email || null) : undefined,
                        whatsappNumber,
                        profilePhotoUrl: profilePhotoUrl !== undefined ? (profilePhotoUrl || null) : undefined,
                        idProofUrl: idProofUrl !== undefined ? (idProofUrl || null) : undefined,
                        addressProofUrl: addressProofUrl !== undefined ? (addressProofUrl || null) : undefined,
                        bankAccountNumber: bankAccountNumber !== undefined ? (bankAccountNumber || null) : undefined,
                        bankIfscCode: bankIfscCode !== undefined ? (bankIfscCode || null) : undefined,
                        bankAccountName: bankAccountName !== undefined ? (bankAccountName || null) : undefined,
                        upiId: upiId !== undefined ? (upiId || null) : undefined,
                        latitude: latitude !== undefined ? (latitude === '' || latitude === null ? null : parseFloat(latitude)) : undefined,
                        longitude: longitude !== undefined ? (longitude === '' || longitude === null ? null : parseFloat(longitude)) : undefined,
                        serviceRadius: serviceRadius ? parseFloat(serviceRadius) : undefined,
                        isAvailable,
                        status,
                        isVerified,
                        updatedAt: new Date().toISOString(),
                    })
                    .where(eq(technician.id, id));

                // Update services if provided
                if (serviceIds) {
                    const uniqueServiceIds = [...new Set(serviceIds as string[])];
                    const validServices = await tx.query.service.findMany({
                        where: inArray(service.id, uniqueServiceIds),
                        columns: { id: true }
                    });
                    
                    const finalServiceIds = validServices.map(s => s.id);

                    // Delete existing associations
                    await tx.delete(technicianService).where(eq(technicianService.technicianId, id));

                    // Create new associations
                    if (finalServiceIds.length > 0) {
                        await tx.insert(technicianService).values(
                            finalServiceIds.map((serviceId: string) => ({
                                id: crypto.randomUUID(),
                                technicianId: id,
                                serviceId,
                                isActive: true,
                            }))
                        );
                    }
                }
            });

            // Fetch complete technician data
            const completeTechnician = await db.query.technician.findFirst({
                where: eq(technician.id, id),
                with: {
                    technicianServices: {
                        with: {
                            service: true,
                        },
                    },
                },
            });

            const mappedTech = completeTechnician ? {
                ...completeTechnician,
                services: completeTechnician.technicianServices,
            } : null;

            res.json({
                success: true,
                data: mappedTech,
                message: 'Technician updated successfully',
            });
        } catch (error: any) {
            logger.error('Update technician error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Delete a technician
     */
    async deleteTechnician(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id } = req.params;

            // Check if technician has any active bookings
            const activeBookingsResult = await db.select({ count: sql<number>`count(*)` })
                .from(booking)
                .where(and(
                    eq(booking.technicianId, id),
                    inArray(booking.status, ['PENDING', 'ASSIGNED', 'CONFIRMED', 'TECHNICIAN_REACHED', 'IN_PROGRESS'])
                ));
            const activeBookings = Number(activeBookingsResult[0]?.count || 0);

            if (activeBookings > 0) {
                res.status(400).json({
                    success: false,
                    error: 'Cannot delete technician with active bookings',
                });
                return;
            }

            await db.delete(technician).where(eq(technician.id, id));

            res.json({
                success: true,
                message: 'Technician deleted successfully',
            });
        } catch (error: any) {
            logger.error('Delete technician error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Get bookings for a specific technician
     */
    async getTechnicianBookings(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id } = req.params;

            const bookingsList = await db.query.booking.findMany({
                where: eq(booking.technicianId, id),
                with: {
                    service: true,
                    customer: true,
                    bookingAddons: {
                        with: {
                            addon: true
                        }
                    }
                },
                orderBy: [desc(booking.scheduledDate)],
            });

            const bookings = bookingsList.map(b => ({
                ...b,
                customer: b.customer ? {
                    firstName: b.customer.firstName,
                    lastName: b.customer.lastName,
                    phone: b.customer.phone
                } : null,
                addons: b.bookingAddons
            }));

            res.json({
                success: true,
                data: bookings,
            });
        } catch (error: any) {
            logger.error('Get technician bookings error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Get payouts for a specific technician
     */
    async getTechnicianPayouts(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id } = req.params;

            const payouts = await db.query.payout.findMany({
                where: eq(payout.technicianId, id),
                with: {
                    payment: {
                        with: {
                            booking: {
                                with: {
                                    service: true
                                }
                            }
                        }
                    }
                },
                orderBy: [desc(payout.createdAt)],
            });

            res.json({
                success: true,
                data: payouts,
            });
        } catch (error: any) {
            logger.error('Get technician payouts error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Get earnings stats for a technician
     */
    async getTechnicianEarningsStats(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const { period } = req.query; // 'today', 'week', 'month'

            const now = new Date();
            const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
            
            const startOfWeek = new Date();
            startOfWeek.setDate(now.getDate() - 7);
            
            const startOfMonth = new Date();
            startOfMonth.setMonth(now.getMonth() - 1);

            const grossConditions = [
                eq(payout.technicianId, id),
            ];
            if (period === 'today') {
                grossConditions.push(gte(payout.createdAt, startOfDay.toISOString()));
            } else if (period === 'week') {
                grossConditions.push(gte(payout.createdAt, startOfWeek.toISOString()));
            } else if (period === 'month') {
                grossConditions.push(gte(payout.createdAt, startOfMonth.toISOString()));
            }

            // Total gross earnings
            const grossEarningsResult = await db.select({
                sumAmount: sum(payout.amount)
            }).from(payout).where(and(...grossConditions));

            // Platform fee still owed (PENDING or REJECTED)
            const pendingFeesConditions = [
                eq(payout.technicianId, id),
                inArray(payout.status, ['PENDING', 'REJECTED'])
            ];
            // No period filter for platform fee owed since they owe all pending fees regardless of time
            const pendingFeesResult = await db.select({
                sumPlatformFee: sum(payout.platformFee)
            }).from(payout).where(and(...pendingFeesConditions));

            // Platform fee already paid (COMPLETED)
            const paidFeesConditions = [
                eq(payout.technicianId, id),
                eq(payout.status, 'COMPLETED')
            ];
            if (period === 'today') {
                paidFeesConditions.push(gte(payout.createdAt, startOfDay.toISOString()));
            } else if (period === 'week') {
                paidFeesConditions.push(gte(payout.createdAt, startOfWeek.toISOString()));
            } else if (period === 'month') {
                paidFeesConditions.push(gte(payout.createdAt, startOfMonth.toISOString()));
            }

            const paidFeesResult = await db.select({
                sumPlatformFee: sum(payout.platformFee)
            }).from(payout).where(and(...paidFeesConditions));

            // Jobs completed count
            const jobsCompletedConditions = [
                eq(booking.technicianId, id),
                eq(booking.status, 'COMPLETED')
            ];
            if (period === 'today') {
                jobsCompletedConditions.push(gte(booking.createdAt, startOfDay.toISOString()));
            } else if (period === 'week') {
                jobsCompletedConditions.push(gte(booking.createdAt, startOfWeek.toISOString()));
            } else if (period === 'month') {
                jobsCompletedConditions.push(gte(booking.createdAt, startOfMonth.toISOString()));
            }

            const jobsCompletedResult = await db.select({ count: sql<number>`count(*)` })
                .from(booking)
                .where(and(...jobsCompletedConditions));
            const jobsCompleted = Number(jobsCompletedResult[0]?.count || 0);

            // Fetch platformFeePercentage from tenant
            const tenantRecord = await db.query.tenant.findFirst({
                where: eq(tenant.id, req.tenantId!),
                columns: { platformFeePercentage: true }
            });

            res.json({
                success: true,
                data: {
                    totalEarnings: Number(grossEarningsResult[0]?.sumAmount || 0),
                    platformFeeOwed: Number(pendingFeesResult[0]?.sumPlatformFee || 0),
                    platformFeePaid: Number(paidFeesResult[0]?.sumPlatformFee || 0),
                    jobsCompleted,
                    platformFeePercentage: tenantRecord?.platformFeePercentage !== undefined ? tenantRecord.platformFeePercentage : 5.0,
                },
            });
        } catch (error: any) {
            logger.error('Get technician earnings stats error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Technician self-marks a payout as COMPLETED
     */
    async completePayout(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id, payoutId } = req.params;

            const payoutRecord = await db.query.payout.findFirst({
                where: and(
                    eq(payout.id, payoutId),
                    eq(payout.technicianId, id),
                ),
            });

            if (!payoutRecord) {
                res.status(404).json({ success: false, error: 'Payout not found' });
                return;
            }

            if (payoutRecord.status === 'COMPLETED') {
                res.status(400).json({ success: false, error: 'Payout is already marked as completed' });
                return;
            }

            await db.update(payout)
                .set({
                    status: 'COMPLETED',
                    transferDate: new Date().toISOString(),
                    transferMethod: 'manual', // technician paid manually
                    updatedAt: new Date().toISOString(),
                })
                .where(eq(payout.id, payoutId));

            logger.info(`Payout ${payoutId} marked as COMPLETED by technician ${id}`);

            res.json({
                success: true,
                message: 'Platform fee marked as paid. Payout completed.',
            });
        } catch (error: any) {
            logger.error('Complete payout error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Technician disputes/rejects a PENDING payout
     */
    async rejectPayout(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id, payoutId } = req.params;
            const { reason } = req.body;

            const payoutRecord = await db.query.payout.findFirst({
                where: and(
                    eq(payout.id, payoutId),
                    eq(payout.technicianId, id),
                ),
            });

            if (!payoutRecord) {
                res.status(404).json({ success: false, error: 'Payout not found' });
                return;
            }

            if (payoutRecord.status === 'COMPLETED') {
                res.status(400).json({ success: false, error: 'Cannot dispute a completed payout' });
                return;
            }

            if (payoutRecord.status === 'REJECTED') {
                res.status(400).json({ success: false, error: 'Payout is already rejected' });
                return;
            }

            await db.update(payout)
                .set({
                    status: 'REJECTED',
                    rejectedReason: reason || 'Disputed by technician',
                    updatedAt: new Date().toISOString(),
                })
                .where(eq(payout.id, payoutId));

            logger.info(`Payout ${payoutId} rejected/disputed by technician ${id}`);

            res.json({
                success: true,
                message: 'Payout has been disputed. An admin will review your case.',
            });
        } catch (error: any) {
            logger.error('Reject payout error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Get availability for a technician
     */
    async getAvailability(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const { weekStartDate } = req.query;

            let targetWeekStart: Date | null = null;
            if (weekStartDate) {
                targetWeekStart = getWeekStartDate(new Date(weekStartDate as string));
            }

            // Fetch availability for technician matching the specific week start date
            let availability = await db.query.technicianAvailability.findMany({
                where: and(
                    eq(technicianAvailability.technicianId, id),
                    targetWeekStart
                        ? eq(technicianAvailability.weekStartDate, targetWeekStart.toISOString())
                        : isNull(technicianAvailability.weekStartDate),
                ),
                orderBy: [asc(technicianAvailability.dayOfWeek)],
            });

            let isInherited = false;
            let isOverride = false;

            // If we are looking for a week override and none exists, fetch default (null)
            if (targetWeekStart && availability.length === 0) {
                availability = await db.query.technicianAvailability.findMany({
                    where: and(
                        eq(technicianAvailability.technicianId, id),
                        isNull(technicianAvailability.weekStartDate),
                    ),
                    orderBy: [asc(technicianAvailability.dayOfWeek)],
                });
                isInherited = true;
                isOverride = false;
            } else if (targetWeekStart) {
                isInherited = false;
                isOverride = true;
            }

            // If no default exists at all, create defaults
            if (availability.length === 0) {
                const days = [0, 1, 2, 3, 4, 5, 6];
                await db.insert(technicianAvailability).values(
                    days.map(day => ({
                        id: crypto.randomUUID(),
                        technicianId: id,
                        dayOfWeek: day,
                        startTime: '08:00',
                        endTime: '20:00',
                        isActive: true,
                        weekStartDate: null,
                        updatedAt: new Date().toISOString(),
                    }))
                );

                availability = await db.query.technicianAvailability.findMany({
                    where: and(
                        eq(technicianAvailability.technicianId, id),
                        isNull(technicianAvailability.weekStartDate)
                    ),
                    orderBy: [asc(technicianAvailability.dayOfWeek)],
                });
                isInherited = targetWeekStart ? true : false;
                isOverride = false;
            }

            res.json({
                success: true,
                data: availability,
                isInherited,
                isOverride,
                weekStartDate: targetWeekStart ? targetWeekStart.toISOString() : null,
            });
        } catch (error: any) {
            logger.error('Get availability error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Update availability for a technician
     */
    async updateAvailability(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const { availability, weekStartDate, reset } = req.body;

            let targetWeekStart: Date | null = null;
            if (weekStartDate) {
                targetWeekStart = getWeekStartDate(new Date(weekStartDate));
            }

            // 1. Reset / Delete overrides if requested
            if (reset === true && targetWeekStart) {
                await db.delete(technicianAvailability)
                    .where(and(
                        eq(technicianAvailability.technicianId, id),
                        eq(technicianAvailability.weekStartDate, targetWeekStart.toISOString())
                    ));

                // Re-fetch default availability as inherited fallback
                const defaultAvails = await db.query.technicianAvailability.findMany({
                    where: and(
                        eq(technicianAvailability.technicianId, id),
                        isNull(technicianAvailability.weekStartDate),
                    ),
                    orderBy: [asc(technicianAvailability.dayOfWeek)],
                });

                res.json({
                    success: true,
                    data: defaultAvails,
                    isInherited: true,
                    isOverride: false,
                    weekStartDate: targetWeekStart.toISOString(),
                    message: 'Availability reset to default successfully. Override deleted.',
                });
                return;
            }

            if (!Array.isArray(availability)) {
                res.status(400).json({
                    success: false,
                    error: 'Availability must be an array',
                });
                return;
            }

            // 2. Update each day
            for (const item of availability) {
                const { dayOfWeek, startTime, endTime, isActive } = item;
                
                if (dayOfWeek < 0 || dayOfWeek > 6) continue;

                // Find existing slot
                const existing = await db.query.technicianAvailability.findFirst({
                    where: and(
                        eq(technicianAvailability.technicianId, id),
                        eq(technicianAvailability.dayOfWeek, parseInt(dayOfWeek as any, 10)),
                        targetWeekStart
                            ? eq(technicianAvailability.weekStartDate, targetWeekStart.toISOString())
                            : isNull(technicianAvailability.weekStartDate)
                    )
                });

                if (existing) {
                    await db.update(technicianAvailability)
                        .set({
                            startTime,
                            endTime,
                            isActive: !!isActive,
                            updatedAt: new Date().toISOString(),
                        })
                        .where(eq(technicianAvailability.id, existing.id));
                } else {
                    await db.insert(technicianAvailability).values({
                        id: crypto.randomUUID(),
                        technicianId: id,
                        dayOfWeek: parseInt(dayOfWeek as any, 10),
                        startTime,
                        endTime,
                        isActive: !!isActive,
                        weekStartDate: targetWeekStart ? targetWeekStart.toISOString() : null,
                        updatedAt: new Date().toISOString(),
                    });
                }
            }

            // Fetch updated availability
            const updated = await db.query.technicianAvailability.findMany({
                where: and(
                    eq(technicianAvailability.technicianId, id),
                    targetWeekStart
                        ? eq(technicianAvailability.weekStartDate, targetWeekStart.toISOString())
                        : isNull(technicianAvailability.weekStartDate),
                ),
                orderBy: [asc(technicianAvailability.dayOfWeek)],
            });

            res.json({
                success: true,
                data: updated,
                isInherited: false,
                isOverride: targetWeekStart ? true : false,
                weekStartDate: targetWeekStart ? targetWeekStart.toISOString() : null,
                message: 'Availability updated successfully',
            });
        } catch (error: any) {
            logger.error('Update availability error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Update technician availability status
     */
    async updateTechnicianStatus(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const { isAvailable } = req.body;
            if (isAvailable) {
                const isOnLeaveToday = await LeaveUtils.isTechnicianOnLeaveToday(id);
                if (isOnLeaveToday) {
                    res.status(400).json({
                        success: false,
                        error: 'Cannot go online. You have a scheduled leave today.',
                    });
                    return;
                }
            }

            await db.update(technician)
                .set({
                    isAvailable,
                    updatedAt: new Date().toISOString(),
                })
                .where(eq(technician.id, id));

            const techRecord = await db.query.technician.findFirst({
                where: eq(technician.id, id),
            });

            res.json({
                success: true,
                data: techRecord,
                message: `Status updated to ${isAvailable ? 'Online' : 'Offline'}`,
            });
        } catch (error: any) {
            logger.error('Update technician status error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Update technician live GPS location.
     * Called by the technician mobile app on a regular interval (every ~5 minutes).
     * Stores lastLatitude, lastLongitude, and lastLocationAt which are consumed by
     * TravelAvailabilityEngine to compute dynamic travel times.
     *
     * @route  PATCH /api/v1/technicians/:id/location
     * @body   { latitude: number, longitude: number }
     */
    async updateLocation(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const { latitude, longitude } = req.body;

            if (latitude === undefined || longitude === undefined) {
                res.status(400).json({
                    success: false,
                    error: 'latitude and longitude are required.',
                });
                return;
            }

            const lat = parseFloat(latitude);
            const lng = parseFloat(longitude);

            if (isNaN(lat) || isNaN(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
                res.status(400).json({
                    success: false,
                    error: 'Invalid coordinates. latitude must be -90 to 90, longitude must be -180 to 180.',
                });
                return;
            }

            const now = new Date().toISOString();

            await db.update(technician)
                .set({
                    lastLatitude: lat,
                    lastLongitude: lng,
                    lastLocationAt: now,
                    updatedAt: now,
                })
                .where(eq(technician.id, id));

            logger.info(`GPS location updated for technician ${id}: (${lat}, ${lng})`);

            res.json({
                success: true,
                message: 'Location updated successfully.',
                data: { latitude: lat, longitude: lng, updatedAt: now },
            });
        } catch (error: any) {
            logger.error('Update technician location error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }

    /**
     * Get active non-expired pending booking offers for a technician
     */
    async getPendingOffers(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id } = req.params;

            const offers = await db.query.bookingOffer.findMany({
                where: and(
                    eq(bookingOfferTable.technicianId, id),
                    eq(bookingOfferTable.status, 'PENDING'),
                    sql`${bookingOfferTable.expiresAt} > ${new Date().toISOString()}`
                ),
                with: {
                    booking: {
                        with: {
                            service: true,
                            customer: true
                        }
                    }
                }
            });

            // Map to include fields the technician app expects
            const data = offers.map(o => ({
                id: o.id,
                bookingId: o.bookingId,
                technicianId: o.technicianId,
                status: o.status,
                expiresAt: o.expiresAt,
                createdAt: o.createdAt,
                booking: o.booking ? {
                    id: o.booking.id,
                    bookingNumber: o.booking.bookingNumber,
                    scheduledDate: o.booking.scheduledDate,
                    scheduledTime: o.booking.scheduledTime,
                    serviceAddress: o.booking.serviceAddress,
                    totalAmount: o.booking.totalAmount,
                    service: o.booking.service ? {
                        name: o.booking.service.name
                    } : null,
                    customer: o.booking.customer ? {
                        firstName: o.booking.customer.firstName,
                        lastName: o.booking.customer.lastName,
                        phone: o.booking.customer.phone
                    } : null
                } : null
            }));

            res.json({
                success: true,
                data
            });
        } catch (error: any) {
            logger.error('Get pending offers error:', error);
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }
}


export default new TechnicianController();
