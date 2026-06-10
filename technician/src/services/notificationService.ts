import { useTechnicianStore } from '../store/technicianStore';
import type { NotificationType } from '../store/technicianStore';

// Central configuration for messaging services (optional integrations)
export const ENABLE_WHATSAPP_NOTIFICATIONS = false;
export const ENABLE_PUSH_NOTIFICATIONS = false;
export const ENABLE_EMAIL_NOTIFICATIONS = false;

// Reusable notification service class/methods
export const notificationService = {
    /**
     * Centralized trigger to send a notification to a technician
     */
    async notify({
        type,
        bookingId,
        title,
        message,
        eventKey
    }: {
        type: NotificationType;
        bookingId?: string;
        title: string;
        message: string;
        eventKey: string;
    }) {
        try {
            // 1. Always execute in-app notification logic
            this.addInAppNotification(type, bookingId, title, message, eventKey);

            // 2. Optionally trigger future integrations if credentials and toggles are active
            const promises: Promise<any>[] = [];

            if (ENABLE_WHATSAPP_NOTIFICATIONS) {
                promises.push(this.sendWhatsAppNotification(title, message));
            }
            if (ENABLE_PUSH_NOTIFICATIONS) {
                promises.push(this.sendPushNotification(title, message));
            }
            if (ENABLE_EMAIL_NOTIFICATIONS) {
                promises.push(this.sendEmailNotification(title, message));
            }

            if (promises.length > 0) {
                await Promise.all(promises);
            }
        } catch (error) {
            console.error('Error dispatching notifications:', error);
        }
    },

    /**
     * Dispatch an in-app notification directly into the Zustand store
     */
    addInAppNotification(
        type: NotificationType,
        bookingId: string | undefined,
        title: string,
        message: string,
        eventKey: string
    ) {
        useTechnicianStore.getState().addNotification(type, bookingId, title, message, eventKey);
    },

    /**
     * Placeholder: WhatsApp integrations (Twilio / Meta API)
     */
    async sendWhatsAppNotification(title: string, message: string) {
        console.log(`[WHATSAPP NOTIFICATION MOCK]: ${title} - ${message}`);
        // Future WhatsApp sending logic can be added here
        return Promise.resolve({ success: true, provider: 'MockWhatsApp' });
    },

    /**
     * Placeholder: Web Push notification integrations (firebase-admin / web-push)
     */
    async sendPushNotification(title: string, message: string) {
        console.log(`[PUSH NOTIFICATION MOCK]: ${title} - ${message}`);
        return Promise.resolve({ success: true, provider: 'MockPush' });
    },

    /**
     * Placeholder: Email messaging integrations (Nodemailer / SendGrid)
     */
    async sendEmailNotification(title: string, message: string) {
        console.log(`[EMAIL NOTIFICATION MOCK]: ${title} - ${message}`);
        return Promise.resolve({ success: true, provider: 'MockEmail' });
    }
};
