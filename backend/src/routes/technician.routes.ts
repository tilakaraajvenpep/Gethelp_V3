import { Router } from 'express';
import { authenticateApiKey } from '../middleware/auth';
import { tenantMiddleware } from '../middleware/tenant';

import TechnicianController from '../controllers/TechnicianController';
import TechnicianLeaveController from '../controllers/TechnicianLeaveController';

const router = Router();

router.use(tenantMiddleware);
router.use(authenticateApiKey);

/**
 * @route   GET /api/v1/technicians/:id/bookings
 * @desc    Get technician bookings
 * @access  API Key
 */
router.get('/:id/bookings', (req, res) => TechnicianController.getTechnicianBookings(req as any, res));

/**
 * @route   GET /api/v1/technicians/:id/payouts
 * @desc    Get technician payouts
 * @access  API Key
 */
router.get('/:id/payouts', (req, res) => TechnicianController.getTechnicianPayouts(req as any, res));

/**
 * @route   PATCH /api/v1/technicians/:id/payouts/:payoutId/complete
 * @desc    Technician self-marks a payout as COMPLETED after paying the platform fee
 * @access  API Key
 */
router.patch('/:id/payouts/:payoutId/complete', (req, res) => TechnicianController.completePayout(req as any, res));

/**
 * @route   PATCH /api/v1/technicians/:id/payouts/:payoutId/reject
 * @desc    Technician disputes/rejects a PENDING payout
 * @access  API Key
 */
router.patch('/:id/payouts/:payoutId/reject', (req, res) => TechnicianController.rejectPayout(req as any, res));

/**
 * @route   GET /api/v1/technicians/:id/earnings-stats
 * @desc    Get technician earnings stats
 * @access  API Key
 */
router.get('/:id/earnings-stats', (req, res) => TechnicianController.getTechnicianEarningsStats(req as any, res));

/**
 * @route   PATCH /api/v1/technicians/:id/status
 * @desc    Update technician online/offline status
 * @access  API Key
 */
router.patch('/:id/status', (req, res) => TechnicianController.updateTechnicianStatus(req as any, res));

/**
 * @route   PATCH /api/v1/technicians/:id/location
 * @desc    Update technician live GPS coordinates (called by mobile app every ~5 minutes)
 * @body    { latitude: number, longitude: number }
 * @access  API Key
 */
router.patch('/:id/location', (req, res) => TechnicianController.updateLocation(req as any, res));

/**
 * @route   GET /api/v1/technicians/:id/availability
 * @desc    Get technician availability
 * @access  API Key
 */
router.get('/:id/availability', (req, res) => TechnicianController.getAvailability(req as any, res));

/**
 * @route   PUT /api/v1/technicians/:id/availability
 * @desc    Update technician availability
 * @access  API Key
 */
router.put('/:id/availability', (req, res) => TechnicianController.updateAvailability(req as any, res));

/**
 * @route   GET /api/v1/technicians/:id/leaves
 * @desc    Get technician leaves
 * @access  API Key
 */
router.get('/:id/leaves', (req, res) => TechnicianLeaveController.getLeaves(req as any, res));

/**
 * @route   POST /api/v1/technicians/:id/leaves
 * @desc    Create technician leave
 * @access  API Key
 */
router.post('/:id/leaves', (req, res) => TechnicianLeaveController.createLeave(req as any, res));

/**
 * @route   DELETE /api/v1/technicians/:id/leaves/:leaveId
 * @desc    Delete technician leave
 * @access  API Key
 */
router.delete('/:id/leaves/:leaveId', (req, res) => TechnicianLeaveController.deleteLeave(req as any, res));

/**
 * @route   GET /api/v1/technicians/:id/pending-offers
 * @desc    Get pending offers for technician
 * @access  API Key
 */
router.get('/:id/pending-offers', (req, res) => TechnicianController.getPendingOffers(req as any, res));

/**
 * @route   GET /api/v1/technicians/:id
 * @desc    Get technician profile
 * @access  API Key
 */
router.get('/:id', (req, res) => TechnicianController.getTechnician(req as any, res));


/**
 * @route   PATCH /api/v1/technicians/:id
 * @desc    Update technician profile
 * @access  API Key
 */
router.patch('/:id', (req, res) => TechnicianController.updateTechnician(req as any, res));

export default router;
