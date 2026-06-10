import { db } from '../index';
import { eq } from 'drizzle-orm';
import { technician } from '../schema';

export const TechnicianRepository = {
  /**
   * Fetch a technician by ID with their basic relations.
   */
  async getWithDetails(id: string) {
    const data = await db.query.technician.findFirst({
      where: eq(technician.id, id),
      with: {
        technicianServices: {
          with: {
            service: true,
          },
        },
      },
    });
    if (!data) return null;
    const tenantData = await db.query.tenant.findFirst();
    return { ...data, tenant: tenantData };
  },

  /**
   * Fetch a technician by ID.
   */
  async getById(id: string) {
    return db.query.technician.findFirst({
      where: eq(technician.id, id),
    });
  },
};

export default TechnicianRepository;
