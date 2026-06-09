import { db, DrizzleClient } from '../db';
import { technician, BookingStatus } from '../db/schema';
import { eq } from 'drizzle-orm';

export class TechnicianAvailabilityService {
  /**
   * Syncs technician availability based on booking status.
   * If a booking is in a busy status, the technician is marked as unavailable.
   * If the booking is completed or cancelled, the technician is marked as available.
   */
  async syncFromBookingStatus(technicianId: string, status: BookingStatus, client: DrizzleClient = db): Promise<void> {
    if (!technicianId) return;

    const busyStatuses: BookingStatus[] = ['ASSIGNED', 'CONFIRMED', 'TECHNICIAN_REACHED', 'IN_PROGRESS'];
    const freeStatuses: BookingStatus[] = ['COMPLETED', 'CANCELLED'];

    if (busyStatuses.includes(status)) {
      await client.update(technician)
        .set({ isAvailable: false })
        .where(eq(technician.id, technicianId));
    } else if (freeStatuses.includes(status)) {
      await client.update(technician)
        .set({ isAvailable: true })
        .where(eq(technician.id, technicianId));
    }
  }
}

export default new TechnicianAvailabilityService();
