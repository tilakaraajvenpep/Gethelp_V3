-- Current sql file was generated after introspecting the database
-- If you want to run this migration please uncomment this code before executing migrations
/*
CREATE TYPE "public"."AddonStatus" AS ENUM('PENDING', 'APPROVED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."BookingEventType" AS ENUM('CREATED', 'ASSIGNED', 'ACCEPTED', 'REJECTED', 'CONFIRMED', 'TECHNICIAN_REACHED', 'STARTED', 'PAUSED', 'RESUMED', 'ADDON_REQUESTED', 'ADDON_APPROVED', 'ADDON_REJECTED', 'COMPLETED', 'OTP_VERIFIED', 'CANCELLED', 'DISPUTED', 'TECHNICIAN_CANCELLED', 'TECHNICIAN_REASSIGNED', 'REASSIGNMENT_FAILED', 'CUSTOMER_CANCELLED', 'ADMIN_CANCELLED');--> statement-breakpoint
CREATE TYPE "public"."BookingStatus" AS ENUM('PENDING', 'ASSIGNED', 'CONFIRMED', 'TECHNICIAN_REACHED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'DISPUTED', 'REASSIGNING', 'ESCALATION_REQUIRED');--> statement-breakpoint
CREATE TYPE "public"."ConflictStatus" AS ENUM('OPEN', 'UNDER_REVIEW', 'RESOLVED');--> statement-breakpoint
CREATE TYPE "public"."ExperienceLevel" AS ENUM('NOVICE', 'INTERMEDIATE', 'EXPERT');--> statement-breakpoint
CREATE TYPE "public"."PaymentMethod" AS ENUM('DEPOSIT', 'FULL_PAYMENT');--> statement-breakpoint
CREATE TYPE "public"."PaymentMode" AS ENUM('ONLINE', 'CASH', 'UPI');--> statement-breakpoint
CREATE TYPE "public"."PaymentStatus" AS ENUM('PENDING', 'PROCESSING', 'SUCCESS', 'FAILED', 'REFUNDED');--> statement-breakpoint
CREATE TYPE "public"."PayoutStatus" AS ENUM('PENDING', 'APPROVED', 'PROCESSING', 'COMPLETED', 'FAILED', 'REJECTED');--> statement-breakpoint
CREATE TYPE "public"."TechnicianCancelReason" AS ENUM('EMERGENCY', 'VEHICLE_ISSUE', 'OUT_OF_SERVICE_AREA', 'SAFETY_ISSUE', 'DOUBLE_BOOKED', 'OTHER');--> statement-breakpoint
CREATE TYPE "public"."TechnicianStatus" AS ENUM('PENDING', 'ACTIVE', 'INACTIVE', 'SUSPENDED');--> statement-breakpoint
CREATE TYPE "public"."UserRole" AS ENUM('SUPER_ADMIN', 'ADMIN', 'MANAGER');--> statement-breakpoint
CREATE TYPE "public"."WebhookStatus" AS ENUM('PENDING', 'SUCCESS', 'FAILED', 'RETRYING');--> statement-breakpoint
CREATE TABLE "BookingBid" (
	"id" text PRIMARY KEY NOT NULL,
	"bookingId" text NOT NULL,
	"technicianId" text NOT NULL,
	"amount" double precision NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ScheduleConflict" (
	"id" text PRIMARY KEY NOT NULL,
	"technicianId" text NOT NULL,
	"bookingIdA" text NOT NULL,
	"bookingIdB" text NOT NULL,
	"conflictReason" text NOT NULL,
	"status" "ConflictStatus" DEFAULT 'OPEN' NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "TechnicianLeave" (
	"id" text PRIMARY KEY NOT NULL,
	"technicianId" text NOT NULL,
	"tenantId" text NOT NULL,
	"leaveDate" timestamp(3) NOT NULL,
	"reason" text,
	"isFullDay" boolean DEFAULT true NOT NULL,
	"startTime" text,
	"endTime" text,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "TechnicianCancellation" (
	"id" text PRIMARY KEY NOT NULL,
	"bookingId" text NOT NULL,
	"technicianId" text NOT NULL,
	"reasonType" "TechnicianCancelReason" DEFAULT 'OTHER' NOT NULL,
	"note" text,
	"reassignedTo" text,
	"wasReassigned" boolean DEFAULT false NOT NULL,
	"attemptNumber" integer DEFAULT 1 NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "_prisma_migrations" (
	"id" varchar(36) PRIMARY KEY NOT NULL,
	"checksum" varchar(64) NOT NULL,
	"finished_at" timestamp with time zone,
	"migration_name" varchar(255) NOT NULL,
	"logs" text,
	"rolled_back_at" timestamp with time zone,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"applied_steps_count" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "User" (
	"id" text PRIMARY KEY NOT NULL,
	"tenantId" text NOT NULL,
	"email" text NOT NULL,
	"passwordHash" text NOT NULL,
	"firstName" text NOT NULL,
	"lastName" text NOT NULL,
	"role" "UserRole" DEFAULT 'ADMIN' NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"lastLoginAt" timestamp(3),
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "TechnicianService" (
	"id" text PRIMARY KEY NOT NULL,
	"technicianId" text NOT NULL,
	"serviceId" text NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Category" (
	"id" text PRIMARY KEY NOT NULL,
	"tenantId" text NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"iconUrl" text,
	"displayOrder" integer DEFAULT 0 NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "BookingEvent" (
	"id" text PRIMARY KEY NOT NULL,
	"bookingId" text NOT NULL,
	"eventType" "BookingEventType" NOT NULL,
	"description" text,
	"metadata" jsonb,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "BookingAddon" (
	"id" text PRIMARY KEY NOT NULL,
	"bookingId" text NOT NULL,
	"addonId" text NOT NULL,
	"quantity" integer DEFAULT 1 NOT NULL,
	"price" double precision NOT NULL,
	"status" "AddonStatus" DEFAULT 'PENDING' NOT NULL,
	"requestedAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"respondedAt" timestamp(3)
);
--> statement-breakpoint
CREATE TABLE "OtpVerification" (
	"id" text PRIMARY KEY NOT NULL,
	"bookingId" text NOT NULL,
	"otpHash" text NOT NULL,
	"expiresAt" timestamp(3) NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"verified" boolean DEFAULT false NOT NULL,
	"verifiedAt" timestamp(3),
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Payment" (
	"id" text PRIMARY KEY NOT NULL,
	"tenantId" text NOT NULL,
	"bookingId" text NOT NULL,
	"amount" double precision NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"paymentMethod" "PaymentMethod" NOT NULL,
	"paymentMode" "PaymentMode" DEFAULT 'ONLINE' NOT NULL,
	"gatewayProvider" text,
	"gatewayPaymentId" text,
	"gatewayOrderId" text,
	"status" "PaymentStatus" DEFAULT 'PENDING' NOT NULL,
	"metadata" jsonb,
	"failureReason" text,
	"paidAt" timestamp(3),
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Payout" (
	"id" text PRIMARY KEY NOT NULL,
	"tenantId" text NOT NULL,
	"technicianId" text NOT NULL,
	"paymentId" text NOT NULL,
	"amount" double precision NOT NULL,
	"platformFee" double precision DEFAULT 0 NOT NULL,
	"netAmount" double precision NOT NULL,
	"status" "PayoutStatus" DEFAULT 'PENDING' NOT NULL,
	"transferMethod" text,
	"transferId" text,
	"transferDate" timestamp(3),
	"approvedBy" text,
	"approvedAt" timestamp(3),
	"rejectedReason" text,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "WebhookLog" (
	"id" text PRIMARY KEY NOT NULL,
	"tenantId" text NOT NULL,
	"url" text NOT NULL,
	"event" text NOT NULL,
	"payload" jsonb NOT NULL,
	"headers" jsonb,
	"status" "WebhookStatus" DEFAULT 'PENDING' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"lastAttemptAt" timestamp(3),
	"responseStatus" integer,
	"responseBody" text,
	"errorMessage" text,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "AuditLog" (
	"id" text PRIMARY KEY NOT NULL,
	"tenantId" text NOT NULL,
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
CREATE TABLE "TechnicianAvailability" (
	"id" text PRIMARY KEY NOT NULL,
	"technicianId" text NOT NULL,
	"dayOfWeek" integer NOT NULL,
	"startTime" text NOT NULL,
	"endTime" text NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) NOT NULL,
	"weekStartDate" timestamp(3)
);
--> statement-breakpoint
CREATE TABLE "Technician" (
	"id" text PRIMARY KEY NOT NULL,
	"tenantId" text NOT NULL,
	"firstName" text NOT NULL,
	"lastName" text NOT NULL,
	"phone" text NOT NULL,
	"email" text,
	"whatsappNumber" text NOT NULL,
	"profilePhotoUrl" text,
	"idProofUrl" text,
	"addressProofUrl" text,
	"status" "TechnicianStatus" DEFAULT 'PENDING' NOT NULL,
	"isAvailable" boolean DEFAULT true NOT NULL,
	"isVerified" boolean DEFAULT false NOT NULL,
	"latitude" double precision,
	"longitude" double precision,
	"serviceRadius" double precision DEFAULT 10 NOT NULL,
	"bankAccountNumber" text,
	"bankIfscCode" text,
	"bankAccountName" text,
	"upiId" text,
	"averageRating" double precision DEFAULT 0 NOT NULL,
	"totalRatings" integer DEFAULT 0 NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) NOT NULL,
	"experienceLevel" "ExperienceLevel" DEFAULT 'INTERMEDIATE' NOT NULL,
	"cancellationCount" integer DEFAULT 0 NOT NULL,
	"lastCancellationAt" timestamp(3),
	"reliabilityScore" double precision DEFAULT 100 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Service" (
	"id" text PRIMARY KEY NOT NULL,
	"tenantId" text NOT NULL,
	"categoryId" text NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"description" text,
	"imageUrl" text,
	"basePrice" double precision NOT NULL,
	"baseDuration" integer NOT NULL,
	"hourlyRate" double precision DEFAULT 0 NOT NULL,
	"requiresDeposit" boolean DEFAULT false NOT NULL,
	"depositAmount" double precision DEFAULT 0 NOT NULL,
	"displayOrder" integer DEFAULT 0 NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) NOT NULL,
	"bufferTime" integer DEFAULT 0 NOT NULL,
	"travelBuffer" integer DEFAULT 30 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Customer" (
	"id" text PRIMARY KEY NOT NULL,
	"tenantId" text NOT NULL,
	"firstName" text NOT NULL,
	"lastName" text,
	"phone" text NOT NULL,
	"whatsappNumber" text NOT NULL,
	"email" text,
	"address" text,
	"latitude" double precision,
	"longitude" double precision,
	"city" text,
	"state" text,
	"pincode" text,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) NOT NULL,
	"passwordHash" text,
	"cancellationPenalty" double precision DEFAULT 0 NOT NULL,
	"isBlocked" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Addon" (
	"id" text PRIMARY KEY NOT NULL,
	"serviceId" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"price" double precision NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) NOT NULL,
	"duration" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Booking" (
	"id" text PRIMARY KEY NOT NULL,
	"tenantId" text NOT NULL,
	"customerId" text NOT NULL,
	"serviceId" text NOT NULL,
	"technicianId" text,
	"bookingNumber" text NOT NULL,
	"scheduledDate" timestamp(3) NOT NULL,
	"scheduledTime" text NOT NULL,
	"serviceAddress" text NOT NULL,
	"serviceLatitude" double precision,
	"serviceLongitude" double precision,
	"status" "BookingStatus" DEFAULT 'PENDING' NOT NULL,
	"technicianReachedAt" timestamp(3),
	"startedAt" timestamp(3),
	"completedAt" timestamp(3),
	"cancelledAt" timestamp(3),
	"basePrice" double precision NOT NULL,
	"baseDuration" integer NOT NULL,
	"hourlyRate" double precision NOT NULL,
	"actualDuration" integer,
	"addonsTotal" double precision DEFAULT 0 NOT NULL,
	"subtotal" double precision DEFAULT 0 NOT NULL,
	"taxAmount" double precision DEFAULT 0 NOT NULL,
	"totalAmount" double precision DEFAULT 0 NOT NULL,
	"depositAmount" double precision DEFAULT 0 NOT NULL,
	"depositPaid" boolean DEFAULT false NOT NULL,
	"customerNotes" text,
	"technicianNotes" text,
	"cancellationReason" text,
	"otpVerified" boolean DEFAULT false NOT NULL,
	"otpVerifiedAt" timestamp(3),
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) NOT NULL,
	"biddingEndsAt" timestamp(3),
	"estimatedMinutesLeft" integer,
	"progressPercent" integer DEFAULT 0 NOT NULL,
	"subStatus" text,
	"reservedUntil" timestamp(3),
	"safetyBuffer" integer,
	"travelBuffer" integer,
	"cancelledByTechnicianId" text,
	"maxReassignmentAttempts" integer DEFAULT 3 NOT NULL,
	"reassignmentAttempts" integer DEFAULT 0 NOT NULL,
	"addonsDuration" integer DEFAULT 0 NOT NULL,
	"totalDuration" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "Tenant" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"isActive" boolean DEFAULT true NOT NULL,
	"whatsappWebhookUrl" text,
	"whatsappWebhookSecret" text,
	"paymentWebhookUrl" text,
	"razorpayKeyId" text,
	"razorpayKeySecret" text,
	"stripeSecretKey" text,
	"stripePublishableKey" text,
	"taxPercentage" double precision DEFAULT 0 NOT NULL,
	"currency" text DEFAULT 'INR' NOT NULL,
	"timezone" text DEFAULT 'Asia/Kolkata' NOT NULL,
	"createdAt" timestamp(3) DEFAULT CURRENT_TIMESTAMP NOT NULL,
	"updatedAt" timestamp(3) NOT NULL,
	"subscriptionDays" integer DEFAULT 30,
	"validUntil" timestamp(3),
	"platformFeePercentage" double precision DEFAULT 5 NOT NULL,
	"logoUrl" text,
	"serviceLocation" text,
	"maxDailyWorkMinutes" integer DEFAULT 480 NOT NULL,
	"phone" text,
	"serviceEmail" text,
	"servicePhone" text,
	"serviceWhatsapp" text
);
--> statement-breakpoint
ALTER TABLE "BookingBid" ADD CONSTRAINT "BookingBid_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "public"."Booking"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "BookingBid" ADD CONSTRAINT "BookingBid_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "public"."Technician"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "ScheduleConflict" ADD CONSTRAINT "ScheduleConflict_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "public"."Technician"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "TechnicianLeave" ADD CONSTRAINT "TechnicianLeave_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "public"."Technician"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "TechnicianCancellation" ADD CONSTRAINT "TechnicianCancellation_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "public"."Booking"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "TechnicianCancellation" ADD CONSTRAINT "TechnicianCancellation_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "public"."Technician"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "User" ADD CONSTRAINT "User_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "TechnicianService" ADD CONSTRAINT "TechnicianService_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "public"."Technician"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "TechnicianService" ADD CONSTRAINT "TechnicianService_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "public"."Service"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Category" ADD CONSTRAINT "Category_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "BookingEvent" ADD CONSTRAINT "BookingEvent_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "public"."Booking"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "BookingAddon" ADD CONSTRAINT "BookingAddon_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "public"."Booking"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "BookingAddon" ADD CONSTRAINT "BookingAddon_addonId_fkey" FOREIGN KEY ("addonId") REFERENCES "public"."Addon"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "OtpVerification" ADD CONSTRAINT "OtpVerification_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "public"."Booking"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Payment" ADD CONSTRAINT "Payment_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "public"."Booking"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Payout" ADD CONSTRAINT "Payout_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Payout" ADD CONSTRAINT "Payout_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "public"."Technician"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Payout" ADD CONSTRAINT "Payout_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "public"."Payment"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "WebhookLog" ADD CONSTRAINT "WebhookLog_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "TechnicianAvailability" ADD CONSTRAINT "TechnicianAvailability_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "public"."Technician"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Technician" ADD CONSTRAINT "Technician_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Service" ADD CONSTRAINT "Service_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Service" ADD CONSTRAINT "Service_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "public"."Category"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Customer" ADD CONSTRAINT "Customer_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Addon" ADD CONSTRAINT "Addon_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "public"."Service"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "public"."Customer"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "public"."Service"("id") ON DELETE cascade ON UPDATE cascade;--> statement-breakpoint
ALTER TABLE "Booking" ADD CONSTRAINT "Booking_technicianId_fkey" FOREIGN KEY ("technicianId") REFERENCES "public"."Technician"("id") ON DELETE set null ON UPDATE cascade;--> statement-breakpoint
CREATE INDEX "BookingBid_bookingId_idx" ON "BookingBid" USING btree ("bookingId" text_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "BookingBid_bookingId_technicianId_key" ON "BookingBid" USING btree ("bookingId" text_ops,"technicianId" text_ops);--> statement-breakpoint
CREATE INDEX "BookingBid_technicianId_idx" ON "BookingBid" USING btree ("technicianId" text_ops);--> statement-breakpoint
CREATE INDEX "ScheduleConflict_status_idx" ON "ScheduleConflict" USING btree ("status" enum_ops);--> statement-breakpoint
CREATE INDEX "ScheduleConflict_technicianId_idx" ON "ScheduleConflict" USING btree ("technicianId" text_ops);--> statement-breakpoint
CREATE INDEX "TechnicianLeave_technicianId_leaveDate_idx" ON "TechnicianLeave" USING btree ("technicianId" text_ops,"leaveDate" text_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "TechnicianLeave_technicianId_leaveDate_startTime_endTime_key" ON "TechnicianLeave" USING btree ("technicianId" text_ops,"leaveDate" text_ops,"startTime" text_ops,"endTime" text_ops);--> statement-breakpoint
CREATE INDEX "TechnicianCancellation_bookingId_idx" ON "TechnicianCancellation" USING btree ("bookingId" text_ops);--> statement-breakpoint
CREATE INDEX "TechnicianCancellation_createdAt_idx" ON "TechnicianCancellation" USING btree ("createdAt" timestamp_ops);--> statement-breakpoint
CREATE INDEX "TechnicianCancellation_technicianId_idx" ON "TechnicianCancellation" USING btree ("technicianId" text_ops);--> statement-breakpoint
CREATE INDEX "User_email_idx" ON "User" USING btree ("email" text_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "User_tenantId_email_key" ON "User" USING btree ("tenantId" text_ops,"email" text_ops);--> statement-breakpoint
CREATE INDEX "User_tenantId_idx" ON "User" USING btree ("tenantId" text_ops);--> statement-breakpoint
CREATE INDEX "TechnicianService_serviceId_idx" ON "TechnicianService" USING btree ("serviceId" text_ops);--> statement-breakpoint
CREATE INDEX "TechnicianService_technicianId_idx" ON "TechnicianService" USING btree ("technicianId" text_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "TechnicianService_technicianId_serviceId_key" ON "TechnicianService" USING btree ("technicianId" text_ops,"serviceId" text_ops);--> statement-breakpoint
CREATE INDEX "Category_isActive_idx" ON "Category" USING btree ("isActive" bool_ops);--> statement-breakpoint
CREATE INDEX "Category_tenantId_idx" ON "Category" USING btree ("tenantId" text_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "Category_tenantId_slug_key" ON "Category" USING btree ("tenantId" text_ops,"slug" text_ops);--> statement-breakpoint
CREATE INDEX "BookingEvent_bookingId_idx" ON "BookingEvent" USING btree ("bookingId" text_ops);--> statement-breakpoint
CREATE INDEX "BookingEvent_createdAt_idx" ON "BookingEvent" USING btree ("createdAt" timestamp_ops);--> statement-breakpoint
CREATE INDEX "BookingEvent_eventType_idx" ON "BookingEvent" USING btree ("eventType" enum_ops);--> statement-breakpoint
CREATE INDEX "BookingAddon_addonId_idx" ON "BookingAddon" USING btree ("addonId" text_ops);--> statement-breakpoint
CREATE INDEX "BookingAddon_bookingId_idx" ON "BookingAddon" USING btree ("bookingId" text_ops);--> statement-breakpoint
CREATE INDEX "BookingAddon_status_idx" ON "BookingAddon" USING btree ("status" enum_ops);--> statement-breakpoint
CREATE INDEX "OtpVerification_bookingId_idx" ON "OtpVerification" USING btree ("bookingId" text_ops);--> statement-breakpoint
CREATE INDEX "OtpVerification_expiresAt_idx" ON "OtpVerification" USING btree ("expiresAt" timestamp_ops);--> statement-breakpoint
CREATE INDEX "Payment_bookingId_idx" ON "Payment" USING btree ("bookingId" text_ops);--> statement-breakpoint
CREATE INDEX "Payment_gatewayPaymentId_idx" ON "Payment" USING btree ("gatewayPaymentId" text_ops);--> statement-breakpoint
CREATE INDEX "Payment_status_idx" ON "Payment" USING btree ("status" enum_ops);--> statement-breakpoint
CREATE INDEX "Payment_tenantId_idx" ON "Payment" USING btree ("tenantId" text_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "Payout_paymentId_key" ON "Payout" USING btree ("paymentId" text_ops);--> statement-breakpoint
CREATE INDEX "Payout_status_idx" ON "Payout" USING btree ("status" enum_ops);--> statement-breakpoint
CREATE INDEX "Payout_technicianId_idx" ON "Payout" USING btree ("technicianId" text_ops);--> statement-breakpoint
CREATE INDEX "Payout_tenantId_idx" ON "Payout" USING btree ("tenantId" text_ops);--> statement-breakpoint
CREATE INDEX "WebhookLog_createdAt_idx" ON "WebhookLog" USING btree ("createdAt" timestamp_ops);--> statement-breakpoint
CREATE INDEX "WebhookLog_event_idx" ON "WebhookLog" USING btree ("event" text_ops);--> statement-breakpoint
CREATE INDEX "WebhookLog_status_idx" ON "WebhookLog" USING btree ("status" enum_ops);--> statement-breakpoint
CREATE INDEX "WebhookLog_tenantId_idx" ON "WebhookLog" USING btree ("tenantId" text_ops);--> statement-breakpoint
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog" USING btree ("createdAt" timestamp_ops);--> statement-breakpoint
CREATE INDEX "AuditLog_entity_idx" ON "AuditLog" USING btree ("entity" text_ops);--> statement-breakpoint
CREATE INDEX "AuditLog_tenantId_idx" ON "AuditLog" USING btree ("tenantId" text_ops);--> statement-breakpoint
CREATE INDEX "AuditLog_userId_idx" ON "AuditLog" USING btree ("userId" text_ops);--> statement-breakpoint
CREATE INDEX "TechnicianAvailability_dayOfWeek_idx" ON "TechnicianAvailability" USING btree ("dayOfWeek" int4_ops);--> statement-breakpoint
CREATE INDEX "TechnicianAvailability_technicianId_dayOfWeek_weekStartDate_idx" ON "TechnicianAvailability" USING btree ("technicianId" timestamp_ops,"dayOfWeek" text_ops,"weekStartDate" text_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "TechnicianAvailability_technicianId_dayOfWeek_weekStartDate_key" ON "TechnicianAvailability" USING btree ("technicianId" int4_ops,"dayOfWeek" timestamp_ops,"weekStartDate" timestamp_ops);--> statement-breakpoint
CREATE INDEX "TechnicianAvailability_technicianId_idx" ON "TechnicianAvailability" USING btree ("technicianId" text_ops);--> statement-breakpoint
CREATE INDEX "Technician_isAvailable_idx" ON "Technician" USING btree ("isAvailable" bool_ops);--> statement-breakpoint
CREATE INDEX "Technician_status_idx" ON "Technician" USING btree ("status" enum_ops);--> statement-breakpoint
CREATE INDEX "Technician_tenantId_idx" ON "Technician" USING btree ("tenantId" text_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "Technician_tenantId_phone_key" ON "Technician" USING btree ("tenantId" text_ops,"phone" text_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "Technician_tenantId_whatsappNumber_key" ON "Technician" USING btree ("tenantId" text_ops,"whatsappNumber" text_ops);--> statement-breakpoint
CREATE INDEX "Service_categoryId_idx" ON "Service" USING btree ("categoryId" text_ops);--> statement-breakpoint
CREATE INDEX "Service_isActive_idx" ON "Service" USING btree ("isActive" bool_ops);--> statement-breakpoint
CREATE INDEX "Service_tenantId_idx" ON "Service" USING btree ("tenantId" text_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "Service_tenantId_slug_key" ON "Service" USING btree ("tenantId" text_ops,"slug" text_ops);--> statement-breakpoint
CREATE INDEX "Customer_tenantId_idx" ON "Customer" USING btree ("tenantId" text_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "Customer_tenantId_phone_key" ON "Customer" USING btree ("tenantId" text_ops,"phone" text_ops);--> statement-breakpoint
CREATE INDEX "Customer_whatsappNumber_idx" ON "Customer" USING btree ("whatsappNumber" text_ops);--> statement-breakpoint
CREATE INDEX "Addon_isActive_idx" ON "Addon" USING btree ("isActive" bool_ops);--> statement-breakpoint
CREATE INDEX "Addon_serviceId_idx" ON "Addon" USING btree ("serviceId" text_ops);--> statement-breakpoint
CREATE INDEX "Booking_bookingNumber_idx" ON "Booking" USING btree ("bookingNumber" text_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "Booking_bookingNumber_key" ON "Booking" USING btree ("bookingNumber" text_ops);--> statement-breakpoint
CREATE INDEX "Booking_customerId_idx" ON "Booking" USING btree ("customerId" text_ops);--> statement-breakpoint
CREATE INDEX "Booking_scheduledDate_idx" ON "Booking" USING btree ("scheduledDate" timestamp_ops);--> statement-breakpoint
CREATE INDEX "Booking_serviceId_idx" ON "Booking" USING btree ("serviceId" text_ops);--> statement-breakpoint
CREATE INDEX "Booking_status_idx" ON "Booking" USING btree ("status" enum_ops);--> statement-breakpoint
CREATE INDEX "Booking_technicianId_idx" ON "Booking" USING btree ("technicianId" text_ops);--> statement-breakpoint
CREATE INDEX "Booking_technicianId_reservedUntil_idx" ON "Booking" USING btree ("technicianId" timestamp_ops,"reservedUntil" timestamp_ops);--> statement-breakpoint
CREATE INDEX "Booking_technicianId_status_scheduledDate_idx" ON "Booking" USING btree ("technicianId" enum_ops,"status" text_ops,"scheduledDate" enum_ops);--> statement-breakpoint
CREATE INDEX "Booking_tenantId_idx" ON "Booking" USING btree ("tenantId" text_ops);--> statement-breakpoint
CREATE INDEX "Tenant_isActive_idx" ON "Tenant" USING btree ("isActive" bool_ops);--> statement-breakpoint
CREATE INDEX "Tenant_slug_idx" ON "Tenant" USING btree ("slug" text_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "Tenant_slug_key" ON "Tenant" USING btree ("slug" text_ops);
*/