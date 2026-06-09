import { db } from '../index';
import { eq } from 'drizzle-orm';
import { payment } from '../schema';

export const PaymentRepository = {
  /**
   * Fetch a payment by ID with its related booking and tenant details.
   */
  async getWithBooking(id: string) {
    const data = await db.query.payment.findFirst({
      where: eq(payment.id, id),
      with: {
        booking: {
          with: {
            customer: true,
            technician: true,
          },
        },
      },
    });
    if (!data) return null;
    const tenantData = await db.query.tenant.findFirst();
    return { ...data, tenant: tenantData };
  },

  /**
   * Fetch a payment by gatewayOrderId (e.g. Razorpay payment link ID).
   */
  async getByGatewayOrderId(gatewayOrderId: string) {
    const data = await db.query.payment.findFirst({
      where: eq(payment.gatewayOrderId, gatewayOrderId),
      with: {
        booking: true,
      },
    });
    if (!data) return null;
    const tenantData = await db.query.tenant.findFirst();
    return { ...data, tenant: tenantData };
  },
};

export default PaymentRepository;
