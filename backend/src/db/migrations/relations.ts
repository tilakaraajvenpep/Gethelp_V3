import { relations } from "drizzle-orm/relations";
import { booking, bookingBid, technician, scheduleConflict, technicianLeave, technicianCancellation, tenant, user, technicianService, service, category, bookingEvent, bookingAddon, addon, otpVerification, payment, payout, webhookLog, auditLog, technicianAvailability, customer } from "./schema";

export const bookingBidRelations = relations(bookingBid, ({one}) => ({
	booking: one(booking, {
		fields: [bookingBid.bookingId],
		references: [booking.id]
	}),
	technician: one(technician, {
		fields: [bookingBid.technicianId],
		references: [technician.id]
	}),
}));

export const bookingRelations = relations(booking, ({one, many}) => ({
	bookingBids: many(bookingBid),
	technicianCancellations: many(technicianCancellation),
	bookingEvents: many(bookingEvent),
	bookingAddons: many(bookingAddon),
	otpVerifications: many(otpVerification),
	payments: many(payment),
	tenant: one(tenant, {
		fields: [booking.tenantId],
		references: [tenant.id]
	}),
	customer: one(customer, {
		fields: [booking.customerId],
		references: [customer.id]
	}),
	service: one(service, {
		fields: [booking.serviceId],
		references: [service.id]
	}),
	technician: one(technician, {
		fields: [booking.technicianId],
		references: [technician.id]
	}),
}));

export const technicianRelations = relations(technician, ({one, many}) => ({
	bookingBids: many(bookingBid),
	scheduleConflicts: many(scheduleConflict),
	technicianLeaves: many(technicianLeave),
	technicianCancellations: many(technicianCancellation),
	technicianServices: many(technicianService),
	payouts: many(payout),
	technicianAvailabilities: many(technicianAvailability),
	tenant: one(tenant, {
		fields: [technician.tenantId],
		references: [tenant.id]
	}),
	bookings: many(booking),
}));

export const scheduleConflictRelations = relations(scheduleConflict, ({one}) => ({
	technician: one(technician, {
		fields: [scheduleConflict.technicianId],
		references: [technician.id]
	}),
}));

export const technicianLeaveRelations = relations(technicianLeave, ({one}) => ({
	technician: one(technician, {
		fields: [technicianLeave.technicianId],
		references: [technician.id]
	}),
}));

export const technicianCancellationRelations = relations(technicianCancellation, ({one}) => ({
	booking: one(booking, {
		fields: [technicianCancellation.bookingId],
		references: [booking.id]
	}),
	technician: one(technician, {
		fields: [technicianCancellation.technicianId],
		references: [technician.id]
	}),
}));

export const userRelations = relations(user, ({one, many}) => ({
	tenant: one(tenant, {
		fields: [user.tenantId],
		references: [tenant.id]
	}),
	auditLogs: many(auditLog),
}));

export const tenantRelations = relations(tenant, ({many}) => ({
	users: many(user),
	categories: many(category),
	payments: many(payment),
	payouts: many(payout),
	webhookLogs: many(webhookLog),
	auditLogs: many(auditLog),
	technicians: many(technician),
	services: many(service),
	customers: many(customer),
	bookings: many(booking),
}));

export const technicianServiceRelations = relations(technicianService, ({one}) => ({
	technician: one(technician, {
		fields: [technicianService.technicianId],
		references: [technician.id]
	}),
	service: one(service, {
		fields: [technicianService.serviceId],
		references: [service.id]
	}),
}));

export const serviceRelations = relations(service, ({one, many}) => ({
	technicianServices: many(technicianService),
	tenant: one(tenant, {
		fields: [service.tenantId],
		references: [tenant.id]
	}),
	category: one(category, {
		fields: [service.categoryId],
		references: [category.id]
	}),
	addons: many(addon),
	bookings: many(booking),
}));

export const categoryRelations = relations(category, ({one, many}) => ({
	tenant: one(tenant, {
		fields: [category.tenantId],
		references: [tenant.id]
	}),
	services: many(service),
}));

export const bookingEventRelations = relations(bookingEvent, ({one}) => ({
	booking: one(booking, {
		fields: [bookingEvent.bookingId],
		references: [booking.id]
	}),
}));

export const bookingAddonRelations = relations(bookingAddon, ({one}) => ({
	booking: one(booking, {
		fields: [bookingAddon.bookingId],
		references: [booking.id]
	}),
	addon: one(addon, {
		fields: [bookingAddon.addonId],
		references: [addon.id]
	}),
}));

export const addonRelations = relations(addon, ({one, many}) => ({
	bookingAddons: many(bookingAddon),
	service: one(service, {
		fields: [addon.serviceId],
		references: [service.id]
	}),
}));

export const otpVerificationRelations = relations(otpVerification, ({one}) => ({
	booking: one(booking, {
		fields: [otpVerification.bookingId],
		references: [booking.id]
	}),
}));

export const paymentRelations = relations(payment, ({one, many}) => ({
	tenant: one(tenant, {
		fields: [payment.tenantId],
		references: [tenant.id]
	}),
	booking: one(booking, {
		fields: [payment.bookingId],
		references: [booking.id]
	}),
	payouts: many(payout),
}));

export const payoutRelations = relations(payout, ({one}) => ({
	tenant: one(tenant, {
		fields: [payout.tenantId],
		references: [tenant.id]
	}),
	technician: one(technician, {
		fields: [payout.technicianId],
		references: [technician.id]
	}),
	payment: one(payment, {
		fields: [payout.paymentId],
		references: [payment.id]
	}),
}));

export const webhookLogRelations = relations(webhookLog, ({one}) => ({
	tenant: one(tenant, {
		fields: [webhookLog.tenantId],
		references: [tenant.id]
	}),
}));

export const auditLogRelations = relations(auditLog, ({one}) => ({
	tenant: one(tenant, {
		fields: [auditLog.tenantId],
		references: [tenant.id]
	}),
	user: one(user, {
		fields: [auditLog.userId],
		references: [user.id]
	}),
}));

export const technicianAvailabilityRelations = relations(technicianAvailability, ({one}) => ({
	technician: one(technician, {
		fields: [technicianAvailability.technicianId],
		references: [technician.id]
	}),
}));

export const customerRelations = relations(customer, ({one, many}) => ({
	tenant: one(tenant, {
		fields: [customer.tenantId],
		references: [tenant.id]
	}),
	bookings: many(booking),
}));