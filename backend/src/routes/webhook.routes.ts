import { Router } from 'express';
import { verifySignature } from '../utils/crypto';
import { config } from '../config';
import PaymentService from '../services/PaymentService';
import logger from '../config/logger';

const router = Router();

/**
 * @route   POST /api/v1/webhooks/razorpay
 * @desc    Handle Razorpay webhooks
 * @access  Public (with signature verification)
 */
router.post('/razorpay', async (req, res) => {
    try {
        const signature = req.headers['x-razorpay-signature'] as string;
        const payload = JSON.stringify(req.body);

        // Verify signature
        const isValid = verifySignature(payload, signature, config.razorpay.webhookSecret);

        if (!isValid) {
            logger.warn('Invalid Razorpay webhook signature');
            res.status(401).json({
                success: false,
                error: 'Invalid signature',
            });
            return;
        }

        const { event, payload: eventPayload } = req.body;

        // Handle webhook
        await PaymentService.handleRazorpayWebhook(event, eventPayload);

        res.json({
            success: true,
            message: 'Webhook processed',
        });
    } catch (error: any) {
        logger.error('Razorpay webhook error:', error);
        res.status(500).json({
            success: false,
            error: error.message,
        });
    }
});

export default router;
