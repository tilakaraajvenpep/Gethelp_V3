import { Router } from 'express';
import { body } from 'express-validator';
import { validate } from '../middleware/validator';
import { authenticateApiKey } from '../middleware/auth';
import { tenantMiddleware } from '../middleware/tenant';
import BookingController from '../controllers/BookingController';

const router = Router();

// Apply tenant middleware to all routes
router.use(tenantMiddleware);

// Apply API key authentication (for WhatsApp bot)
router.use(authenticateApiKey);

/**
 * @route   POST /api/v1/bookings
 * @desc    Create a new booking
 * @access  API Key
 */
router.post(
    '/',
    validate([
        body('customerId').optional().isUUID().withMessage('Valid customer ID required'),
        body('customerName').if(body('customerId').not().exists()).notEmpty().withMessage('Customer name required for guest booking'),
        body('customerPhone').if(body('customerId').not().exists()).matches(/^\+?[1-9]\d{1,14}$/).withMessage('Valid phone number required'),
        body('serviceId').isUUID().withMessage('Valid service ID required'),
        body('scheduledDate').isISO8601().withMessage('Valid date required'),
        body('scheduledTime').matches(/^([01]\d|2[0-3]):([0-5]\d)$/).withMessage('Valid time required (HH:mm)'),
        body('serviceAddress').notEmpty().withMessage('Service address required'),
        body('serviceLatitude').optional().isFloat(),
        body('serviceLongitude').optional().isFloat(),
        body('landmark').optional().isString().withMessage('Landmark must be a string'),
        body('locationSource').optional().isIn(['GPS', 'MAP', 'MANUAL']).withMessage('Invalid location source'),
        body('paymentMode').optional().isIn(['ONLINE', 'OFFLINE']).withMessage('Invalid payment mode'),
    ]),
    BookingController.createBooking
);

/**
 * @route   GET /api/v1/bookings/available-bids
 * @desc    Get bookings open for bidding matching technician's services
 * @access  API Key
 */
router.get('/available-bids', BookingController.getAvailableBids);

/**
 * @route   POST /api/v1/bookings/:id/bid
 * @desc    Technician places a bid
 * @access  API Key
 */
router.post(
    '/:id/bid',
    validate([
        body('technicianId').isUUID().withMessage('Valid technician ID required'),
        body('amount').isNumeric().withMessage('Valid numeric amount required'),
    ]),
    BookingController.placeBid
);

/**
 * @route   POST /api/v1/bookings/:id/finalize-bidding
 * @desc    Finalize bidding and award to lowest bidder
 * @access  API Key
 */
router.post('/:id/finalize-bidding', BookingController.finalizeBidding);

/**
 * @route   GET /api/v1/bookings/:id
 * @desc    Get booking details
 * @access  API Key
 */
router.get('/:id', BookingController.getBooking);

/**
 * @route   PATCH /api/v1/bookings/:id/accept
 * @desc    Technician accepts booking
 * @access  API Key
 */
router.patch(
    '/:id/accept',
    validate([
        body('technicianId').isUUID().withMessage('Valid technician ID required'),
    ]),
    BookingController.acceptBooking
);

/**
 * @route   PATCH /api/v1/bookings/:id/reject
 * @desc    Technician rejects booking
 * @access  API Key
 */
router.patch(
    '/:id/reject',
    validate([
        body('technicianId').isUUID().withMessage('Valid technician ID required'),
        body('reason').optional().isString(),
    ]),
    BookingController.rejectBooking
);

/**
 * @route   PATCH /api/v1/bookings/:id/reached
 * @desc    Mark technician as reached
 * @access  API Key
 */
router.patch('/:id/reached', BookingController.technicianReached);

/**
 * @route   PATCH /api/v1/bookings/:id/start
 * @desc    Start job
 * @access  API Key
 */
router.patch('/:id/start', BookingController.startJob);

/**
 * @route   PATCH /api/v1/bookings/:id/progress
 * @desc    Technician updates progress milestone (no GPS)
 * @access  API Key
 */
router.patch(
    '/:id/progress',
    validate([
        body('subStatus').isString().withMessage('subStatus is required'),
    ]),
    BookingController.updateProgress
);


/**
 * @route   POST /api/v1/bookings/:id/addons
 * @desc    Request addon
 * @access  API Key
 */
router.post(
    '/:id/addons',
    validate([
        body('addonId').isUUID().withMessage('Valid addon ID required'),
        body('quantity').optional().isInt({ min: 1 }),
    ]),
    BookingController.requestAddon
);

/**
 * @route   PATCH /api/v1/bookings/:id/addons/:addonId/approve
 * @desc    Approve addon
 * @access  API Key
 */
router.patch('/:id/addons/:addonId/approve', BookingController.approveAddon);

/**
 * @route   PATCH /api/v1/bookings/:id/addons/:addonId/reject
 * @desc    Reject addon
 * @access  API Key
 */
router.patch('/:id/addons/:addonId/reject', BookingController.rejectAddon);

/**
 * @route   PATCH /api/v1/bookings/:id/complete
 * @desc    Complete job
 * @access  API Key
 */
router.patch(
    '/:id/complete',
    validate([
        body('actualDurationMinutes').isInt({ min: 1 }).withMessage('Valid duration required'),
        body('technicianNotes').optional().isString().withMessage('Technician notes must be a string'),
    ]),
    BookingController.completeJob
);

/**
 * @route   POST /api/v1/bookings/:id/verify-otp
 * @desc    Verify OTP
 * @access  API Key
 */
router.post(
    '/:id/verify-otp',
    validate([
        body('otp').isLength({ min: 6, max: 6 }).withMessage('Valid 6-digit OTP required'),
    ]),
    BookingController.verifyOTP
);

/**
 * @route   PATCH /api/v1/bookings/:id/technician-cancel
 * @desc    Technician explicitly cancels a confirmed/assigned booking.
 *          Automatically reassigns to next available technician at the original booked price.
 *          Falls back to re-opening bidding if no technician available.
 *          Escalates to manual review if max reassignment attempts exceeded.
 * @access  API Key
 * @body    { technicianId: UUID, reasonType?: TechnicianCancelReason, note?: string }
 */
router.patch(
    '/:id/technician-cancel',
    validate([
        body('technicianId').isUUID().withMessage('Valid technician UUID required'),
        body('reasonType')
            .optional()
            .isIn(['EMERGENCY', 'VEHICLE_ISSUE', 'OUT_OF_SERVICE_AREA', 'SAFETY_ISSUE', 'DOUBLE_BOOKED', 'OTHER'])
            .withMessage('Invalid reasonType. Must be one of: EMERGENCY, VEHICLE_ISSUE, OUT_OF_SERVICE_AREA, SAFETY_ISSUE, DOUBLE_BOOKED, OTHER'),
        body('note').optional().isString().isLength({ max: 500 }).withMessage('Note must be a string max 500 chars'),
    ]),
    BookingController.technicianCancelBooking
);

/**
 * @route   PATCH /api/v1/bookings/:id/cancel
 * @desc    Cancel booking (generic - admin/webhook)
 * @access  API Key
 */
router.patch(
    '/:id/cancel',
    validate([
        body('reason').optional().isString(),
    ]),
    BookingController.cancelBooking
);

export default router;
