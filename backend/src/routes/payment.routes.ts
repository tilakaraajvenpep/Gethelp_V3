import { Router } from 'express';
import { body } from 'express-validator';
import { validate } from '../middleware/validator';
import { authenticateApiKey } from '../middleware/auth';
import { tenantMiddleware } from '../middleware/tenant';
import PaymentService from '../services/PaymentService';
import logger from '../config/logger';

const router = Router();

router.use(tenantMiddleware);
router.use(authenticateApiKey);

/**
 * @route   POST /api/v1/payments/create-link
 * @desc    Create payment link for booking
 * @access  API Key
 */
router.post(
    '/create-link',
    validate([
        body('bookingId').isUUID().withMessage('Valid booking ID required'),
    ]),
    async (req, res) => {
        try {
            const { bookingId } = req.body;

            const paymentLink = await PaymentService.createPaymentLink(bookingId);

            res.json({
                success: true,
                data: { paymentLink },
            });
        } catch (error: any) {
            logger.error('Error in create-link: ' + (error.stack || error.message || error));
            const errMsg = error.message || error.error?.description || 'Payment link creation failed';
            res.status(500).json({
                success: false,
                error: errMsg,
            });
        }
    }
);

/**
 * @route   POST /api/v1/payments/record-offline
 * @desc    Record cash/UPI payment
 * @access  API Key
 */
router.post(
    '/record-offline',
    validate([
        body('bookingId').isUUID().withMessage('Valid booking ID required'),
        body('amount').isFloat({ min: 0 }).withMessage('Valid amount required'),
        body('paymentMode').isIn(['CASH', 'UPI', 'ONLINE']).withMessage('Valid payment mode required'),
    ]),
    async (req, res) => {
        try {
            const { bookingId, amount, paymentMode, metadata } = req.body;

            const paymentId = await PaymentService.recordOfflinePayment(
                bookingId,
                amount,
                paymentMode,
                metadata
            );

            res.json({
                success: true,
                data: { paymentId },
                message: 'Payment recorded successfully',
            });
        } catch (error: any) {
            logger.error('Error in record-offline: ' + (error.stack || error.message || error));
            res.status(500).json({
                success: false,
                error: error.message,
            });
        }
    }
);

export default router;
