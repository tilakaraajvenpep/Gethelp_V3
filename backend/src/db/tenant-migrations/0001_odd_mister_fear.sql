DROP INDEX "Booking_technicianId_reservedUntil_idx";--> statement-breakpoint
DROP INDEX "Booking_technicianId_status_scheduledDate_idx";--> statement-breakpoint
DROP INDEX "TechnicianAvailability_technicianId_dayOfWeek_weekStartDate_idx";--> statement-breakpoint
DROP INDEX "TechnicianAvailability_technicianId_dayOfWeek_weekStartDate_key";--> statement-breakpoint
DROP INDEX "TechnicianLeave_technicianId_leaveDate_idx";--> statement-breakpoint
DROP INDEX "TechnicianLeave_technicianId_leaveDate_startTime_endTime_key";--> statement-breakpoint
CREATE INDEX "Booking_technicianId_reservedUntil_idx" ON "Booking" USING btree ("technicianId" text_ops,"reservedUntil" timestamp_ops);--> statement-breakpoint
CREATE INDEX "Booking_technicianId_status_scheduledDate_idx" ON "Booking" USING btree ("technicianId" text_ops,"status" enum_ops,"scheduledDate" timestamp_ops);--> statement-breakpoint
CREATE INDEX "TechnicianAvailability_technicianId_dayOfWeek_weekStartDate_idx" ON "TechnicianAvailability" USING btree ("technicianId" text_ops,"dayOfWeek" int4_ops,"weekStartDate" timestamp_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "TechnicianAvailability_technicianId_dayOfWeek_weekStartDate_key" ON "TechnicianAvailability" USING btree ("technicianId" text_ops,"dayOfWeek" int4_ops,"weekStartDate" timestamp_ops);--> statement-breakpoint
CREATE INDEX "TechnicianLeave_technicianId_leaveDate_idx" ON "TechnicianLeave" USING btree ("technicianId" text_ops,"leaveDate" timestamp_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "TechnicianLeave_technicianId_leaveDate_startTime_endTime_key" ON "TechnicianLeave" USING btree ("technicianId" text_ops,"leaveDate" timestamp_ops,"startTime" text_ops,"endTime" text_ops);