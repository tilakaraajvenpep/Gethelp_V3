import { db } from '../index';
import { eq, desc } from 'drizzle-orm';
import { booking, bookingEvent } from '../schema';

export const BookingRepository = {
  /**
   * Fetch a booking with all its related entities (customer, service, technician, addons, events, payments, tenant).
   */
  async getWithDetails(id: string) {
    const data = await db.query.booking.findFirst({
      where: eq(booking.id, id),
      with: {
        customer: true,
        service: true,
        technician: true,
        bookingAddons: {
          with: {
            addon: true,
          },
        },
        bookingEvents: {
          orderBy: [desc(bookingEvent.createdAt)],
        },
        payments: true,
      },
    });
    if (!data) return null;
    const tenantData = await db.query.tenant.findFirst();
    return { ...data, tenant: tenantData };
  },

  /**
   * Fetch a booking with its tenant and other basic relations.
   */
  async getWithTenant(id: string) {
    const data = await db.query.booking.findFirst({
      where: eq(booking.id, id),
      with: {
        customer: true,
        service: true,
        technician: true,
      },
    });
    if (!data) return null;
    const tenantData = await db.query.tenant.findFirst();
    return { ...data, tenant: tenantData };
  },
};

export default BookingRepository;
