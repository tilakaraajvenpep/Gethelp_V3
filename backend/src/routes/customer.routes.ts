import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import { tenantMiddleware } from '../middleware/tenant';
import BookingController from '../controllers/BookingController';
import { db } from '../db';
import { customer as customerTable } from '../db/schema';
import { eq, and, ne } from 'drizzle-orm';

const router = Router();

// Apply middleware
router.use(tenantMiddleware);
router.use(authenticate);
router.use(authorize('CUSTOMER'));

/**
 * @route   GET /api/v1/customer/bookings
 * @desc    Get all bookings for the logged-in customer
 * @access  Private (Customer)
 */
router.get('/bookings', BookingController.getCustomerBookings);
router.delete('/bookings/:id', BookingController.cancelCustomerBooking);

/**
 * @route   PATCH /api/v1/customer/clear-penalty
 * @desc    Clear the logged-in customer's cancellation penalty (simulated payment)
 * @access  Private (Customer)
 */
router.patch('/clear-penalty', async (req, res) => {
    try {
        const customerId = (req as any).user.userId;
        
        await db.update(customerTable).set({
            cancellationPenalty: 0,
            updatedAt: new Date().toISOString()
        }).where(eq(customerTable.id, customerId));
        
        res.json({
            success: true,
            message: 'Penalty balance cleared successfully!'
        });
    } catch (error: any) {
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to clear penalty balance'
        });
    }
});

/**
 * @route   PUT /api/v1/customer/profile
 * @desc    Update customer profile details
 * @access  Private (Customer)
 */
router.put('/profile', async (req, res) => {
    try {
        const customerId = (req as any).user.userId;
        const { firstName, lastName, email, phone } = req.body;

        if (!firstName || firstName.trim() === '') {
            res.status(400).json({
                success: false,
                error: 'First name is required'
            });
            return;
        }

        // Optional: Check if email/phone is already in use by another customer
        if (email && email.trim() !== '') {
            const existingEmail = await db.query.customer.findFirst({
                where: and(
                    eq(customerTable.email, email.trim()),
                    ne(customerTable.id, customerId)
                )
            });
            if (existingEmail) {
                res.status(400).json({
                    success: false,
                    error: 'Email address is already in use'
                });
                return;
            }
        }

        if (phone && phone.trim() !== '') {
            const existingPhone = await db.query.customer.findFirst({
                where: and(
                    eq(customerTable.phone, phone.trim()),
                    ne(customerTable.id, customerId)
                )
            });
            if (existingPhone) {
                res.status(400).json({
                    success: false,
                    error: 'Phone number is already in use'
                });
                return;
            }
        }

        const [updatedCustomer] = await db.update(customerTable).set({
            firstName: firstName.trim(),
            lastName: lastName ? lastName.trim() : null,
            email: email ? email.trim() : null,
            phone: phone ? phone.trim() : undefined,
            whatsappNumber: phone ? phone.trim() : undefined,
            updatedAt: new Date().toISOString()
        }).where(eq(customerTable.id, customerId)).returning();

        res.json({
            success: true,
            message: 'Profile updated successfully!',
            data: {
                customer: {
                    id: updatedCustomer.id,
                    firstName: updatedCustomer.firstName,
                    lastName: updatedCustomer.lastName,
                    email: updatedCustomer.email,
                    phone: updatedCustomer.phone,
                    tenantId: (req as any).tenantId
                }
            }
        });
    } catch (error: any) {
        res.status(500).json({
            success: false,
            error: error.message || 'Failed to update profile'
        });
    }
});

export default router;
