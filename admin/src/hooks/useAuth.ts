import { create } from 'zustand'

let initializeRequestId = 0

interface AuthState {
    user: any | null
    isAuthenticated: boolean
    isInitialized: boolean
    login: (user: any) => void
    logout: () => Promise<void>
    initializeAuth: () => Promise<void>
}

export const useAuthStore = create<AuthState>()((set) => ({
    user: null,
    isAuthenticated: false,
    isInitialized: false,
    login: (user) => {
        const ALLOWED_ROLES = ['ADMIN', 'SUPER_ADMIN', 'MANAGER'];
        if (ALLOWED_ROLES.includes(user.role)) {
            set({ user, isAuthenticated: true });
        }
    },
    logout: async () => {
        try {
            const api = (await import('../api/client')).default
            await api.post('/auth/logout')
        } catch (e) {
            // Ignore logout failure
        }
        const { setCsrfToken, clearTokens } = await import('../api/client')
        clearTokens()
        setCsrfToken(null)
        set({ user: null, isAuthenticated: false })
    },
    initializeAuth: async () => {
        const currentRequestId = ++initializeRequestId
        try {
            const api = (await import('../api/client')).default
            const res = await api.get('/auth/me')
            
            if (currentRequestId !== initializeRequestId) return

            if (res.data?.success && res.data?.data?.user) {
                const user = res.data.data.user;
                const ALLOWED_ROLES = ['ADMIN', 'SUPER_ADMIN', 'MANAGER'];
                if (!ALLOWED_ROLES.includes(user.role)) {
                    const { clearTokens } = await import('../api/client');
                    clearTokens();
                    set({ user: null, isAuthenticated: false, isInitialized: true });
                    return;
                }
                try {
                    const csrfRes = await api.get('/auth/csrf-token')
                    if (csrfRes.data?.success && csrfRes.data?.csrfToken) {
                        const { setCsrfToken } = await import('../api/client')
                        setCsrfToken(csrfRes.data.csrfToken)
                    }
                } catch (csrfErr) {
                    // Ignore CSRF fetch error if it fails
                }
                set({ user, isAuthenticated: true, isInitialized: true })
            } else {
                const state = useAuthStore.getState()
                if (state.isAuthenticated) {
                    set({ isInitialized: true })
                } else {
                    set({ user: null, isAuthenticated: false, isInitialized: true })
                }
            }
        } catch (error) {
            if (currentRequestId !== initializeRequestId) return
            
            const state = useAuthStore.getState()
            if (state.isAuthenticated) {
                set({ isInitialized: true })
            } else {
                set({ user: null, isAuthenticated: false, isInitialized: true })
            }
        }
    }
}))

export const useAuth = () => {
    const { isAuthenticated, user, isInitialized, login, logout, initializeAuth } = useAuthStore()
    return { isAuthenticated, user, isInitialized, login, logout, initializeAuth }
}

