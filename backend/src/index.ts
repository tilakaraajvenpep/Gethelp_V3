import express, { Application } from 'express';
import path from 'path';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import cookieParser from 'cookie-parser';
import { config } from './config';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import { idempotencyMiddleware } from './middleware/idempotency';
import { validateCsrf } from './middleware/auth';
import logger from './config/logger';
import BiddingCronService from './services/BiddingCronService';
import WebSocketService from './services/WebSocketService';
import { AnalyticsService } from './services/AnalyticsService';

// Import routes
import bookingRoutes from './routes/booking.routes';
import technicianRoutes from './routes/technician.routes';
import serviceRoutes from './routes/service.routes';
import paymentRoutes from './routes/payment.routes';
import webhookRoutes from './routes/webhook.routes';
import adminRoutes from './routes/admin.routes';
import authRoutes from './routes/auth.routes';
import publicRoutes from './routes/public.routes';
import customerRoutes from './routes/customer.routes';
import uploadRoutes from './routes/upload.routes';

const app: Application = express();

// Trust proxy (needed in dev for Vite proxy to forward X-Forwarded-Host correctly)
app.set('trust proxy', 1);

// Cookie parsing middleware
app.use(cookieParser());

// Security middleware
app.use(helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" }
}));
app.use(cors({
    origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        // Allow configured origins and any *.localhost subdomain (dev tenants)
        const allowed = (Array.isArray(config.corsOrigin) ? config.corsOrigin : [config.corsOrigin]) as string[];
        if (allowed.includes(origin)) return callback(null, true);
        if (/^https?:\/\/[^/]+\.localhost(:\d+)?$/.test(origin)) return callback(null, true);
        if (/^https?:\/\/localhost(:\d+)?$/.test(origin)) return callback(null, true);
        return callback(new Error('Not allowed by CORS'));
    },
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Tenant-ID', 'X-Tenant-Slug', 'X-API-Key', 'X-CSRF-Token', 'X-Refresh-Token'],
}));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// CSRF validation middleware
app.use(validateCsrf as any);


// Compression middleware
app.use(compression());

// Logging middleware
app.use(morgan('combined', {
    stream: {
        write: (message) => logger.http(message.trim()),
    },
}));

// Idempotency middleware
app.use(idempotencyMiddleware);

// Serve uploaded files as static assets
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')));

// Health check
app.get('/health', (_req, res) => {
    res.json({
        success: true,
        message: 'GetHelp API is running',
        timestamp: new Date().toISOString(),
        version: config.apiVersion,
    });
});

// API Routes
const apiPrefix = `/api/${config.apiVersion}`;

import superadminRoutes from './routes/superadmin.routes';
app.use(`${apiPrefix}/superadmin`, superadminRoutes);

app.use(`${apiPrefix}/public`, publicRoutes); // Public routes (no auth)
app.use(`${apiPrefix}/auth`, authRoutes);
app.use(`${apiPrefix}/customer`, customerRoutes); // Customer specific routes
app.use(`${apiPrefix}/bookings`, bookingRoutes);
app.use(`${apiPrefix}/technicians`, technicianRoutes);
app.use(`${apiPrefix}/services`, serviceRoutes);
app.use(`${apiPrefix}/payments`, paymentRoutes);
app.use(`${apiPrefix}/webhooks`, webhookRoutes);
app.use(`${apiPrefix}/admin`, adminRoutes);
app.use(`${apiPrefix}/upload`, uploadRoutes);

// 404 handler
app.use(notFoundHandler);

// Error handler
app.use(errorHandler);

const PORT = config.port;

AnalyticsService.initialize().catch((err) => {
    logger.error('Failed to initialize Analytics Service:', err);
});

BiddingCronService.start();

const server = app.listen(PORT, () => {
    logger.info(`🚀 Server is running on port ${PORT}`);
    logger.info(`📝 Environment: ${config.env}`);
    logger.info(`🔗 API Base URL: http://localhost:${PORT}${apiPrefix}`);
});

WebSocketService.init(server);

export default app;
