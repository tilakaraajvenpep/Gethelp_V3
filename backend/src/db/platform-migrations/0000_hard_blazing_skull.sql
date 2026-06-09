CREATE TYPE "public"."MigrationStatus" AS ENUM('STARTED', 'COMPLETED', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."PlatformUserRole" AS ENUM('SUPER_ADMIN', 'ADMIN');--> statement-breakpoint
CREATE TYPE "public"."TenantStatus" AS ENUM('PROVISIONING', 'ACTIVE', 'MIGRATING', 'SUSPENDED', 'PROVISIONING_FAILED', 'DELETED');--> statement-breakpoint
CREATE TABLE "PlatformAuditLog" (
	"id" text PRIMARY KEY NOT NULL,
	"tenantId" text,
	"userId" text,
	"action" text NOT NULL,
	"entity" text NOT NULL,
	"entityId" text,
	"changes" jsonb,
	"ipAddress" text,
	"userAgent" text,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "SubscriptionPlan" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"price" double precision NOT NULL,
	"features" jsonb,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "TenantSubscription" (
	"id" text PRIMARY KEY NOT NULL,
	"tenantId" text NOT NULL,
	"planId" text NOT NULL,
	"status" text NOT NULL,
	"validUntil" timestamp(3),
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "TenantDatabaseRegistry" (
	"id" text PRIMARY KEY NOT NULL,
	"tenantId" text NOT NULL,
	"host" text NOT NULL,
	"port" integer NOT NULL,
	"databaseName" text NOT NULL,
	"username" text NOT NULL,
	"encryptedPassword" text NOT NULL,
	"sslEnabled" boolean DEFAULT false NOT NULL,
	"lastConnectionAt" timestamp(3),
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "TenantMigrationHistory" (
	"id" text PRIMARY KEY NOT NULL,
	"tenantId" text NOT NULL,
	"migrationVersion" text NOT NULL,
	"status" "MigrationStatus" NOT NULL,
	"startedAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"completedAt" timestamp(3),
	"errorMessage" text
);
--> statement-breakpoint
CREATE TABLE "Tenant" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"status" "TenantStatus" DEFAULT 'PROVISIONING' NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "User" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"passwordHash" text NOT NULL,
	"firstName" text NOT NULL,
	"lastName" text NOT NULL,
	"role" "PlatformUserRole" DEFAULT 'ADMIN' NOT NULL,
	"tenantId" text,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
ALTER TABLE "TenantSubscription" ADD CONSTRAINT "TenantSubscription_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "TenantSubscription" ADD CONSTRAINT "TenantSubscription_planId_fkey" FOREIGN KEY ("planId") REFERENCES "public"."SubscriptionPlan"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "TenantDatabaseRegistry" ADD CONSTRAINT "TenantDatabaseRegistry_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "TenantMigrationHistory" ADD CONSTRAINT "TenantMigrationHistory_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "User" ADD CONSTRAINT "User_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "PlatformAuditLog_tenantId_idx" ON "PlatformAuditLog" USING btree ("tenantId" text_ops);--> statement-breakpoint
CREATE INDEX "PlatformAuditLog_createdAt_idx" ON "PlatformAuditLog" USING btree ("createdAt" timestamp_ops);--> statement-breakpoint
CREATE INDEX "TenantSubscription_tenantId_idx" ON "TenantSubscription" USING btree ("tenantId" text_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "TenantDatabaseRegistry_tenantId_key" ON "TenantDatabaseRegistry" USING btree ("tenantId" text_ops);--> statement-breakpoint
CREATE INDEX "TenantMigrationHistory_tenantId_idx" ON "TenantMigrationHistory" USING btree ("tenantId" text_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "Tenant_slug_key" ON "Tenant" USING btree ("slug" text_ops);--> statement-breakpoint
CREATE INDEX "Tenant_status_idx" ON "Tenant" USING btree ("status" enum_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "User_email_key" ON "User" USING btree ("email" text_ops);--> statement-breakpoint
CREATE INDEX "User_tenantId_idx" ON "User" USING btree ("tenantId" text_ops);