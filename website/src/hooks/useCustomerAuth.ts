'use client'

import { create } from 'zustand'

interface Customer {
    id: string
    firstName: string | null
    lastName: string | null
    phone: string
    email: string | null
}

interface CustomerAuthState {
    customer: Customer | null
    isAuthenticated: boolean
    isInitialized: boolean
    login: (customer: Customer) => void
    logout: () => Promise<void>
    updateCustomer: (customer: Customer) => void
    initializeAuth: () => Promise<void>
}

export const useCustomerAuthStore = create<CustomerAuthState>()((set) => ({
    customer: null,
    isAuthenticated: false,
    isInitialized: false,
    login: (customer) => set({ customer, isAuthenticated: true }),
    logout: async () => {
        try {
            const api = (await import('../api/client')).default
            await api.post('/auth/logout')
        } catch (e) {
            // Ignore logout error
        }
        const { setCsrfToken } = await import('../api/client')
        setCsrfToken(null)
        set({ customer: null, isAuthenticated: false })
    },
    updateCustomer: (customer) => set({ customer }),
    initializeAuth: async () => {
        try {
            const api = (await import('../api/client')).default
            const res = await api.get('/auth/me')
            if (res.data?.success && res.data?.data?.user) {
                const user = res.data.data.user;
                if (user.role !== 'CUSTOMER') {
                    set({ customer: null, isAuthenticated: false, isInitialized: true });
                    return;
                }
                try {
                    const csrfRes = await api.get('/auth/csrf-token')
                    if (csrfRes.data?.success && csrfRes.data?.csrfToken) {
                        const { setCsrfToken } = await import('../api/client')
                        setCsrfToken(csrfRes.data.csrfToken)
                    }
                } catch (csrfErr) {
                    // Ignore CSRF fetch error
                }
                set({ customer: user, isAuthenticated: true, isInitialized: true })
            } else {
                set({ customer: null, isAuthenticated: false, isInitialized: true })
            }
        } catch (error) {
            set({ customer: null, isAuthenticated: false, isInitialized: true })
        }
    }
}))

export const useCustomerAuth = () => {
    const { isAuthenticated, customer, isInitialized, login, logout, updateCustomer, initializeAuth } = useCustomerAuthStore()
    return { isAuthenticated, customer, isInitialized, login, logout, updateCustomer, initializeAuth }
}

