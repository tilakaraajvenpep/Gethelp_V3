import dotenv from 'dotenv';

dotenv.config();

export const config = {
    // Application
    env: process.env.NODE_ENV || 'development',
    port: parseInt(process.env.PORT || '3000', 10),
    apiVersion: process.env.API_VERSION || 'v1',

    // Database
    databaseUrl: process.env.DATABASE_URL || '',



    // JWT
    jwt: {
        secret: process.env.JWT_SECRET || 'change-this-secret',
        expiresIn: process.env.JWT_EXPIRES_IN || '7d',
        refreshSecret: process.env.JWT_REFRESH_SECRET || 'change-this-refresh-secret',
        refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d',
    },

    // API Keys
    apiKeySecret: process.env.API_KEY_SECRET || 'change-this-api-key-secret',

    // CSRF
    csrfSecret: process.env.CSRF_SECRET || 'change-this-csrf-secret-change-it-in-production-for-safety',

    // AWS
    aws: {
        region: process.env.AWS_REGION || 'ap-south-1',
        accessKeyId: process.env.AWS_ACCESS_KEY_ID || '',
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || '',
        s3Bucket: process.env.AWS_S3_BUCKET || 'gethelp-uploads',
        sqsQueueUrl: process.env.AWS_SQS_QUEUE_URL || '',
    },

    // Payment - Razorpay
    razorpay: {
        keyId: process.env.RAZORPAY_KEY_ID || '',
        keySecret: process.env.RAZORPAY_KEY_SECRET || '',
        webhookSecret: process.env.RAZORPAY_WEBHOOK_SECRET || '',
    },

    // Payment - Stripe
    stripe: {
        secretKey: process.env.STRIPE_SECRET_KEY || '',
        webhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
        publishableKey: process.env.STRIPE_PUBLISHABLE_KEY || '',
    },

    // OTP
    otp: {
        length: parseInt(process.env.OTP_LENGTH || '6', 10),
        expiryMinutes: parseInt(process.env.OTP_EXPIRY_MINUTES || '10', 10),
    },

    // Webhooks
    webhook: {
        retryAttempts: parseInt(process.env.WEBHOOK_RETRY_ATTEMPTS || '3', 10),
        timeoutMs: parseInt(process.env.WEBHOOK_TIMEOUT_MS || '5000', 10),
    },

    // Rate Limiting
    rateLimit: {
        windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000', 10),
        maxRequests: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100', 10),
    },

    // CORS
    corsOrigin: process.env.CORS_ORIGIN?.split(',') || ['http://localhost:3001', 'http://localhost:3002'],

    // Logging
    logLevel: process.env.LOG_LEVEL || 'info',

    // Multi-tenant
    defaultTenantId: process.env.DEFAULT_TENANT_ID || 'default',

    // Technician Matching
    maxTechnicianDistanceKm: parseFloat(process.env.MAX_TECHNICIAN_DISTANCE_KM || '10'),
    technicianAssignmentTimeoutMinutes: parseInt(
        process.env.TECHNICIAN_ASSIGNMENT_TIMEOUT_MINUTES || '5',
        10
    ),
};

export default config;
