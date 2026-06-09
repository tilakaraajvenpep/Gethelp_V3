import { Request, Response, NextFunction } from 'express';
import {
    checkIdempotencyKey,
    getIdempotencyResult,
    storeIdempotencyKey,
} from '../utils/idempotency';

/**
 * Middleware to handle idempotency for POST requests
 */
export const idempotencyMiddleware = async (
    req: Request,
    res: Response,
    next: NextFunction
): Promise<void> => {
    // Only apply to POST, PUT, PATCH requests
    if (!['POST', 'PUT', 'PATCH'].includes(req.method)) {
        return next();
    }

    const idempotencyKey = req.headers['idempotency-key'] as string;

    if (!idempotencyKey) {
        return next();
    }

    try {
        // Check if this key has been used before
        const exists = await checkIdempotencyKey(idempotencyKey);

        if (exists) {
            // Return cached result
            const cachedResult = await getIdempotencyResult(idempotencyKey);

            if (cachedResult) {
                res.status(cachedResult.statusCode || 200).json(cachedResult.body);
                return;
            }
        }

        // Store the original res.json function
        const originalJson = res.json.bind(res);

        // Override res.json to cache the response
        res.json = function (body: any) {
            // Store the result with the idempotency key
            storeIdempotencyKey(idempotencyKey, {
                statusCode: res.statusCode,
                body,
            }).catch((err) => {
                console.error('Failed to store idempotency key:', err);
            });

            return originalJson(body);
        };

        next();
    } catch (error) {
        console.error('Idempotency middleware error:', error);
        next();
    }
};
