import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import { tenantMiddleware } from '../middleware/tenant';
import ServiceController from '../controllers/ServiceController';
import CategoryController from '../controllers/CategoryController';
import TechnicianController from '../controllers/TechnicianController';
import CustomerController from '../controllers/CustomerController';
import BookingController from '../controllers/BookingController';
import { db, platformDb } from '../db';
import { users as userTable } from '../db/platform-schema';
import { 
    tenant as tenantTable, 
    technician as technicianTable, 
    booking as bookingTable, 
    technicianLeave as technicianLeaveTable, 
    payout as payoutTable, 
    customer as customerTable 
} from '../db/schema';
import { eq, desc, asc, sum, sql } from 'drizzle-orm';
import logger from '../config/logger';
import PaymentService from '../services/PaymentService';

const router = Router();

// Apply authentication and tenant middleware
router.use(tenantMiddleware);
router.use(authenticate);
router.use(authorize('ADMIN', 'SUPER_ADMIN', 'MANAGER'));

/**
 * Admin routes for managing:
 * - Technicians
 * - Services & Categories
 * - Bookings
 * - Payments & Payouts
 * - Tenant Settings
 * - Audit Logs
 */

router.get('/dashboard', async (req, res) => {
    try {
        const tenantId = (req as any).tenantId;

        logger.info(`Fetching dashboard stats for tenant: ${tenantId}`);

        // Fetch tenant settings to get platformFeePercentage
        const tenant = await db.query.tenant.findFirst({
            where: eq(tenantTable.id, tenantId),
            columns: { name: true, platformFeePercentage: true }
        });
        const platformFeePercentage = tenant?.platformFeePercentage || 5.0;

        const [
            totalUsers,
            totalTechnicians,
            totalOrders,
            revenueAgg,
            allTenantBookings,
            techniciansData,
            servicesData
        ] = await Promise.all([
            platformDb.select({ count: sql`count(*)` }).from(userTable).where(eq(userTable.tenantId, tenantId)).then(rows => Number(rows[0]?.count || 0)),
            db.select({ count: sql`count(*)` }).from(technicianTable).then(rows => Number(rows[0]?.count || 0)),
            db.select({ count: sql`count(*)` }).from(bookingTable).then(rows => Number(rows[0]?.count || 0)),
            db.select({ totalAmount: sum(bookingTable.totalAmount) }).from(bookingTable).where(eq(bookingTable.status, 'COMPLETED')).then(rows => Number(rows[0]?.totalAmount || 0)),
            db.query.booking.findMany({
                columns: {
                    status: true,
                    totalAmount: true,
                    createdAt: true
                }
            }),
            db.query.technician.findMany({
                with: {
                    bookings: {
                        where: eq(bookingTable.status, 'COMPLETED'),
                        columns: { totalAmount: true }
                    },
                    payouts: {
                        where: eq(payoutTable.status, 'COMPLETED'),
                        columns: { amount: true }
                    }
                },
                columns: {
                    id: true,
                    firstName: true,
                    lastName: true,
                    profilePhotoUrl: true,
                    averageRating: true,
                    totalRatings: true,
                    status: true,
                }
            }),
            db.query.service.findMany({
                with: {
                    bookings: {
                        columns: { id: true }
                    }
                },
                columns: {
                    id: true,
                    name: true,
                    basePrice: true,
                }
            })
        ]);

        const revenue = revenueAgg || 0;
        const platformFees = (revenue * platformFeePercentage) / 100;
        const netEarnings = revenue - platformFees;

        // Group status breakdown
        const statusBreakdown: any = {
            PENDING: 0,
            ASSIGNED: 0,
            CONFIRMED: 0,
            TECHNICIAN_REACHED: 0,
            IN_PROGRESS: 0,
            COMPLETED: 0,
            CANCELLED: 0,
            DISPUTED: 0
        };

        allTenantBookings.forEach(b => {
            if (statusBreakdown[b.status] !== undefined) {
                statusBreakdown[b.status]++;
            }
        });

        // 6-Month Trend
        const sixMonthsAgo = new Date();
        sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
        sixMonthsAgo.setDate(1);
        sixMonthsAgo.setHours(0, 0, 0, 0);

        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const trendMap: { [key: string]: { count: number, revenue: number } } = {};
        
        for (let i = 5; i >= 0; i--) {
            const d = new Date();
            d.setMonth(d.getMonth() - i);
            const monthName = months[d.getMonth()] + ' ' + d.getFullYear().toString().substring(2);
            trendMap[monthName] = { count: 0, revenue: 0 };
        }

        allTenantBookings.forEach(b => {
            const bDate = new Date(b.createdAt);
            if (bDate >= sixMonthsAgo) {
                const monthName = months[bDate.getMonth()] + ' ' + bDate.getFullYear().toString().substring(2);
                if (trendMap[monthName]) {
                    trendMap[monthName].count += 1;
                    if (b.status === 'COMPLETED') {
                        trendMap[monthName].revenue += b.totalAmount;
                    }
                }
            }
        });

        const monthlyTrend = Object.keys(trendMap).map(month => ({
            month,
            bookings: trendMap[month].count,
            revenue: trendMap[month].revenue
        }));

        // Technician performance rankings
        const technicianLeaderboard = techniciansData.map(tech => {
            const completedBookings = tech.bookings.length;
            const totalEarnings = tech.bookings.reduce((sum, b) => sum + b.totalAmount, 0);
            const paidPayouts = tech.payouts.reduce((sum, p) => sum + p.amount, 0);

            return {
                id: tech.id,
                firstName: tech.firstName,
                lastName: tech.lastName,
                profilePhotoUrl: tech.profilePhotoUrl,
                averageRating: tech.averageRating,
                totalRatings: tech.totalRatings,
                status: tech.status,
                completedBookings,
                totalEarnings,
                paidPayouts
            };
        }).sort((a, b) => b.completedBookings - a.completedBookings);

        // Popular services
        const popularServices = servicesData.map(service => ({
            id: service.id,
            name: service.name,
            basePrice: service.basePrice,
            bookingsCount: service.bookings.length
        })).sort((a, b) => b.bookingsCount - a.bookingsCount).slice(0, 5);

        res.json({
            success: true,
            data: {
                totalUsers,
                totalTechnicians,
                totalOrders,
                revenue,
                platformFeePercentage,
                platformFees,
                netEarnings,
                statusBreakdown,
                monthlyTrend,
                technicianLeaderboard,
                popularServices
            }
        });
    } catch (error: any) {
        logger.error('Dashboard stats error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Service Management
router.get('/services', ServiceController.getAllServices);
router.post('/services', ServiceController.createService);
router.put('/services/:id', ServiceController.updateService);
router.delete('/services/:id', ServiceController.deleteService);

// Category Management
router.get('/categories', CategoryController.getAllCategories);
router.post('/categories', CategoryController.createCategory);
router.put('/categories/:id', CategoryController.updateCategory);
router.delete('/categories/:id', CategoryController.deleteCategory);

// Technician Leave Management (Admin view - read & manage leaves)
router.get('/technicians/:id/leaves', async (req, res) => {
    try {
        const { id: technicianId } = req.params;

        // Verify technician exists
        const technician = await db.query.technician.findFirst({
            where: eq(technicianTable.id, technicianId),
            columns: { id: true }
        });

        if (!technician) {
            res.status(404).json({ success: false, error: 'Technician not found' });
            return;
        }

        const leaves = await db.query.technicianLeave.findMany({
            where: eq(technicianLeaveTable.technicianId, technicianId),
            orderBy: [asc(technicianLeaveTable.leaveDate)],
        });

        res.json({ success: true, data: leaves });
    } catch (error: any) {
        logger.error('Admin get technician leaves error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
});

// Technician Management
router.get('/technicians', TechnicianController.getAllTechnicians);
router.get('/technicians/schedule', TechnicianController.getTechnicianSchedule);
router.get('/technicians/:id', TechnicianController.getTechnician);
router.post('/technicians', TechnicianController.createTechnician);
router.put('/technicians/:id', TechnicianController.updateTechnician);
router.delete('/technicians/:id', TechnicianController.deleteTechnician);

// Customer Management
router.get('/customers', CustomerController.getAllCustomers);
router.get('/customers/:id', CustomerController.getCustomer);
router.patch('/customers/:id/block', CustomerController.blockCustomer);
router.patch('/customers/:id/unblock', CustomerController.unblockCustomer);

// Booking Management
router.get('/bookings', (req, res) => BookingController.getAllBookings(req as any, res));
router.get('/bookings/:id/available-technicians', (req, res) => BookingController.getAvailableTechniciansForAdmin(req as any, res));
router.patch('/bookings/:id/assign', (req, res) => BookingController.assignTechnicianManually(req as any, res));
router.post('/bookings/:id/reopen', (req, res) => BookingController.reopenBooking(req as any, res));

// Payout Management
router.get('/payouts', async (req, res) => {
    try {
        const { status } = req.query;

        const payouts = await db.query.payout.findMany({
            where: status ? eq(payoutTable.status, status as any) : undefined,
            with: {
                technician: {
                    columns: {
                        id: true,
                        firstName: true,
                        lastName: true,
                        email: true,
                    },
                },
                payment: {
                    with: {
                        booking: {
                            columns: {
                                bookingNumber: true,
                            },
                        },
                    },
                },
            },
            orderBy: [desc(payoutTable.createdAt)],
        });

        // Map to match frontend expectations if necessary
        const mappedPayouts = payouts.map(p => ({
            ...p,
            periodStart: p.createdAt, // Placeholder
            periodEnd: p.createdAt,   // Placeholder
            bookingsCount: 1,         // Placeholder
        }));

        res.json({ success: true, data: mappedPayouts });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
});

router.post('/payouts/:id/approve', async (req, res) => {
    try {
        const { id } = req.params;
        const userEmail = (req as any).user?.email || 'admin@demo.com';

        // Verify payout exists
        const payout = await db.query.payout.findFirst({
            where: eq(payoutTable.id, id),
        });

        if (!payout) {
            res.status(404).json({ success: false, error: 'Payout not found' });
            return;
        }

        if (payout.status === 'COMPLETED') {
            res.status(400).json({ success: false, error: 'Payout already completed' });
            return;
        }

        // 2. Call PaymentService methods to approve and process the payout
        await PaymentService.approvePayout(id, userEmail);
        await PaymentService.processPayout(id);

        res.json({ success: true, message: 'Payout approved and completed successfully' });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
});

router.post('/payouts/:id/reject', async (req, res) => {
    try {
        const { id } = req.params;

        await db.update(payoutTable).set({
            status: 'REJECTED',
            updatedAt: new Date().toISOString()
        }).where(eq(payoutTable.id, id));

        res.json({ success: true, message: 'Payout rejected' });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
});

router.get('/tenant-settings', async (req, res) => {
    try {
        const tenantId = (req as any).tenantId;
        const tenant = await db.query.tenant.findFirst({
            where: eq(tenantTable.id, tenantId),
            columns: {
                platformFeePercentage: true,
                name: true,
                currency: true,
                logoUrl: true,
                serviceLocation: true,
                serviceAreas: true,
                phone: true,
                servicePhone: true,
                serviceEmail: true,
                serviceWhatsapp: true,
                heroStats: true,
            }
        });
        res.json({ success: true, data: tenant });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
});

router.put('/tenant-settings', async (req, res) => {
    try {
        const tenantId = (req as any).tenantId;
        const { name, logoUrl, phone, serviceLocation, servicePhone, serviceEmail, serviceWhatsapp, serviceAreas, heroStats } = req.body;

        const [updatedTenant] = await db.update(tenantTable).set({
            name,
            logoUrl,
            phone,
            serviceLocation,
            servicePhone,
            serviceEmail,
            serviceWhatsapp,
            serviceAreas,
            heroStats,
            updatedAt: new Date().toISOString()
        }).where(eq(tenantTable.id, tenantId)).returning();

        const tenantData = {
            platformFeePercentage: updatedTenant.platformFeePercentage,
            name: updatedTenant.name,
            currency: updatedTenant.currency,
            logoUrl: updatedTenant.logoUrl,
            serviceLocation: updatedTenant.serviceLocation,
            serviceAreas: updatedTenant.serviceAreas,
            phone: updatedTenant.phone,
            servicePhone: updatedTenant.servicePhone,
            serviceEmail: updatedTenant.serviceEmail,
            serviceWhatsapp: updatedTenant.serviceWhatsapp,
            heroStats: updatedTenant.heroStats,
        };

        return res.json({ success: true, data: tenantData, message: 'Tenant settings updated successfully' });
    } catch (error: any) {
        return res.status(500).json({ success: false, error: error.message });
    }
});

// Webhook Management
router.get('/webhooks', async (req, res) => {
    try {
        const tenantId = (req as any).tenantId;
        const tenant = await db.query.tenant.findFirst({
            where: eq(tenantTable.id, tenantId),
            columns: {
                whatsappWebhookUrl: true,
                whatsappWebhookSecret: true,
            },
        });

        const webhooks = [];
        if (tenant?.whatsappWebhookUrl) {
            webhooks.push({
                id: 'primary',
                url: tenant.whatsappWebhookUrl,
                secret: tenant.whatsappWebhookSecret || '••••••••',
                isActive: true,
                events: ['booking.created', 'booking.completed', 'technician.assigned', 'payout.created'],
            });
        }

        res.json({ success: true, data: webhooks });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
});

router.post('/webhooks', async (req, res) => {
    try {
        const tenantId = (req as any).tenantId;
        const { url, secret } = req.body;

        await db.update(tenantTable).set({
            whatsappWebhookUrl: url,
            whatsappWebhookSecret: secret,
            updatedAt: new Date().toISOString()
        }).where(eq(tenantTable.id, tenantId));

        res.json({ success: true, message: 'Webhook configured' });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// User Management
router.get('/users', async (req, res) => {
    try {
        const tenantId = (req as any).tenantId;
        const users = await platformDb.query.users.findMany({
            where: eq(userTable.tenantId, tenantId),
            columns: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                role: true,
                isActive: true,
                createdAt: true,
            },
            orderBy: [desc(userTable.createdAt)],
        });

        res.json({ success: true, data: users });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
});

// Customer Penalty Management
router.patch('/customers/:id/clear-penalty', async (req, res) => {
    try {
        const { id } = req.params;

        const customer = await db.query.customer.findFirst({
            where: eq(customerTable.id, id)
        });

        if (!customer) {
            res.status(404).json({ success: false, error: 'Customer not found' });
            return;
        }

        const previousPenalty = customer.cancellationPenalty;

        await db.update(customerTable).set({
            cancellationPenalty: 0,
            updatedAt: new Date().toISOString()
        }).where(eq(customerTable.id, id));

        res.json({
            success: true,
            message: `Penalty of ₹${previousPenalty} cleared successfully for ${customer.firstName}.`
        });
    } catch (error: any) {
        res.status(500).json({ success: false, error: error.message });
    }
});

export default router;
