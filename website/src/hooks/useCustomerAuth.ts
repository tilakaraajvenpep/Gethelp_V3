'use client'

import { create } from 'zustand'
import api, { setCsrfToken, setOnUnauthorized } from '../api/client'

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

// Module-level guard: ensures initializeAuth runs only once per app lifecycle
let _authInitStarted = false;

export const useCustomerAuthStore = create<CustomerAuthState>()((set) => ({
    customer: null,
    isAuthenticated: false,
    isInitialized: false,
    login: (customer) => set({ customer, isAuthenticated: true }),
    logout: async () => {
        try {
            await api.post('/auth/logout')
        } catch (e) {
            // Ignore logout error
        }
        setCsrfToken(null)
        // Reset guard so user can re-authenticate after logout
        _authInitStarted = false;
        set({ customer: null, isAuthenticated: false, isInitialized: false })
    },
    updateCustomer: (customer) => set({ customer }),
    initializeAuth: async () => {
        // Guard: skip if already initialized or initialization is in progress
        const { isInitialized } = useCustomerAuthStore.getState();
        if (_authInitStarted || isInitialized) return;
        _authInitStarted = true;

        try {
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

// Register callback to clear auth state and mark initialized when API calls return 401
setOnUnauthorized(() => {
    useCustomerAuthStore.setState({ customer: null, isAuthenticated: false, isInitialized: true })
})

export const useCustomerAuth = () => {
    const { isAuthenticated, customer, isInitialized, login, logout, updateCustomer, initializeAuth } = useCustomerAuthStore()
    return { isAuthenticated, customer, isInitialized, login, logout, updateCustomer, initializeAuth }
}

