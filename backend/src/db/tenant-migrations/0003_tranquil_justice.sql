CREATE TYPE "public"."BookingOfferStatus" AS ENUM('PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'CLAIMED_BY_OTHER');--> statement-breakpoint
CREATE TABLE "BookingOffer" (
	"id" text PRIMARY KEY NOT NULL,
	"bookingId" text NOT NULL,
	"technicianId" text NOT NULL,
	"status" "BookingOfferStatus" DEFAULT 'PENDING' NOT NULL,
	"expiresAt" timestamp(3) NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
ALTER TABLE "BookingOffer" ADD CONSTRAINT "BookingOffer_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "public"."Booking"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "BookingOffer" ADD CONSTRAINT "BookingOffer_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "public"."Technician"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
CREATE UNIQUE INDEX "BookingOffer_bookingId_technicianId_key" ON "BookingOffer" USING btree ("bookingId" text_ops,"technicianId" text_ops);--> statement-breakpoint
CREATE INDEX "BookingOffer_technicianId_idx" ON "BookingOffer" USING btree ("technicianId" text_ops);