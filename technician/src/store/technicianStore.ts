import { create } from 'zustand';
import apiClient from '../api/client';

export type NotificationType = "NEW_JOB" | "STATUS_CHANGED" | "RESCHEDULED" | "CANCELLED";

export interface TechnicianNotification {
    id: string;
    type: NotificationType;
    bookingId?: string;
    title: string;
    message: string;
    timestamp: string; // ISO string format
    read: boolean;
    eventKey: string;
}

interface Technician {
    id: string;
    firstName: string;
    lastName: string;
    phone: string;
    email: string;
    whatsappNumber: string;
    profilePhotoUrl?: string;
    idProofUrl?: string;
    addressProofUrl?: string;
    status: string;
    isAvailable: boolean;
    isVerified: boolean;
    bankAccountNumber?: string;
    bankIfscCode?: string;
    bankAccountName?: string;
    upiId?: string;
    token?: string;
    tenant?: {
        id: string;
        name: string;
        slug: string;
    };
    tenantId: string;
}

interface TechnicianStore {
    technician: Technician | null;
    isAuthenticated: boolean;
    isInitialized: boolean;
    notifications: TechnicianNotification[];
    login: (phone: string, email: string, tenantSlug?: string) => Promise<void>;
    register: (tenantSlug: string, firstName: string, lastName: string, phone: string, email: string, location: string) => Promise<void>;
    logout: () => Promise<void>;
    addNotification: (type: NotificationType, bookingId: string | undefined, title: string, message: string, eventKey: string) => void;
    markAllAsRead: () => void;
    clearNotifications: () => void;
    loadNotifications: () => void;
    initializeAuth: () => Promise<void>;
}

export const useTechnicianStore = create<TechnicianStore>((set, get) => ({
    technician: null,
    isAuthenticated: false,
    isInitialized: false,
    notifications: [],

    login: async (phone: string, email: string, tenantSlug?: string) => {
        try {
            const response = await apiClient.post('/auth/technician/login-simple', { phone, email, tenantSlug });
            
            if (response.data.success) {
                const { technician, accessToken } = response.data.data;
                set({ technician: { ...technician, token: accessToken }, isAuthenticated: true });
                
                const resolvedSlug = technician.tenant?.slug || tenantSlug || '';
                if (resolvedSlug) {
                    localStorage.setItem('lastTenantSlug', resolvedSlug);
                }

                // Load isolated notifications for the logged in technician
                get().loadNotifications();
            } else {
                throw new Error(response.data.error || 'Login failed');
            }
        } catch (error: any) {
            console.error('Login error:', error);
            throw new Error(error.response?.data?.error || 'Login failed. Please check your phone number.');
        }
    },

    register: async (tenantSlug: string, firstName: string, lastName: string, phone: string, email: string, location: string) => {
        try {
            const response = await apiClient.post('/auth/technician/register', {
                tenantSlug,
                firstName,
                lastName,
                phone,
                email,
                location
            });
            
            if (response.data.success) {
                const { technician, accessToken } = response.data.data;
                set({ technician: { ...technician, token: accessToken }, isAuthenticated: true, notifications: [] });
                
                const resolvedSlug = technician.tenant?.slug || tenantSlug || '';
                if (resolvedSlug) {
                    localStorage.setItem('lastTenantSlug', resolvedSlug);
                }
            } else {
                throw new Error(response.data.error || 'Registration failed');
            }
        } catch (error: any) {
            console.error('Registration error:', error);
            throw new Error(error.response?.data?.error || 'Registration failed. Please check your inputs.');
        }
    },

    logout: async () => {
        try {
            await apiClient.post('/auth/logout');
        } catch (e) {
            // Ignore logout failure
        }
        const { setCsrfToken } = await import('../api/client');
        setCsrfToken(null);
        set({ technician: null, isAuthenticated: false, notifications: [] });
    },

    initializeAuth: async () => {
        try {
            const response = await apiClient.get('/auth/me');
            if (response.data.success && response.data.data.user) {
                const technician = response.data.data.user;
                if (technician.role !== 'TECHNICIAN') {
                    set({ technician: null, isAuthenticated: false, isInitialized: true });
                    return;
                }
                const token = response.data.data.accessToken;
                set({ technician: { ...technician, token }, isAuthenticated: true, isInitialized: true });
                
                try {
                    const csrfRes = await apiClient.get('/auth/csrf-token');
                    if (csrfRes.data?.success && csrfRes.data?.csrfToken) {
                        const { setCsrfToken } = await import('../api/client');
                        setCsrfToken(csrfRes.data.csrfToken);
                    }
                } catch (csrfErr) {
                    // Ignore CSRF fetch error
                }
                
                const resolvedSlug = technician.tenant?.slug || 'demo';
                localStorage.setItem('lastTenantSlug', resolvedSlug);

                get().loadNotifications();
            } else {
                set({ technician: null, isAuthenticated: false, isInitialized: true });
            }
        } catch (error) {
            set({ technician: null, isAuthenticated: false, isInitialized: true });
        }
    },

    addNotification: (type: NotificationType, bookingId: string | undefined, title: string, message: string, eventKey: string) => {
        const currentTech = get().technician;
        if (!currentTech) return;

        set((state) => {
            // Duplicate prevention by eventKey check
            const duplicate = state.notifications.some(n => n.eventKey === eventKey);
            if (duplicate) return {};

            const newNotification: TechnicianNotification = {
                id: Math.random().toString(36).substring(2, 11),
                type,
                bookingId,
                title,
                message,
                timestamp: new Date().toISOString(),
                read: false,
                eventKey
            };

            const updated = [newNotification, ...state.notifications].slice(0, 50);
            localStorage.setItem(`notifications_${currentTech.id}`, JSON.stringify(updated));

            return { notifications: updated };
        });
    },

    markAllAsRead: () => {
        const currentTech = get().technician;
        if (!currentTech) return;

        set((state) => {
            const updated = state.notifications.map(n => ({ ...n, read: true }));
            localStorage.setItem(`notifications_${currentTech.id}`, JSON.stringify(updated));
            return { notifications: updated };
        });
    },

    clearNotifications: () => {
        const currentTech = get().technician;
        if (!currentTech) return;

        localStorage.removeItem(`notifications_${currentTech.id}`);
        set({ notifications: [] });
    },

    loadNotifications: () => {
        const currentTech = get().technician;
        if (!currentTech) return;

        const storedNotifs = localStorage.getItem(`notifications_${currentTech.id}`);
        if (storedNotifs) {
            try {
                set({ notifications: JSON.parse(storedNotifs) });
            } catch (e) {
                console.error('Failed to parse stored notifications', e);
            }
        } else {
            set({ notifications: [] });
        }
    }
}));

