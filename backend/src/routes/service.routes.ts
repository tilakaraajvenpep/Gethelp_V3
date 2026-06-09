import { Router } from 'express';
import { authenticateApiKey } from '../middleware/auth';
import { tenantMiddleware } from '../middleware/tenant';
import { db } from '../db';
import { service as serviceTable, addon as addonTable } from '../db/schema';
import { eq, asc } from 'drizzle-orm';
import BookingController from '../controllers/BookingController';

const router = Router();

router.use(tenantMiddleware);
router.use(authenticateApiKey);

/**
 * @route   GET /api/v1/services
 * @desc    Get all services
 * @access  API Key
 */
router.get('/', async (_req, res) => {
    try {
        const services = await db.query.service.findMany({
            where: eq(serviceTable.isActive, true),
            with: {
                category: true,
                addons: {
                    where: eq(addonTable.isActive, true),
                },
            },
            orderBy: [asc(serviceTable.displayOrder)],
        });

        res.json({
            success: true,
            data: services,
        });
    } catch (error: any) {
        res.status(500).json({
            success: false,
            error: error.message,
        });
    }
});

/**
 * @route   GET /api/v1/services/:id/available-technicians
 * @desc    Get available technicians for a service
 * @access  API Key
 */
router.get('/:id/available-technicians', BookingController.getAvailableTechnicians);

/**
 * @route   GET /api/v1/services/:id/slots-availability
 * @desc    Get available timeslots for a service on a given date
 * @access  API Key
 */
router.get('/:id/slots-availability', BookingController.getServiceSlotsAvailability);

/**
 * @route   GET /api/v1/services/:id
 * @desc    Get service by ID
 * @access  API Key
 */
router.get('/:id', async (req, res) => {
    try {
        const service = await db.query.service.findFirst({
            where: eq(serviceTable.id, req.params.id),
            with: {
                category: true,
                addons: {
                    where: eq(addonTable.isActive, true),
                },
            },
        });

        if (!service) {
            res.status(404).json({
                success: false,
                error: 'Service not found',
            });
            return;
        }

        res.json({
            success: true,
            data: service,
        });
    } catch (error: any) {
        res.status(500).json({
            success: false,
            error: error.message,
        });
    }
});

export default router;