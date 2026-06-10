import { pgTable, text, doublePrecision, timestamp, integer, uniqueIndex } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

export const dailyTenantMetrics = pgTable("DailyTenantMetrics", {
    id: text().primaryKey().notNull(),
    tenantId: text().notNull(),
    date: text().notNull(), // 'YYYY-MM-DD'
    bookingsCreatedCount: integer().default(0).notNull(),
    bookingsCompletedCount: integer().default(0).notNull(),
    revenueAmount: doublePrecision().default(0).notNull(),
    platformFeeAmount: doublePrecision().default(0).notNull(),
    updatedAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
    uniqueIndex("DailyTenantMetrics_tenantId_date_key").using("btree", table.tenantId.asc(), table.date.asc())
]);

export const dailyBookingMetrics = pgTable("DailyBookingMetrics", {
    id: text().primaryKey().notNull(),
    date: text().notNull(), // 'YYYY-MM-DD'
    status: text().notNull(),
    count: integer().default(0).notNull(),
    updatedAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
    uniqueIndex("DailyBookingMetrics_date_status_key").using("btree", table.date.asc(), table.status.asc())
]);

export const dailyRevenueMetrics = pgTable("DailyRevenueMetrics", {
    id: text().primaryKey().notNull(),
    date: text().notNull(), // 'YYYY-MM-DD'
    paymentMethod: text().notNull(),
    totalAmount: doublePrecision().default(0).notNull(),
    updatedAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
    uniqueIndex("DailyRevenueMetrics_date_paymentMethod_key").using("btree", table.date.asc(), table.paymentMethod.asc())
]);
