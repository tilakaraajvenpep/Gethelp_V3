import { Request, Response, NextFunction } from 'express';
import logger from '../config/logger';

/**
 * Global error handler middleware
 */
export const errorHandler = (
    err: any,
    req: Request,
    res: Response,
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    _next: NextFunction
): void => {
    logger.error('Error:', {
        message: err.message,
        stack: err.stack,
        path: req.path,
        method: req.method,
    });

    // Drizzle / PostgreSQL errors
    if (err.code === '23505') {
        res.status(409).json({
            success: false,
            error: 'Resource already exists',
            details: err.detail,
        });
        return;
    }

    if (err.code === '23503') {
        res.status(409).json({
            success: false,
            error: 'Foreign key constraint violation',
            details: err.detail,
        });
        return;
    }

    if (err.code === '23502') {
        res.status(400).json({
            success: false,
            error: 'Null value constraint violation: missing required field',
            details: err.column ? `Column: ${err.column}` : undefined,
        });
        return;
    }

    if (err.code === '22P02') {
        res.status(400).json({
            success: false,
            error: 'Invalid input syntax format',
            details: err.message,
        });
        return;
    }

    if (err.code === '40001') {
        res.status(409).json({
            success: false,
            error: 'Transaction serialization failure: conflict occurred. Please retry.',
        });
        return;
    }

    if (err.code === '40P01') {
        res.status(409).json({
            success: false,
            error: 'Deadlock detected: transaction was rolled back. Please retry.',
        });
        return;
    }

    // Validation errors
    if (err.name === 'ValidationError') {
        res.status(400).json({
            success: false,
            error: 'Validation failed',
            details: err.details,
        });
        return;
    }

    // JWT errors
    if (err.name === 'JsonWebTokenError') {
        res.status(401).json({
            success: false,
            error: 'Invalid token',
        });
        return;
    }

    if (err.name === 'TokenExpiredError') {
        res.status(401).json({
            success: false,
            error: 'Token expired',
        });
        return;
    }

    // Default error
    const statusCode = err.statusCode || 500;
    res.status(statusCode).json({
        success: false,
        error: err.message || 'Internal server error',
        ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
    });
};

/**
 * 404 handler
 */
export const notFoundHandler = (req: Request, res: Response): void => {
    logger.warn(`404 - Route not found: ${req.method} ${req.originalUrl}`);
    res.status(404).json({
        success: false,
        error: 'Route not found',
        path: req.originalUrl,
        method: req.method
    });
};
