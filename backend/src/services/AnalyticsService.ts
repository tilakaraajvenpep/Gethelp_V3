import { Client } from 'pg';
import { sql } from 'drizzle-orm';
import crypto from 'crypto';
import { analyticsDb } from '../db';
import { dailyTenantMetrics, dailyBookingMetrics, dailyRevenueMetrics } from '../db/analytics-schema';
import { eventBus } from '../utils/eventBus';
import { config } from '../config';

export class AnalyticsService {
    /**
     * Initializes the gethelp_analytics database and tables structure programmatically.
     */
    static async initialize(): Promise<void> {
        const dbUrl = new URL(config.databaseUrl);
        const serverUrl = `${dbUrl.protocol}//${dbUrl.username}:${encodeURIComponent(dbUrl.password)}@${dbUrl.host}/postgres`;
        
        // 1. Create database if it does not exist
        const client = new Client({ connectionString: serverUrl });
        await client.connect();
        try {
            const result = await client.query(`SELECT 1 FROM pg_database WHERE datname = 'gethelp_analytics'`);
            if (result.rowCount === 0) {
                console.log('Database "gethelp_analytics" does not exist. Creating...');
                await client.query('CREATE DATABASE "gethelp_analytics"');
                console.log('Database "gethelp_analytics" created.');
            }
        } finally {
            await client.end();
        }

        // 2. Establish connection to gethelp_analytics and create schema
        const analyticsConnString = dbUrl.toString().replace('/gethelp_platform', '/gethelp_analytics');
        const analyticsClient = new Client({ connectionString: analyticsConnString });
        await analyticsClient.connect();
        try {
            console.log('Initializing gethelp_analytics tables and indices...');
            await analyticsClient.query(`
                CREATE TABLE IF NOT EXISTS "DailyTenantMetrics" (
                    "id" TEXT PRIMARY KEY,
                    "tenantId" TEXT NOT NULL,
                    "date" TEXT NOT NULL,
                    "bookingsCreatedCount" INTEGER DEFAULT 0 NOT NULL,
                    "bookingsCompletedCount" INTEGER DEFAULT 0 NOT NULL,
                    "revenueAmount" DOUBLE PRECISION DEFAULT 0 NOT NULL,
                    "platformFeeAmount" DOUBLE PRECISION DEFAULT 0 NOT NULL,
                    "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
                );
                CREATE UNIQUE INDEX IF NOT EXISTS "DailyTenantMetrics_tenantId_date_key" ON "DailyTenantMetrics" ("tenantId", "date");

                CREATE TABLE IF NOT EXISTS "DailyBookingMetrics" (
                    "id" TEXT PRIMARY KEY,
                    "date" TEXT NOT NULL,
                    "status" TEXT NOT NULL,
                    "count" INTEGER DEFAULT 0 NOT NULL,
                    "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
                );
                CREATE UNIQUE INDEX IF NOT EXISTS "DailyBookingMetrics_date_status_key" ON "DailyBookingMetrics" ("date", "status");

                CREATE TABLE IF NOT EXISTS "DailyRevenueMetrics" (
                    "id" TEXT PRIMARY KEY,
                    "date" TEXT NOT NULL,
                    "paymentMethod" TEXT NOT NULL,
                    "totalAmount" DOUBLE PRECISION DEFAULT 0 NOT NULL,
                    "updatedAt" TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL
                );
                CREATE UNIQUE INDEX IF NOT EXISTS "DailyRevenueMetrics_date_paymentMethod_key" ON "DailyRevenueMetrics" ("date", "paymentMethod");
            `);
            console.log('gethelp_analytics database structure successfully synchronized.');
        } finally {
            await analyticsClient.end();
        }

        // 3. Register Event Bus Listeners
        this.registerListeners();
    }

