ALTER TABLE "Booking" ADD COLUMN "landmark" text;--> statement-breakpoint
ALTER TABLE "Booking" ADD COLUMN "locationSource" text DEFAULT 'MANUAL';--> statement-breakpoint
ALTER TABLE "Booking" ADD COLUMN "assignedTravelMinutes" integer;--> statement-breakpoint
ALTER TABLE "Booking" ADD COLUMN "assignedDistanceKm" double precision;--> statement-breakpoint
ALTER TABLE "Technician" ADD COLUMN "lastLatitude" double precision;--> statement-breakpoint
ALTER TABLE "Technician" ADD COLUMN "lastLongitude" double precision;--> statement-breakpoint
ALTER TABLE "Technician" ADD COLUMN "lastLocationAt" timestamp(3);--> statement-breakpoint
ALTER TABLE "Technician" ADD COLUMN "maxTravelDistanceKm" double precision DEFAULT 20 NOT NULL;--> statement-breakpoint
ALTER TABLE "Technician" ADD COLUMN "maxTravelMinutes" integer DEFAULT 45 NOT NULL;--> statement-breakpoint
ALTER TABLE "Tenant" ADD COLUMN "travelConfig" jsonb;