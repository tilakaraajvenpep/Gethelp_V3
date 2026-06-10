import { pgTable, index, uniqueIndex, foreignKey, text, doublePrecision, timestamp, boolean, integer, jsonb, pgEnum } from "drizzle-orm/pg-core"
import { sql } from "drizzle-orm"

export const addonStatus = pgEnum("AddonStatus", ['PENDING', 'APPROVED', 'REJECTED'])
export const bookingEventType = pgEnum("BookingEventType", ['CREATED', 'ASSIGNED', 'ACCEPTED', 'REJECTED', 'CONFIRMED', 'TECHNICIAN_REACHED', 'STARTED', 'PAUSED', 'RESUMED', 'ADDON_REQUESTED', 'ADDON_APPROVED', 'ADDON_REJECTED', 'COMPLETED', 'OTP_VERIFIED', 'CANCELLED', 'DISPUTED', 'TECHNICIAN_CANCELLED', 'TECHNICIAN_REASSIGNED', 'REASSIGNMENT_FAILED', 'CUSTOMER_CANCELLED', 'ADMIN_CANCELLED'])
export const bookingStatus = pgEnum("BookingStatus", ['PENDING', 'ASSIGNED', 'CONFIRMED', 'TECHNICIAN_REACHED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'DISPUTED', 'REASSIGNING', 'ESCALATION_REQUIRED'])
export const conflictStatus = pgEnum("ConflictStatus", ['OPEN', 'UNDER_REVIEW', 'RESOLVED'])
export const experienceLevel = pgEnum("ExperienceLevel", ['NOVICE', 'INTERMEDIATE', 'EXPERT'])
export const paymentMethod = pgEnum("PaymentMethod", ['DEPOSIT', 'FULL_PAYMENT'])
export const paymentMode = pgEnum("PaymentMode", ['ONLINE', 'CASH', 'UPI'])
export const paymentStatus = pgEnum("PaymentStatus", ['PENDING', 'PROCESSING', 'SUCCESS', 'FAILED', 'REFUNDED'])
export const payoutStatus = pgEnum("PayoutStatus", ['PENDING', 'APPROVED', 'PROCESSING', 'COMPLETED', 'FAILED', 'REJECTED'])
export const technicianCancelReason = pgEnum("TechnicianCancelReason", ['EMERGENCY', 'VEHICLE_ISSUE', 'OUT_OF_SERVICE_AREA', 'SAFETY_ISSUE', 'DOUBLE_BOOKED', 'OTHER'])
export const technicianStatus = pgEnum("TechnicianStatus", ['PENDING', 'ACTIVE', 'INACTIVE', 'SUSPENDED'])
export const webhookStatus = pgEnum("WebhookStatus", ['PENDING', 'SUCCESS', 'FAILED', 'RETRYING'])
export const bookingOfferStatus = pgEnum("BookingOfferStatus", ['PENDING', 'ACCEPTED', 'DECLINED', 'EXPIRED', 'CLAIMED_BY_OTHER'])


export const tenant = pgTable("Tenant", {
	id: text().primaryKey().notNull(),
	name: text().notNull(),
	slug: text().notNull(),
	isActive: boolean().default(true).notNull(),
	whatsappWebhookUrl: text(),
	whatsappWebhookSecret: text(),
	paymentWebhookUrl: text(),
	razorpayKeyId: text(),
	razorpayKeySecret: text(),
	stripeSecretKey: text(),
	stripePublishableKey: text(),
	taxPercentage: doublePrecision().default(0).notNull(),
	currency: text().default('INR').notNull(),
	timezone: text().default('Asia/Kolkata').notNull(),
	createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp({ precision: 3, mode: 'string' }).notNull(),
	platformFeePercentage: doublePrecision().default(5).notNull(),
	logoUrl: text(),
	serviceLocation: text(),
	/**
	 * List of cities/areas the tenant serves.
	 * Example: ["Chennai", "Madurai", "Coimbatore"]
	 * Used to validate customer and technician registration locations.
	 */
	serviceAreas: jsonb().$type<string[]>(),
	maxDailyWorkMinutes: integer().default(480).notNull(),
	phone: text(),
	serviceEmail: text(),
	servicePhone: text(),
	serviceWhatsapp: text(),
	/**
	 * Per-tenant travel calculation configuration.
	 * Allows tuning for different city/region types without code deployments.
	 * Defaults applied in TravelAvailabilityEngine if this column is null.
	 * Example: { roadFactor: 1.4, averageSpeedKmh: 30, safetyFactor: 1.15, fallbackMinutes: 30, gpsFreshnessMinutes: 10 }
	 */
	travelConfig: jsonb(),
}, (table) => [
	index("Tenant_isActive_idx").using("btree", table.isActive.asc().nullsLast().op("bool_ops")),
	index("Tenant_slug_idx").using("btree", table.slug.asc().nullsLast().op("text_ops")),
	uniqueIndex("Tenant_slug_key").using("btree", table.slug.asc().nullsLast().op("text_ops")),
]);

export const customer = pgTable("Customer", {
	id: text().primaryKey().notNull(),
	firstName: text().notNull(),
	lastName: text(),
	phone: text().notNull(),
	whatsappNumber: text().notNull(),
	email: text(),
	address: text(),
	latitude: doublePrecision(),
	longitude: doublePrecision(),
	city: text(),
	state: text(),
	pincode: text(),
	createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp({ precision: 3, mode: 'string' }).notNull(),
	passwordHash: text(),
	cancellationPenalty: doublePrecision().default(0).notNull(),
	isBlocked: boolean().default(false).notNull(),
}, (table) => [
	uniqueIndex("Customer_phone_key").using("btree", table.phone.asc().nullsLast().op("text_ops")),
	index("Customer_whatsappNumber_idx").using("btree", table.whatsappNumber.asc().nullsLast().op("text_ops")),
]);

export const technician = pgTable("Technician", {
	id: text().primaryKey().notNull(),
	firstName: text().notNull(),
	lastName: text().notNull(),
	phone: text().notNull(),
	email: text(),
	whatsappNumber: text().notNull(),
	profilePhotoUrl: text(),
	idProofUrl: text(),
	addressProofUrl: text(),
	status: technicianStatus().default('PENDING').notNull(),
	isAvailable: boolean().default(true).notNull(),
	isVerified: boolean().default(false).notNull(),
	latitude: doublePrecision(),
	longitude: doublePrecision(),
	serviceRadius: doublePrecision().default(10).notNull(),
	bankAccountNumber: text(),
	bankIfscCode: text(),
	bankAccountName: text(),
	upiId: text(),
	averageRating: doublePrecision().default(0).notNull(),
	totalRatings: integer().default(0).notNull(),
	createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp({ precision: 3, mode: 'string' }).notNull(),
	experienceLevel: experienceLevel().default('INTERMEDIATE').notNull(),
	cancellationCount: integer().default(0).notNull(),
	lastCancellationAt: timestamp({ precision: 3, mode: 'string' }),
	reliabilityScore: doublePrecision().default(100).notNull(),
	// --- Geolocation Travel Tracking ---
	/** Most recent GPS latitude reported by the technician app. */
	lastLatitude: doublePrecision(),
	/** Most recent GPS longitude reported by the technician app. */
	lastLongitude: doublePrecision(),
	/** Timestamp when the GPS coordinates were last updated. Used for freshness validation. */
	lastLocationAt: timestamp({ precision: 3, mode: 'string' }),
	/** Maximum distance (km) this technician is willing to travel. Candidates exceeding this are rejected before scoring. Default 20 km. */
	maxTravelDistanceKm: doublePrecision().default(20).notNull(),
	/** Maximum travel time (minutes) this technician is willing to travel. Candidates exceeding this are rejected before scoring. Default 45 mins. */
	maxTravelMinutes: integer().default(45).notNull(),
}, (table) => [
	index("Technician_isAvailable_idx").using("btree", table.isAvailable.asc().nullsLast().op("bool_ops")),
	index("Technician_status_idx").using("btree", table.status.asc().nullsLast().op("enum_ops")),
	uniqueIndex("Technician_phone_key").using("btree", table.phone.asc().nullsLast().op("text_ops")),
	uniqueIndex("Technician_whatsappNumber_key").using("btree", table.whatsappNumber.asc().nullsLast().op("text_ops")),
]);

export const category = pgTable("Category", {
	id: text().primaryKey().notNull(),
	name: text().notNull(),
	slug: text().notNull(),
	description: text(),
	iconUrl: text(),
	displayOrder: integer().default(0).notNull(),
	isActive: boolean().default(true).notNull(),
	createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp({ precision: 3, mode: 'string' }).notNull(),
}, (table) => [
	index("Category_isActive_idx").using("btree", table.isActive.asc().nullsLast().op("bool_ops")),
	uniqueIndex("Category_slug_key").using("btree", table.slug.asc().nullsLast().op("text_ops")),
]);

export const service = pgTable("Service", {
	id: text().primaryKey().notNull(),
	categoryId: text().notNull(),
	name: text().notNull(),
	slug: text().notNull(),
	description: text(),
	imageUrl: text(),
	basePrice: doublePrecision().notNull(),
	baseDuration: integer().notNull(),
	hourlyRate: doublePrecision().default(0).notNull(),
	requiresDeposit: boolean().default(false).notNull(),
	depositAmount: doublePrecision().default(0).notNull(),
	displayOrder: integer().default(0).notNull(),
	isActive: boolean().default(true).notNull(),
	createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp({ precision: 3, mode: 'string' }).notNull(),
	bufferTime: integer().default(0).notNull(),
	travelBuffer: integer().default(30).notNull(),
}, (table) => [
	index("Service_categoryId_idx").using("btree", table.categoryId.asc().nullsLast().op("text_ops")),
	index("Service_isActive_idx").using("btree", table.isActive.asc().nullsLast().op("bool_ops")),
	uniqueIndex("Service_slug_key").using("btree", table.slug.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.categoryId],
			foreignColumns: [category.id],
			name: "Service_categoryId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
]);

export const addon = pgTable("Addon", {
	id: text().primaryKey().notNull(),
	serviceId: text().notNull(),
	name: text().notNull(),
	description: text(),
	price: doublePrecision().notNull(),
	isActive: boolean().default(true).notNull(),
	createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp({ precision: 3, mode: 'string' }).notNull(),
	duration: integer().default(0).notNull(),
}, (table) => [
	index("Addon_isActive_idx").using("btree", table.isActive.asc().nullsLast().op("bool_ops")),
	index("Addon_serviceId_idx").using("btree", table.serviceId.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.serviceId],
			foreignColumns: [service.id],
			name: "Addon_serviceId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
]);

export const booking = pgTable("Booking", {
	id: text().primaryKey().notNull(),
	customerId: text().notNull(),
	serviceId: text().notNull(),
	technicianId: text(),
	bookingNumber: text().notNull(),
	scheduledDate: timestamp({ precision: 3, mode: 'string' }).notNull(),
	scheduledTime: text().notNull(),
	serviceAddress: text().notNull(),
	serviceLatitude: doublePrecision(),
	serviceLongitude: doublePrecision(),
	landmark: text(),
	locationSource: text().default('MANUAL'),
	status: bookingStatus().default('PENDING').notNull(),
	technicianReachedAt: timestamp({ precision: 3, mode: 'string' }),
	startedAt: timestamp({ precision: 3, mode: 'string' }),
	completedAt: timestamp({ precision: 3, mode: 'string' }),
	cancelledAt: timestamp({ precision: 3, mode: 'string' }),
	basePrice: doublePrecision().notNull(),
	baseDuration: integer().notNull(),
	hourlyRate: doublePrecision().notNull(),
	actualDuration: integer(),
	addonsTotal: doublePrecision().default(0).notNull(),
	subtotal: doublePrecision().default(0).notNull(),
	taxAmount: doublePrecision().default(0).notNull(),
	totalAmount: doublePrecision().default(0).notNull(),
	depositAmount: doublePrecision().default(0).notNull(),
	depositPaid: boolean().default(false).notNull(),
	customerNotes: text(),
	technicianNotes: text(),
	cancellationReason: text(),
	otpVerified: boolean().default(false).notNull(),
	otpVerifiedAt: timestamp({ precision: 3, mode: 'string' }),
	createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp({ precision: 3, mode: 'string' }).notNull(),
	biddingEndsAt: timestamp({ precision: 3, mode: 'string' }),
	estimatedMinutesLeft: integer(),
	progressPercent: integer().default(0).notNull(),
	subStatus: text(),
	reservedUntil: timestamp({ precision: 3, mode: 'string' }),
	safetyBuffer: integer(),
	travelBuffer: integer(),
	cancelledByTechnicianId: text(),
	maxReassignmentAttempts: integer().default(3).notNull(),
	reassignmentAttempts: integer().default(0).notNull(),
	addonsDuration: integer().default(0).notNull(),
	totalDuration: integer().default(0).notNull(),
	// --- Geolocation Travel Audit (set at booking assignment time) ---
	/** Estimated travel time in minutes computed by TravelAvailabilityEngine at assignment. Enables reimbursement analytics. */
	assignedTravelMinutes: integer(),
	/** Estimated driving distance in km computed by TravelAvailabilityEngine at assignment. Enables territory and reimbursement features. */
	assignedDistanceKm: doublePrecision(),
}, (table) => [
	index("Booking_bookingNumber_idx").using("btree", table.bookingNumber.asc().nullsLast().op("text_ops")),
	uniqueIndex("Booking_bookingNumber_key").using("btree", table.bookingNumber.asc().nullsLast().op("text_ops")),
	index("Booking_customerId_idx").using("btree", table.customerId.asc().nullsLast().op("text_ops")),
	index("Booking_scheduledDate_idx").using("btree", table.scheduledDate.asc().nullsLast().op("timestamp_ops")),
	index("Booking_serviceId_idx").using("btree", table.serviceId.asc().nullsLast().op("text_ops")),
	index("Booking_status_idx").using("btree", table.status.asc().nullsLast().op("enum_ops")),
	index("Booking_technicianId_idx").using("btree", table.technicianId.asc().nullsLast().op("text_ops")),
	index("Booking_technicianId_reservedUntil_idx").using("btree", table.technicianId.asc().nullsLast().op("text_ops"), table.reservedUntil.asc().nullsLast().op("timestamp_ops")),
	index("Booking_technicianId_status_scheduledDate_idx").using("btree", table.technicianId.asc().nullsLast().op("text_ops"), table.status.asc().nullsLast().op("enum_ops"), table.scheduledDate.asc().nullsLast().op("timestamp_ops")),
	foreignKey({
			columns: [table.customerId],
			foreignColumns: [customer.id],
			name: "Booking_customerId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
			columns: [table.serviceId],
			foreignColumns: [service.id],
			name: "Booking_serviceId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
			columns: [table.technicianId],
			foreignColumns: [technician.id],
			name: "Booking_technicianId_fkey"
		}).onUpdate("cascade").onDelete("set null"),
]);

export const bookingBid = pgTable("BookingBid", {
	id: text().primaryKey().notNull(),
	bookingId: text().notNull(),
	technicianId: text().notNull(),
	amount: doublePrecision().notNull(),
	createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	index("BookingBid_bookingId_idx").using("btree", table.bookingId.asc().nullsLast().op("text_ops")),
	uniqueIndex("BookingBid_bookingId_technicianId_key").using("btree", table.bookingId.asc().nullsLast().op("text_ops"), table.technicianId.asc().nullsLast().op("text_ops")),
	index("BookingBid_technicianId_idx").using("btree", table.technicianId.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.bookingId],
			foreignColumns: [booking.id],
			name: "BookingBid_bookingId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
			columns: [table.technicianId],
			foreignColumns: [technician.id],
			name: "BookingBid_technicianId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
]);

export const scheduleConflict = pgTable("ScheduleConflict", {
	id: text().primaryKey().notNull(),
	technicianId: text().notNull(),
	bookingIdA: text().notNull(),
	bookingIdB: text().notNull(),
	conflictReason: text().notNull(),
	status: conflictStatus().default('OPEN').notNull(),
	createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	index("ScheduleConflict_status_idx").using("btree", table.status.asc().nullsLast().op("enum_ops")),
	index("ScheduleConflict_technicianId_idx").using("btree", table.technicianId.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.technicianId],
			foreignColumns: [technician.id],
			name: "ScheduleConflict_technicianId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
]);

export const technicianLeave = pgTable("TechnicianLeave", {
	id: text().primaryKey().notNull(),
	technicianId: text().notNull(),
	leaveDate: timestamp({ precision: 3, mode: 'string' }).notNull(),
	reason: text(),
	isFullDay: boolean().default(true).notNull(),
	startTime: text(),
	endTime: text(),
	createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp({ precision: 3, mode: 'string' }).notNull(),
}, (table) => [
	index("TechnicianLeave_technicianId_leaveDate_idx").using("btree", table.technicianId.asc().nullsLast().op("text_ops"), table.leaveDate.asc().nullsLast().op("timestamp_ops")),
	uniqueIndex("TechnicianLeave_technicianId_leaveDate_startTime_endTime_key").using("btree", table.technicianId.asc().nullsLast().op("text_ops"), table.leaveDate.asc().nullsLast().op("timestamp_ops"), table.startTime.asc().nullsLast().op("text_ops"), table.endTime.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.technicianId],
			foreignColumns: [technician.id],
			name: "TechnicianLeave_technicianId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
]);

export const technicianCancellation = pgTable("TechnicianCancellation", {
	id: text().primaryKey().notNull(),
	bookingId: text().notNull(),
	technicianId: text().notNull(),
	reasonType: technicianCancelReason().default('OTHER').notNull(),
	note: text(),
	reassignedTo: text(),
	wasReassigned: boolean().default(false).notNull(),
	attemptNumber: integer().default(1).notNull(),
	createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	index("TechnicianCancellation_bookingId_idx").using("btree", table.bookingId.asc().nullsLast().op("text_ops")),
	index("TechnicianCancellation_createdAt_idx").using("btree", table.createdAt.asc().nullsLast().op("timestamp_ops")),
	index("TechnicianCancellation_technicianId_idx").using("btree", table.technicianId.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.bookingId],
			foreignColumns: [booking.id],
			name: "TechnicianCancellation_bookingId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
			columns: [table.technicianId],
			foreignColumns: [technician.id],
			name: "TechnicianCancellation_technicianId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
]);

export const technicianService = pgTable("TechnicianService", {
	id: text().primaryKey().notNull(),
	technicianId: text().notNull(),
	serviceId: text().notNull(),
	isActive: boolean().default(true).notNull(),
	createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	index("TechnicianService_serviceId_idx").using("btree", table.serviceId.asc().nullsLast().op("text_ops")),
	index("TechnicianService_technicianId_idx").using("btree", table.technicianId.asc().nullsLast().op("text_ops")),
	uniqueIndex("TechnicianService_technicianId_serviceId_key").using("btree", table.technicianId.asc().nullsLast().op("text_ops"), table.serviceId.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.technicianId],
			foreignColumns: [technician.id],
			name: "TechnicianService_technicianId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
			columns: [table.serviceId],
			foreignColumns: [service.id],
			name: "TechnicianService_serviceId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
]);

export const bookingEvent = pgTable("BookingEvent", {
	id: text().primaryKey().notNull(),
	bookingId: text().notNull(),
	eventType: bookingEventType().notNull(),
	description: text(),
	metadata: jsonb(),
	createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	index("BookingEvent_bookingId_idx").using("btree", table.bookingId.asc().nullsLast().op("text_ops")),
	index("BookingEvent_createdAt_idx").using("btree", table.createdAt.asc().nullsLast().op("timestamp_ops")),
	index("BookingEvent_eventType_idx").using("btree", table.eventType.asc().nullsLast().op("enum_ops")),
	foreignKey({
			columns: [table.bookingId],
			foreignColumns: [booking.id],
			name: "BookingEvent_bookingId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
]);

export const bookingAddon = pgTable("BookingAddon", {
	id: text().primaryKey().notNull(),
	bookingId: text().notNull(),
	addonId: text().notNull(),
	quantity: integer().default(1).notNull(),
	price: doublePrecision().notNull(),
	status: addonStatus().default('PENDING').notNull(),
	requestedAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	respondedAt: timestamp({ precision: 3, mode: 'string' }),
}, (table) => [
	index("BookingAddon_addonId_idx").using("btree", table.addonId.asc().nullsLast().op("text_ops")),
	index("BookingAddon_bookingId_idx").using("btree", table.bookingId.asc().nullsLast().op("text_ops")),
	index("BookingAddon_status_idx").using("btree", table.status.asc().nullsLast().op("enum_ops")),
	foreignKey({
			columns: [table.bookingId],
			foreignColumns: [booking.id],
			name: "BookingAddon_bookingId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
			columns: [table.addonId],
			foreignColumns: [addon.id],
			name: "BookingAddon_addonId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
]);

export const otpVerification = pgTable("OtpVerification", {
	id: text().primaryKey().notNull(),
	bookingId: text().notNull(),
	otpHash: text().notNull(),
	expiresAt: timestamp({ precision: 3, mode: 'string' }).notNull(),
	attempts: integer().default(0).notNull(),
	verified: boolean().default(false).notNull(),
	verifiedAt: timestamp({ precision: 3, mode: 'string' }),
	createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	index("OtpVerification_bookingId_idx").using("btree", table.bookingId.asc().nullsLast().op("text_ops")),
	index("OtpVerification_expiresAt_idx").using("btree", table.expiresAt.asc().nullsLast().op("timestamp_ops")),
	foreignKey({
			columns: [table.bookingId],
			foreignColumns: [booking.id],
			name: "OtpVerification_bookingId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
]);

export const payment = pgTable("Payment", {
	id: text().primaryKey().notNull(),
	bookingId: text().notNull(),
	amount: doublePrecision().notNull(),
	currency: text().default('INR').notNull(),
	paymentMethod: paymentMethod().notNull(),
	paymentMode: paymentMode().default('ONLINE').notNull(),
	gatewayProvider: text(),
	gatewayPaymentId: text(),
	gatewayOrderId: text(),
	status: paymentStatus().default('PENDING').notNull(),
	metadata: jsonb(),
	failureReason: text(),
	paidAt: timestamp({ precision: 3, mode: 'string' }),
	createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp({ precision: 3, mode: 'string' }).notNull(),
}, (table) => [
	index("Payment_bookingId_idx").using("btree", table.bookingId.asc().nullsLast().op("text_ops")),
	index("Payment_gatewayPaymentId_idx").using("btree", table.gatewayPaymentId.asc().nullsLast().op("text_ops")),
	index("Payment_status_idx").using("btree", table.status.asc().nullsLast().op("enum_ops")),
	foreignKey({
			columns: [table.bookingId],
			foreignColumns: [booking.id],
			name: "Payment_bookingId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
]);

export const payout = pgTable("Payout", {
	id: text().primaryKey().notNull(),
	technicianId: text().notNull(),
	paymentId: text().notNull(),
	amount: doublePrecision().notNull(),
	platformFee: doublePrecision().default(0).notNull(),
	netAmount: doublePrecision().notNull(),
	status: payoutStatus().default('PENDING').notNull(),
	transferMethod: text(),
	transferId: text(),
	transferDate: timestamp({ precision: 3, mode: 'string' }),
	approvedBy: text(),
	approvedAt: timestamp({ precision: 3, mode: 'string' }),
	rejectedReason: text(),
	createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp({ precision: 3, mode: 'string' }).notNull(),
}, (table) => [
	uniqueIndex("Payout_paymentId_key").using("btree", table.paymentId.asc().nullsLast().op("text_ops")),
	index("Payout_status_idx").using("btree", table.status.asc().nullsLast().op("enum_ops")),
	index("Payout_technicianId_idx").using("btree", table.technicianId.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.technicianId],
			foreignColumns: [technician.id],
			name: "Payout_technicianId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
			columns: [table.paymentId],
			foreignColumns: [payment.id],
			name: "Payout_paymentId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
]);

export const webhookLog = pgTable("WebhookLog", {
	id: text().primaryKey().notNull(),
	url: text().notNull(),
	event: text().notNull(),
	payload: jsonb().notNull(),
	headers: jsonb(),
	status: webhookStatus().default('PENDING').notNull(),
	attempts: integer().default(0).notNull(),
	lastAttemptAt: timestamp({ precision: 3, mode: 'string' }),
	responseStatus: integer(),
	responseBody: text(),
	errorMessage: text(),
	createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp({ precision: 3, mode: 'string' }).notNull(),
}, (table) => [
	index("WebhookLog_createdAt_idx").using("btree", table.createdAt.asc().nullsLast().op("timestamp_ops")),
	index("WebhookLog_event_idx").using("btree", table.event.asc().nullsLast().op("text_ops")),
	index("WebhookLog_status_idx").using("btree", table.status.asc().nullsLast().op("enum_ops")),
]);

export const auditLog = pgTable("AuditLog", {
	id: text().primaryKey().notNull(),
	tenantId: text().notNull(), // Retained as requested for central log exports
	userId: text(),
	action: text().notNull(),
	entity: text().notNull(),
	entityId: text(),
	changes: jsonb(),
	ipAddress: text(),
	userAgent: text(),
	createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	index("AuditLog_createdAt_idx").using("btree", table.createdAt.asc().nullsLast().op("timestamp_ops")),
	index("AuditLog_entity_idx").using("btree", table.entity.asc().nullsLast().op("text_ops")),
	index("AuditLog_tenantId_idx").using("btree", table.tenantId.asc().nullsLast().op("text_ops")),
]);

export const technicianAvailability = pgTable("TechnicianAvailability", {
	id: text().primaryKey().notNull(),
	technicianId: text().notNull(),
	dayOfWeek: integer().notNull(),
	startTime: text().notNull(),
	endTime: text().notNull(),
	isActive: boolean().default(true).notNull(),
	createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
	updatedAt: timestamp({ precision: 3, mode: 'string' }).notNull(),
	weekStartDate: timestamp({ precision: 3, mode: 'string' }),
}, (table) => [
	index("TechnicianAvailability_dayOfWeek_idx").using("btree", table.dayOfWeek.asc().nullsLast().op("int4_ops")),
	index("TechnicianAvailability_technicianId_dayOfWeek_weekStartDate_idx").using("btree", table.technicianId.asc().nullsLast().op("text_ops"), table.dayOfWeek.asc().nullsLast().op("int4_ops"), table.weekStartDate.asc().nullsLast().op("timestamp_ops")),
	uniqueIndex("TechnicianAvailability_technicianId_dayOfWeek_weekStartDate_key").using("btree", table.technicianId.asc().nullsLast().op("text_ops"), table.dayOfWeek.asc().nullsLast().op("int4_ops"), table.weekStartDate.asc().nullsLast().op("timestamp_ops")),
	index("TechnicianAvailability_technicianId_idx").using("btree", table.technicianId.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.technicianId],
			foreignColumns: [technician.id],
			name: "TechnicianAvailability_technicianId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
]);

export const document = pgTable("Document", {
	id: text().primaryKey().notNull(),
	entityType: text().notNull(), // 'booking', 'technician', etc.
	entityId: text().notNull(),
	fileName: text().notNull(),
	contentType: text().notNull(),
	size: integer().notNull(),
	storageKey: text().notNull(), // 'tenant_uuid/bookings/123/invoice.pdf'
	uploadedBy: text(),
	uploadedAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	index("Document_entity_idx").using("btree", table.entityType.asc().nullsLast().op("text_ops"), table.entityId.asc().nullsLast().op("text_ops")),
]);

export const bookingOffer = pgTable("BookingOffer", {
	id: text().primaryKey().notNull(),
	bookingId: text().notNull(),
	technicianId: text().notNull(),
	status: bookingOfferStatus().default('PENDING').notNull(),
	expiresAt: timestamp({ precision: 3, mode: 'string' }).notNull(),
	createdAt: timestamp({ precision: 3, mode: 'string' }).default(sql`CURRENT_TIMESTAMP`).notNull(),
}, (table) => [
	uniqueIndex("BookingOffer_bookingId_technicianId_key").using("btree", table.bookingId.asc().nullsLast().op("text_ops"), table.technicianId.asc().nullsLast().op("text_ops")),
	index("BookingOffer_technicianId_idx").using("btree", table.technicianId.asc().nullsLast().op("text_ops")),
	foreignKey({
			columns: [table.bookingId],
			foreignColumns: [booking.id],
			name: "BookingOffer_bookingId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
	foreignKey({
			columns: [table.technicianId],
			foreignColumns: [technician.id],
			name: "BookingOffer_technicianId_fkey"
		}).onUpdate("cascade").onDelete("cascade"),
]);

// Enum type exports for consumer code
export type AddonStatus = typeof addonStatus.enumValues[number];
export type BookingEventType = typeof bookingEventType.enumValues[number];
export type BookingStatus = typeof bookingStatus.enumValues[number];
export type ConflictStatus = typeof conflictStatus.enumValues[number];
export type ExperienceLevel = typeof experienceLevel.enumValues[number];
export type PaymentMethod = typeof paymentMethod.enumValues[number];
export type PaymentMode = typeof paymentMode.enumValues[number];
export type PaymentStatus = typeof paymentStatus.enumValues[number];
export type PayoutStatus = typeof payoutStatus.enumValues[number];
export type TechnicianCancelReason = typeof technicianCancelReason.enumValues[number];
export type TechnicianStatus = typeof technicianStatus.enumValues[number];
export type WebhookStatus = typeof webhookStatus.enumValues[number];
export type BookingOfferStatus = typeof bookingOfferStatus.enumValues[number];

