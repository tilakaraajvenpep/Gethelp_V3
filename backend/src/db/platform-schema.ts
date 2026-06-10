import { pgTable, text, timestamp, boolean, integer, doublePrecision, jsonb, uniqueIndex, index, foreignKey, pgEnum } from "drizzle-orm/pg-core";
import { sql, isNull } from "drizzle-orm";

export const tenantStatus = pgEnum("TenantStatus", ['PROVISIONING', 'ACTIVE', 'MIGRATING', 'SUSPENDED', 'PROVISIONING_FAILED', 'DELETED']);
export const platformUserRole = pgEnum("PlatformUserRole", ['SUPER_ADMIN', 'ADMIN']);
export const migrationStatus = pgEnum("MigrationStatus", ['STARTED', 'COMPLETED', 'FAILED']);

export const tenants = pgTable("Tenant", {
    id: text().primaryKey().notNull(),
    name: text().notNull(),
    slug: text().notNull(),
    subdomain: text().notNull(),
    customDomain: text(),
    status: tenantStatus().default('PROVISIONING').notNull(),
    createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
    updatedAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
    uniqueIndex("Tenant_slug_key").using("btree", table.slug.asc().nullsLast().op("text_ops")),
    uniqueIndex("Tenant_subdomain_key").using("btree", table.subdomain.asc().nullsLast().op("text_ops")),
    uniqueIndex("Tenant_customDomain_key").using("btree", table.customDomain.asc().nullsLast().op("text_ops")),
    index("Tenant_status_idx").using("btree", table.status.asc().nullsLast().op("enum_ops")),
]);

export const users = pgTable("User", {
    id: text().primaryKey().notNull(),
    email: text().notNull(),
    passwordHash: text().notNull(),
    firstName: text().notNull(),
    lastName: text().notNull(),
    role: platformUserRole().default('ADMIN').notNull(),
    tenantId: text(), // Nullable for SUPER_ADMIN
    isActive: boolean().default(true).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
    updatedAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
    uniqueIndex("User_email_key").using("btree", table.email.asc().nullsLast().op("text_ops")),
    index("User_tenantId_idx").using("btree", table.tenantId.asc().nullsLast().op("text_ops")),
    foreignKey({
        columns: [table.tenantId],
        foreignColumns: [tenants.id],
        name: "User_tenantId_fkey"
    }).onUpdate("cascade").onDelete("cascade"),
]);

export const plans = pgTable("SubscriptionPlan", {
    id: text().primaryKey().notNull(),
    name: text().notNull(),
    price: doublePrecision().notNull(),
    features: jsonb(),
    createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
    updatedAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
});

export const subscriptions = pgTable("TenantSubscription", {
    id: text().primaryKey().notNull(),
    tenantId: text().notNull(),
    planId: text().notNull(),
    status: text().notNull(), // 'ACTIVE', 'EXPIRED', 'CANCELLED'
    validUntil: timestamp({ precision: 3, mode: 'string' }),
    createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
    updatedAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
    index("TenantSubscription_tenantId_idx").using("btree", table.tenantId.asc().nullsLast().op("text_ops")),
    foreignKey({
        columns: [table.tenantId],
        foreignColumns: [tenants.id],
        name: "TenantSubscription_tenantId_fkey"
    }).onUpdate("cascade").onDelete("cascade"),
    foreignKey({
        columns: [table.planId],
        foreignColumns: [plans.id],
        name: "TenantSubscription_planId_fkey"
    }).onUpdate("cascade").onDelete("cascade"),
]);

export const tenantDatabaseRegistry = pgTable("TenantDatabaseRegistry", {
    id: text().primaryKey().notNull(),
    tenantId: text().notNull(),
    host: text().notNull(),
    port: integer().notNull(),
    databaseName: text().notNull(),
    username: text().notNull(),
    encryptedPassword: text().notNull(),
    sslEnabled: boolean().default(false).notNull(),
    lastConnectionAt: timestamp({ precision: 3, mode: 'string' }),
    createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
    updatedAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
    uniqueIndex("TenantDatabaseRegistry_tenantId_key").using("btree", table.tenantId.asc().nullsLast().op("text_ops")),
    foreignKey({
        columns: [table.tenantId],
        foreignColumns: [tenants.id],
        name: "TenantDatabaseRegistry_tenantId_fkey"
    }).onUpdate("cascade").onDelete("cascade"),
]);

export const tenantMigrationHistory = pgTable("TenantMigrationHistory", {
    id: text().primaryKey().notNull(),
    tenantId: text().notNull(),
    migrationVersion: text().notNull(),
    status: migrationStatus().notNull(),
    startedAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
    completedAt: timestamp({ precision: 3, mode: 'string' }),
    errorMessage: text(),
}, (table) => [
    index("TenantMigrationHistory_tenantId_idx").using("btree", table.tenantId.asc().nullsLast().op("text_ops")),
    foreignKey({
        columns: [table.tenantId],
        foreignColumns: [tenants.id],
        name: "TenantMigrationHistory_tenantId_fkey"
    }).onUpdate("cascade").onDelete("cascade"),
]);

export const auditLogs = pgTable("PlatformAuditLog", {
    id: text().primaryKey().notNull(),
    tenantId: text(), // Nullable for global logs
    userId: text(),
    action: text().notNull(),
    entity: text().notNull(),
    entityId: text(),
    changes: jsonb(),
    ipAddress: text(),
    userAgent: text(),
    createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
    index("PlatformAuditLog_tenantId_idx").using("btree", table.tenantId.asc().nullsLast().op("text_ops")),
    index("PlatformAuditLog_createdAt_idx").using("btree", table.createdAt.asc().nullsLast().op("timestamp_ops")),
]);

export const userSessions = pgTable("UserSession", {
    id: text().primaryKey().notNull(), // Stable Session ID
    userId: text().notNull(),
    tenantId: text(),
    role: text().notNull(),
    currentRefreshId: text().notNull(),
    previousRefreshId: text(),
    sessionVersion: integer().default(1).notNull(),
    rotatedAt: timestamp({ precision: 3, mode: 'string' }),
    sessionExpiresAt: timestamp({ precision: 3, mode: 'string' }).notNull(),
    revokedAt: timestamp({ precision: 3, mode: 'string' }),
    revokedReason: text(),
    userAgent: text(),
    deviceName: text(),
    ipAddress: text(),
    lastUsedAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
    createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
    index("UserSession_userId_idx").using("btree", table.userId.asc().nullsLast().op("text_ops")),
    index("UserSession_tenantId_idx").using("btree", table.tenantId.asc().nullsLast().op("text_ops")),
    index("UserSession_userTenant_idx").using("btree", table.userId, table.tenantId),
    uniqueIndex("UserSession_currentRefreshId_unique").using("btree", table.currentRefreshId.asc().nullsLast().op("text_ops")).where(isNull(table.revokedAt)),
    index("UserSession_previousRefreshId_idx").using("btree", table.previousRefreshId.asc().nullsLast().op("text_ops")),
    index("UserSession_expiresAt_idx").using("btree", table.sessionExpiresAt.asc().nullsLast().op("timestamp_ops")),
    index("UserSession_revokedAt_idx").using("btree", table.revokedAt.asc().nullsLast().op("timestamp_ops")),
    index("UserSession_active_userId_idx").using("btree", table.userId).where(isNull(table.revokedAt)),
]);

