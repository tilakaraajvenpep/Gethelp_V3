import cron from 'node-cron';
import crypto from 'crypto';
import { db, platformDb } from '../db';
import { booking, bookingBid, bookingEvent } from '../db/schema';
import { tenants, tenantDatabaseRegistry } from '../db/platform-schema';
import { connectionCacheManager } from '../db/connectionManager';
import { runWithTenantDb } from '../db/context';
import { eq, and, lte, asc, sql } from 'drizzle-orm';
import TechnicianMatchingService from './TechnicianMatchingService';
import WebhookService from './WebhookService';
import logger from '../config/logger';

class BiddingCronService {
    public start() {
        // Run every minute
        cron.schedule('* * * * *', async () => {
            try {
                // Fetch all active tenants
                const activeTenants = await platformDb.query.tenants.findMany({
                    where: eq(tenants.status, 'ACTIVE')
                });

                for (const tenant of activeTenants) {
                    try {
                        // Fetch database connection settings from the registry
                        const registry = await platformDb.query.tenantDatabaseRegistry.findFirst({
                            where: eq(tenantDatabaseRegistry.tenantId, tenant.id),
                        });

                        if (!registry) {
                            logger.warn(`No database settings registry found for tenant ${tenant.slug}`);
                            continue;
                        }

                        // Resolve connection pool client
                        const tenantDb = await connectionCacheManager.getTenantDb(registry);

                        // Scope execution under AsyncLocalStorage
                        await runWithTenantDb(tenantDb, async () => {
                            await this.processExpiredBids(tenant.slug);
                        });
                    } catch (tenantErr) {
                        logger.error(`Error processing expired bids for tenant ${tenant.slug}:`, tenantErr);
                    }
                }
            } catch (error) {
                logger.error('Error in bidding cron service:', error);
            }
        });

        // Run user session cleanup every hour
        cron.schedule('0 * * * *', async () => {
            try {
                logger.info('Starting expired/revoked user session cleanup...');
                const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
                const now = new Date().toISOString();

                await platformDb.execute(sql`
                    DELETE FROM "UserSession" 
                    WHERE "sessionExpiresAt" < ${now} 
                       OR "revokedAt" < ${thirtyDaysAgo}
                `);
                
                logger.info('User session cleanup completed successfully.');
            } catch (error) {
                logger.error('Error cleaning up user sessions:', error);
            }
        });

        logger.info('Bidding cron service started.');
    }


    private async processExpiredBids(tenantSlug: string) {
        const expiredBookings = await db.query.booking.findMany({
            where: and(
                eq(booking.status, 'PENDING'),
                lte(booking.biddingEndsAt, new Date().toISOString())
            ),
            with: {
                bookingBids: {
                    orderBy: [asc(bookingBid.amount)]
                }
            }
        });

        for (const bookingRecord of expiredBookings) {
            try {
                logger.info(`[${tenantSlug}] Processing expired bidding for booking ${bookingRecord.bookingNumber}`);

                if (bookingRecord.bookingBids && bookingRecord.bookingBids.length > 0) {
                    // Assign to lowest bidder
                    const lowestBid = bookingRecord.bookingBids[0];
                    
                    await db.update(booking)
                        .set({
                            technicianId: lowestBid.technicianId,
                            status: 'ASSIGNED',
                            basePrice: lowestBid.amount, // Use bid amount
                            updatedAt: new Date().toISOString(),
                        })
                        .where(eq(booking.id, bookingRecord.id));

                    // Create event
                    await db.insert(bookingEvent).values({
                        id: crypto.randomUUID(),
                        bookingId: bookingRecord.id,
                        eventType: 'ASSIGNED',
                        description: `Assigned to winning bidder with amount ₹${lowestBid.amount}`,
                    });

                    // Notify technician
                    await WebhookService.notifyTechnicianAssignment(bookingRecord.id);
                    logger.info(`[${tenantSlug}] Assigned winning bidder ${lowestBid.technicianId} for booking ${bookingRecord.id}`);
                } else {
                    // No bids placed, auto-assign best technician
                    logger.info(`[${tenantSlug}] No bids for booking ${bookingRecord.bookingNumber}, falling back to auto-assign`);
                    const technicianId = await TechnicianMatchingService.assignTechnician(bookingRecord.id);
                    
                    if (technicianId) {
                        await WebhookService.notifyTechnicianAssignment(bookingRecord.id);
                    } else {
                        // Could not find anyone
                        logger.warn(`[${tenantSlug}] Failed to auto-assign technician for booking ${bookingRecord.id}`);
                    }
                }
            } catch (err) {
                logger.error(`[${tenantSlug}] Failed to process booking ${bookingRecord.id} in cron`, err);
            }
        }
    }
}

export default new BiddingCronService();
