import { Response } from 'express';
import { TenantRequest } from '../middleware/tenant';
import { db } from '../db';
import { customer, booking } from '../db/schema';
import { eq, desc } from 'drizzle-orm';
import logger from '../config/logger';

class CustomerController {
    /**
     * Get all customers for a tenant
     */
    async getAllCustomers(_req: TenantRequest, res: Response): Promise<void> {
        try {
            const customersList = await db.query.customer.findMany({
                orderBy: [desc(customer.createdAt)],
                with: {
                    bookings: true
                }
            });

            const customers = customersList.map(c => ({
                ...c,
                _count: {
                    bookings: c.bookings.length
                }
            }));

            res.json({
                success: true,
                data: customers
            });
        } catch (error: any) {
            logger.error('Get all customers error:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * Get a single customer by ID
     */
    async getCustomer(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id } = req.params;
            const customerRecord = await db.query.customer.findFirst({
                where: eq(customer.id, id),
                with: {
                    bookings: {
                        orderBy: [desc(booking.createdAt)],
                        with: {
                            service: true,
                            technician: true
                        }
                    }
                }
            });

            if (!customerRecord) {
                res.status(404).json({
                    success: false,
                    error: 'Customer not found'
                });
                return;
            }

            res.json({
                success: true,
                data: customerRecord
            });
        } catch (error: any) {
            logger.error('Get customer error:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * Block a customer
     */
    async blockCustomer(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id } = req.params;

            const customerRecord = await db.query.customer.findFirst({
                where: eq(customer.id, id)
            });

            if (!customerRecord) {
                res.status(404).json({
                    success: false,
                    error: 'Customer not found'
                });
                return;
            }

            await db.update(customer)
                .set({
                    isBlocked: true,
                    updatedAt: new Date().toISOString()
                })
                .where(eq(customer.id, id));

            const updatedCustomer = await db.query.customer.findFirst({
                where: eq(customer.id, id)
            });

            res.json({
                success: true,
                message: `Customer ${customerRecord.firstName} has been blocked.`,
                data: updatedCustomer
            });
        } catch (error: any) {
            logger.error('Block customer error:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }

    /**
     * Unblock a customer
     */
    async unblockCustomer(req: TenantRequest, res: Response): Promise<void> {
        try {
            const { id } = req.params;

            const customerRecord = await db.query.customer.findFirst({
                where: eq(customer.id, id)
            });

            if (!customerRecord) {
                res.status(404).json({
                    success: false,
                    error: 'Customer not found'
                });
                return;
            }

            await db.update(customer)
                .set({
                    isBlocked: false,
                    updatedAt: new Date().toISOString()
                })
                .where(eq(customer.id, id));

            const updatedCustomer = await db.query.customer.findFirst({
                where: eq(customer.id, id)
            });

            res.json({
                success: true,
                message: `Customer ${customerRecord.firstName} has been unblocked.`,
                data: updatedCustomer
            });
        } catch (error: any) {
            logger.error('Unblock customer error:', error);
            res.status(500).json({
                success: false,
                error: error.message
            });
        }
    }
}

export default new CustomerController();