    /**
     * Registers handlers to parse and record event metrics asynchronously.
     */
    private static registerListeners(): void {
        console.log('Registering EventBus listeners for cross-tenant analytics...');

        // Booking Created handler
        eventBus.on('BookingCreated', async (payload: { tenantId: string; bookingId: string; date: string }) => {
            try {
                const { tenantId, date } = payload;
                const formattedDate = date.split('T')[0]; // Format 'YYYY-MM-DD'

                // Upsert DailyTenantMetrics
                await analyticsDb.insert(dailyTenantMetrics).values({
                    id: crypto.randomUUID(),
                    tenantId,
                    date: formattedDate,
                    bookingsCreatedCount: 1,
                    bookingsCompletedCount: 0,
                    revenueAmount: 0,
                    platformFeeAmount: 0,
                    updatedAt: new Date().toISOString()
                }).onConflictDoUpdate({
                    target: [dailyTenantMetrics.tenantId, dailyTenantMetrics.date],
                    set: {
                        bookingsCreatedCount: sql`${dailyTenantMetrics.bookingsCreatedCount} + 1`,
                        updatedAt: new Date().toISOString()
                    }
                });

                // Upsert DailyBookingMetrics (count for PENDING)
                await analyticsDb.insert(dailyBookingMetrics).values({
                    id: crypto.randomUUID(),
                    date: formattedDate,
                    status: 'PENDING',
                    count: 1,
                    updatedAt: new Date().toISOString()
                }).onConflictDoUpdate({
                    target: [dailyBookingMetrics.date, dailyBookingMetrics.status],
                    set: {
                        count: sql`${dailyBookingMetrics.count} + 1`,
                        updatedAt: new Date().toISOString()
                    }
                });
            } catch (err) {
                console.error('Analytics failed to process BookingCreated event:', err);
            }
        });

        // Booking Completed handler
        eventBus.on('BookingCompleted', async (payload: { tenantId: string; bookingId: string; date: string }) => {
            try {
                const { tenantId, date } = payload;
                const formattedDate = date.split('T')[0];

                // Upsert DailyTenantMetrics
                await analyticsDb.insert(dailyTenantMetrics).values({
                    id: crypto.randomUUID(),
                    tenantId,
                    date: formattedDate,
                    bookingsCreatedCount: 0,
                    bookingsCompletedCount: 1,
                    revenueAmount: 0,
                    platformFeeAmount: 0,
                    updatedAt: new Date().toISOString()
                }).onConflictDoUpdate({
                    target: [dailyTenantMetrics.tenantId, dailyTenantMetrics.date],
                    set: {
                        bookingsCompletedCount: sql`${dailyTenantMetrics.bookingsCompletedCount} + 1`,
                        updatedAt: new Date().toISOString()
                    }
                });

                // Upsert DailyBookingMetrics (count for COMPLETED)
                await analyticsDb.insert(dailyBookingMetrics).values({
                    id: crypto.randomUUID(),
                    date: formattedDate,
                    status: 'COMPLETED',
                    count: 1,
                    updatedAt: new Date().toISOString()
                }).onConflictDoUpdate({
                    target: [dailyBookingMetrics.date, dailyBookingMetrics.status],
                    set: {
                        count: sql`${dailyBookingMetrics.count} + 1`,
                        updatedAt: new Date().toISOString()
                    }
                });
            } catch (err) {
                console.error('Analytics failed to process BookingCompleted event:', err);
            }
        });

        // Payment Captured handler
        eventBus.on('PaymentCaptured', async (payload: { 
            tenantId: string; 
            paymentId: string; 
            amount: number; 
            paymentMethod: string; 
            platformFee: number; 
            date: string 
        }) => {
            try {
                const { tenantId, amount, paymentMethod, platformFee, date } = payload;
                const formattedDate = date.split('T')[0];

                // Upsert DailyTenantMetrics (increment revenueAmount and platformFeeAmount)
                await analyticsDb.insert(dailyTenantMetrics).values({
                    id: crypto.randomUUID(),
                    tenantId,
                    date: formattedDate,
                    bookingsCreatedCount: 0,
                    bookingsCompletedCount: 0,
                    revenueAmount: amount,
                    platformFeeAmount: platformFee,
                    updatedAt: new Date().toISOString()
                }).onConflictDoUpdate({
                    target: [dailyTenantMetrics.tenantId, dailyTenantMetrics.date],
                    set: {
                        revenueAmount: sql`${dailyTenantMetrics.revenueAmount} + ${amount}`,
                        platformFeeAmount: sql`${dailyTenantMetrics.platformFeeAmount} + ${platformFee}`,
                        updatedAt: new Date().toISOString()
                    }
                });

                // Upsert DailyRevenueMetrics
                await analyticsDb.insert(dailyRevenueMetrics).values({
                    id: crypto.randomUUID(),
                    date: formattedDate,
                    paymentMethod,
                    totalAmount: amount,
                    updatedAt: new Date().toISOString()
                }).onConflictDoUpdate({
                    target: [dailyRevenueMetrics.date, dailyRevenueMetrics.paymentMethod],
                    set: {
                        totalAmount: sql`${dailyRevenueMetrics.totalAmount} + ${amount}`,
                        updatedAt: new Date().toISOString()
                    }
                });
            } catch (err) {
                console.error('Analytics failed to process PaymentCaptured event:', err);
            }
        });
    }
}
