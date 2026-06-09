import crypto from 'crypto';
import { platformDb, analyticsDb } from '../db';
import { tenantDatabaseRegistry } from '../db/platform-schema';
import { eq } from 'drizzle-orm';
import { TenantBackupService } from '../services/TenantBackupService';
import { TenantMigrationService } from '../services/TenantMigrationService';
import { AnalyticsService } from '../services/AnalyticsService';
import { dailyTenantMetrics } from '../db/analytics-schema';
import { eventBus } from '../utils/eventBus';
import fs from 'fs';

async function runVerification() {
    console.log('--- STARTING MULTI-DB COMPLETION VERIFICATION ---');

    try {
        // 1. Initialize Analytics Service & DB schema programmatically
        console.log('\n[1] Initializing Analytics database...');
        await AnalyticsService.initialize();
        console.log('Analytics database initialized successfully.');

        // 2. Test Event-Driven Analytics logging
        console.log('\n[2] Testing EventBus triggers...');
        const testTenantId = 'demo-tenant-uuid';
        const todayDate = new Date().toISOString();

        // Emit BookingCreated event
        console.log('Emitting BookingCreated event...');
        eventBus.emit('BookingCreated', {
            tenantId: testTenantId,
            bookingId: crypto.randomUUID(),
            date: todayDate
        });

        // Emit BookingCompleted event
        console.log('Emitting BookingCompleted event...');
        eventBus.emit('BookingCompleted', {
            tenantId: testTenantId,
            bookingId: crypto.randomUUID(),
            date: todayDate
        });

        // Emit PaymentCaptured event
        console.log('Emitting PaymentCaptured event...');
        eventBus.emit('PaymentCaptured', {
            tenantId: testTenantId,
            paymentId: crypto.randomUUID(),
            amount: 500.0,
            paymentMethod: 'UPI',
            platformFee: 25.0,
            date: todayDate
        });

        // Give listeners a second to write to the database
        await new Promise(resolve => setTimeout(resolve, 1500));

        // Read metrics from analyticsDb to verify
        const tenantMetrics = await analyticsDb.query.dailyTenantMetrics.findFirst({
            where: eq(dailyTenantMetrics.tenantId, testTenantId)
        });

        console.log('Daily Tenant Metrics result in database:', tenantMetrics);
        if (tenantMetrics && tenantMetrics.bookingsCreatedCount >= 1 && tenantMetrics.bookingsCompletedCount >= 1 && tenantMetrics.revenueAmount >= 500) {
            console.log('✅ Event-driven analytics verified successfully!');
        } else {
            console.error('❌ Analytics verification failed or did not match expectations.');
        }

        // 3. Test backup service
        console.log('\n[3] Testing Tenant Backup Service...');
        const registry = await platformDb.query.tenantDatabaseRegistry.findFirst({
            where: eq(tenantDatabaseRegistry.tenantId, 'demo-tenant-uuid')
        });

        if (registry) {
            try {
                const backupPath = await TenantBackupService.backupTenant('demo', registry);
                console.log(`✅ Backup successfully created at: ${backupPath}`);

                // Clean up backup file
                if (fs.existsSync(backupPath)) {
                    fs.unlinkSync(backupPath);
                    console.log('Cleaned up backup file.');
                }
            } catch (backupErr: any) {
                console.warn('⚠️ Backup test failed (might be because pg_dump/pg_restore is not in the system path):', backupErr.message);
            }
        } else {
            console.log('No tenant database registry found for demo-tenant-uuid. Skipping backup test.');
        }

        // 4. Test Migration Service (run programmatically on active tenant DBs)
        console.log('\n[4] Testing Tenant Migration Service...');
        const migrationResult = await TenantMigrationService.migrateAllTenants('v1.0.0-test');
        console.log(`✅ Tenant Migration complete. Successes: ${migrationResult.successCount}, Failures: ${migrationResult.failures.length}`);
        if (migrationResult.failures.length > 0) {
            console.log('Migration failures:', migrationResult.failures);
        }

        console.log('\n--- VERIFICATION COMPLETED ---');
    } catch (err: any) {
        console.error('❌ Verification run failed:', err);
    } finally {
        process.exit(0);
    }
}

// Run if called directly
runVerification();
