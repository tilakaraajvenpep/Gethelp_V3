import { Router } from 'express';
import BookingController from '../controllers/BookingController';
import { db, platformDb } from '../db';
import { customer as customerTable, tenant as tenantTable } from '../db/schema';
import { tenants as platformTenants, tenantDatabaseRegistry } from '../db/platform-schema';
import { connectionCacheManager } from '../db/connectionManager';
import { tenantMiddleware } from '../middleware/tenant';
import { eq } from 'drizzle-orm';
import { geocodeAddress, reverseGeocodeCoords } from '../utils/geocoder';

const router = Router();

// Scope database context using tenant middleware
router.use(tenantMiddleware);

/**
 * Public routes - no authentication required
 * Used for customer-facing features like booking status tracking
 */

/**
 * @route   GET /api/v1/public/bookings/:id/status
 * @desc    Get booking status (public, no auth required)
 * @access  Public
 */
router.get('/bookings/:id/status', (req, res) => BookingController.getPublicBookingStatus(req, res));
router.delete('/bookings/:id/cancel', (req, res) => BookingController.cancelPublicBooking(req, res));
router.patch('/bookings/:id/reschedule', (req, res) => BookingController.rescheduleBooking(req, res));
router.get('/bookings/:id/technician-slots', (req, res) => BookingController.getTechnicianSlotsForDate(req, res));

/**
 * @route   PATCH /api/v1/public/customer/clear-penalty
 * @desc    Clear a customer's cancellation penalty (public simulated payment for testing)
 * @access  Public
 */
router.patch('/customer/clear-penalty', async (req, res) => {
    try {
        const { customerId } = req.body;
        
        if (!customerId) {
            res.status(400).json({
                success: false,
                error: 'Customer ID is required to clear penalty'
            });
            return;
        }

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
 * @route   GET /api/v1/public/tenants/verify/:slug
 * @desc    Verify if a tenant slug exists and is active
 * @access  Public
 */
router.get('/tenants/verify/:slug', async (req, res) => {
    try {
        const { slug } = req.params;
        const tenant = await db.query.tenant.findFirst({
            where: eq(tenantTable.slug, slug.toLowerCase()),
            columns: {
                id: true,
                name: true,
                slug: true,
                isActive: true,
                serviceLocation: true,
                serviceAreas: true,
                servicePhone: true,
                serviceEmail: true,
                serviceWhatsapp: true,
                logoUrl: true,
                heroStats: true,
            }
        });

        if (!tenant) {
            res.status(404).json({
                success: false,
                error: 'Company/Tenant not found'
            });
            return;
        }

        if (!tenant.isActive) {
            res.status(403).json({
                success: false,
                error: 'Company/Tenant is currently inactive'
            });
            return;
        }

        return res.json({
            success: true,
            data: tenant
        });
    } catch (error: any) {
        return res.status(500).json({
            success: false,
            error: error.message || 'Internal server error during tenant verification'
        });
    }
});

/**
 * @route   GET /api/v1/public/locations
 * @desc    Get all unique service locations of active tenants
 * @access  Public
 */
router.get('/locations', async (_req, res) => {
    try {
        // Query all active tenants from platform db
        const activeTenants = await platformDb.select()
            .from(platformTenants)
            .where(eq(platformTenants.status, 'ACTIVE'));

        const locationsSet = new Set<string>();

        // For each active tenant, fetch service location from their db
        await Promise.all(activeTenants.map(async (t) => {
            try {
                // Get registry
                const registry = await platformDb.query.tenantDatabaseRegistry.findFirst({
                    where: eq(tenantDatabaseRegistry.tenantId, t.id),
                });
                if (!registry) return;

                // Resolve DB client
                const tenantDb = await connectionCacheManager.getTenantDb(registry);
                
                // Query tenant settings
                const tenantSettings = await tenantDb.select({
                    serviceLocation: tenantTable.serviceLocation,
                    serviceAreas: tenantTable.serviceAreas
                })
                .from(tenantTable)
                .limit(1);

                const loc = tenantSettings[0]?.serviceLocation;
                if (loc && loc.trim().length > 0) {
                    locationsSet.add(loc.trim());
                }
                const areas = tenantSettings[0]?.serviceAreas;
                if (Array.isArray(areas)) {
                    areas.forEach(area => {
                        if (area && area.trim().length > 0) {
                            locationsSet.add(area.trim());
                        }
                    });
                }
            } catch (err) {
                // Log and ignore individual tenant connection issues
                console.error(`Failed to fetch locations for tenant ${t.slug}:`, err);
            }
        }));

        const locations = Array.from(locationsSet).sort();

        return res.json({
            success: true,
            data: locations
        });
    } catch (error: any) {
        return res.status(500).json({
            success: false,
            error: error.message || 'Internal server error during fetching locations'
        });
    }
});

/**
 * @route   GET /api/v1/public/geocode
 * @desc    Geocode address string into coordinates
 * @access  Public
 */
router.get('/geocode', async (req, res) => {
    try {
        const { address } = req.query;
        if (!address) {
            res.status(400).json({
                success: false,
                error: 'Address query parameter is required'
            });
            return;
        }

        const coords = await geocodeAddress(address as string);
        if (!coords) {
            res.status(404).json({
                success: false,
                error: 'Could not geocode the provided address'
            });
            return;
        }

        res.json({
            success: true,
            data: coords
        });
    } catch (error: any) {
        res.status(500).json({
            success: false,
            error: error.message || 'Internal server error during geocoding'
        });
    }
});

/**
 * @route   GET /api/v1/public/reverse-geocode
 * @desc    Reverse geocode coordinates into a human-readable address
 * @access  Public
 */
router.get('/reverse-geocode', async (req, res) => {
    try {
        const { lat, lng } = req.query;
        if (!lat || !lng) {
            res.status(400).json({
                success: false,
                error: 'lat and lng query parameters are required'
            });
            return;
        }

        const latitude = parseFloat(lat as string);
        const longitude = parseFloat(lng as string);

        if (isNaN(latitude) || isNaN(longitude)) {
            res.status(400).json({
                success: false,
                error: 'lat and lng parameters must be valid numbers'
            });
            return;
        }

        const address = await reverseGeocodeCoords(latitude, longitude);
        if (!address) {
            res.status(404).json({
                success: false,
                error: 'Could not reverse geocode the provided coordinates'
            });
            return;
        }

        res.json({
            success: true,
            data: { address }
        });
    } catch (error: any) {
        res.status(500).json({
            success: false,
            error: error.message || 'Internal server error during reverse geocoding'
        });
    }
});

export default router;

