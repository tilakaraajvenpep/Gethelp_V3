DROP TABLE "BookingBid" CASCADE;--> statement-breakpoint
ALTER TABLE "Booking" DROP COLUMN "biddingEndsAt";--> statement-breakpoint
ALTER TABLE "Tenant" ADD COLUMN IF NOT EXISTS "serviceAreas" jsonb;