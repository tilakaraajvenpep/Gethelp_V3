import jwt from 'jsonwebtoken';
import { config } from '../config';

export interface JwtPayload {
    userId: string;
    tenantId: string;
    role: string;
    email: string;
    sessionId: string;
    refreshId?: string; // Included only in refresh tokens
    sessionVersion: number;
    tokenType: 'access' | 'refresh';
}

export interface CsrfPayload {
    userId: string;
    tenantId: string;
    sessionId: string;
}

/**
 * Generate JWT access token (expires in 15 minutes)
 */
export const generateAccessToken = (payload: JwtPayload): string => {
    return jwt.sign(payload, config.jwt.secret, {
        expiresIn: '15m',
    });
};

/**
 * Generate JWT refresh token (expires in 30 days)
 */
export const generateRefreshToken = (payload: JwtPayload): string => {
    return jwt.sign(payload, config.jwt.refreshSecret, {
        expiresIn: '30d',
    });
};

/**
 * Verify JWT access token
 */
export const verifyAccessToken = (token: string): JwtPayload => {
    return jwt.verify(token, config.jwt.secret) as JwtPayload;
};

/**
 * Verify JWT refresh token
 */
export const verifyRefreshToken = (token: string): JwtPayload => {
    return jwt.verify(token, config.jwt.refreshSecret) as JwtPayload;
};

/**
 * Decode JWT without verification (for debugging)
 */
export const decodeToken = (token: string): JwtPayload | null => {
    return jwt.decode(token) as JwtPayload | null;
};

/**
 * Generate signed CSRF token (expires in 1 hour)
 */
export const generateCsrfToken = (payload: CsrfPayload): string => {
    return jwt.sign(payload, config.csrfSecret, {
        expiresIn: '1h',
    });
};

/**
 * Verify signed CSRF token
 */
export const verifyCsrfToken = (token: string): CsrfPayload & { exp: number } => {
    return jwt.verify(token, config.csrfSecret) as CsrfPayload & { exp: number };
};

