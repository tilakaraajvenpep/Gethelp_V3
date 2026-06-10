CREATE TABLE "UserSession" (
	"id" text PRIMARY KEY NOT NULL,
	"userId" text NOT NULL,
	"tenantId" text,
	"role" text NOT NULL,
	"currentRefreshId" text NOT NULL,
	"previousRefreshId" text,
	"sessionVersion" integer DEFAULT 1 NOT NULL,
	"rotatedAt" timestamp(3),
	"sessionExpiresAt" timestamp(3) NOT NULL,
	"revokedAt" timestamp(3),
	"revokedReason" text,
	"userAgent" text,
	"deviceName" text,
	"ipAddress" text,
	"lastUsedAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
ALTER TABLE "Tenant" ADD COLUMN "subdomain" text NOT NULL;--> statement-breakpoint
ALTER TABLE "Tenant" ADD COLUMN "customDomain" text;--> statement-breakpoint
CREATE INDEX "UserSession_userId_idx" ON "UserSession" USING btree ("userId" text_ops);--> statement-breakpoint
CREATE INDEX "UserSession_tenantId_idx" ON "UserSession" USING btree ("tenantId" text_ops);--> statement-breakpoint
CREATE INDEX "UserSession_userTenant_idx" ON "UserSession" USING btree ("userId","tenantId");--> statement-breakpoint
CREATE UNIQUE INDEX "UserSession_currentRefreshId_unique" ON "UserSession" USING btree ("currentRefreshId" text_ops) WHERE "UserSession"."revokedAt" is null;--> statement-breakpoint
CREATE INDEX "UserSession_previousRefreshId_idx" ON "UserSession" USING btree ("previousRefreshId" text_ops);--> statement-breakpoint
CREATE INDEX "UserSession_expiresAt_idx" ON "UserSession" USING btree ("sessionExpiresAt" timestamp_ops);--> statement-breakpoint
CREATE INDEX "UserSession_revokedAt_idx" ON "UserSession" USING btree ("revokedAt" timestamp_ops);--> statement-breakpoint
CREATE INDEX "UserSession_active_userId_idx" ON "UserSession" USING btree ("userId") WHERE "UserSession"."revokedAt" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "Tenant_subdomain_key" ON "Tenant" USING btree ("subdomain" text_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "Tenant_customDomain_key" ON "Tenant" USING btree ("customDomain" text_ops);