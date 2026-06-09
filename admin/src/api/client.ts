import axios from 'axios'
import { useAuthStore } from '../hooks/useAuth'
import { getTenantFromHost } from '../utils/tenantResolver'

let csrfToken: string | null = null

export const setCsrfToken = (token: string | null) => {
    csrfToken = token
}

export const getCsrfToken = () => csrfToken

// Token storage - use memory + sessionStorage for cross-subdomain dev scenarios
// where cookies are blocked by Chrome on localhost subdomains
let _accessToken: string | null = null
let _refreshToken: string | null = null

export const setTokens = (accessToken: string | null, refreshToken: string | null) => {
    _accessToken = accessToken
    _refreshToken = refreshToken
    if (accessToken) {
        sessionStorage.setItem('gh_admin_access_token', accessToken)
    } else {
        sessionStorage.removeItem('gh_admin_access_token')
    }
    if (refreshToken) {
        sessionStorage.setItem('gh_admin_refresh_token', refreshToken)
    } else {
        sessionStorage.removeItem('gh_admin_refresh_token')
    }
}

export const getAccessToken = (): string | null => {
    return _accessToken || sessionStorage.getItem('gh_admin_access_token')
}

export const getRefreshToken = (): string | null => {
    return _refreshToken || sessionStorage.getItem('gh_admin_refresh_token')
}

export const clearTokens = () => {
    _accessToken = null
    _refreshToken = null
    sessionStorage.removeItem('gh_admin_access_token')
    sessionStorage.removeItem('gh_admin_refresh_token')
}

const api = axios.create({
    baseURL: '/api/v1',
    withCredentials: true,
    headers: {
        'Content-Type': 'application/json',
    },
})

let sessionCounter = 0

// Add CSRF token, auth token, and tenant ID to requests
api.interceptors.request.use((config) => {
    const state = useAuthStore.getState()
    const customConfig = config as any

    // Increment sessionCounter for login requests
    if (
        config.url?.includes('/auth/login') ||
        config.url?.includes('/auth/superadmin/login')
    ) {
        sessionCounter++
    }

    // Attach request-scoped sessionCounter
    if (customConfig._sessionCounter === undefined) {
        customConfig._sessionCounter = sessionCounter
    }

    // Attach CSRF token if present
    if (csrfToken && !['GET', 'HEAD', 'OPTIONS'].includes(config.method?.toUpperCase() || '')) {
        config.headers['X-CSRF-Token'] = csrfToken
    }

    // Attach access token as Authorization Bearer header (works across subdomains where cookies fail)
    const accessToken = getAccessToken()
    if (accessToken) {
        config.headers['Authorization'] = `Bearer ${accessToken}`
    }

    // Attach refresh token header for the refresh endpoint
    if (config.url?.includes('/auth/refresh')) {
        const refreshToken = getRefreshToken()
        if (refreshToken) {
            config.headers['X-Refresh-Token'] = refreshToken
        }
    }

    const tenantSlug = getTenantFromHost() || state.user?.tenantSlug
    const tenantId = state.user?.tenantId

    if (tenantId) {
        config.headers['X-Tenant-ID'] = tenantId
    } else if (tenantSlug) {
        config.headers['X-Tenant-ID'] = tenantSlug
    }

    if (tenantSlug) {
        config.headers['X-Tenant-Slug'] = tenantSlug
    }

    return config
})

let isRefreshing = false
let failedQueue: any[] = []

const processQueue = (error: any) => {
    failedQueue.forEach((prom) => {
        if (error) {
            prom.reject(error)
        } else {
            prom.resolve()
        }
    })
    failedQueue = []
}

// Handle auth errors, update CSRF tokens, and perform refresh rotation
api.interceptors.response.use(
    (response) => {
        // If response has csrfToken, update it!
        const token = response.data?.csrfToken || response.data?.data?.csrfToken
        if (token) {
            setCsrfToken(token)
        }
        // If response has tokens (from login/refresh), store them
        const data = response.data?.data || response.data
        if (data?.accessToken) {
            setTokens(data.accessToken, data.refreshToken || getRefreshToken())
        }
        return response
    },
    async (error) => {
        const originalRequest = error.config as any
        const requestSession = originalRequest?._sessionCounter

        if (error.response?.status === 401 && !originalRequest?._retry) {
            // Avoid infinite loops if refresh/logout/login request itself fails
            if (
                originalRequest.url?.includes('/auth/refresh') ||
                originalRequest.url?.includes('/auth/login') ||
                originalRequest.url?.includes('/auth/superadmin/login') ||
                originalRequest.url?.includes('/auth/logout')
            ) {
                if (requestSession === undefined || requestSession === sessionCounter) {
                    setCsrfToken(null)
                    clearTokens()
                    // Clear local state only — don't call logout() which would re-trigger /auth/logout
                    useAuthStore.setState({ user: null, isAuthenticated: false })
                }
                return Promise.reject(error)
            }

            if (isRefreshing) {
                return new Promise((resolve, reject) => {
                    failedQueue.push({ resolve, reject })
                })
                    .then(() => {
                        return api(originalRequest)
                    })
                    .catch((err) => {
                        return Promise.reject(err)
                    })
            }

            originalRequest._retry = true;
            isRefreshing = true;

            try {
                const refreshResponse = await api.post('/auth/refresh', {}, { _sessionCounter: requestSession } as any)
                
                if (refreshResponse.data?.requiresRetry) {
                    isRefreshing = false
                    processQueue(null)
                    return api(originalRequest)
                }

                const newCsrfToken = refreshResponse.data?.csrfToken
                if (newCsrfToken) {
                    setCsrfToken(newCsrfToken)
                }

                // Store new tokens from refresh response
                const refreshData = refreshResponse.data?.data || refreshResponse.data
                if (refreshData?.accessToken) {
                    setTokens(refreshData.accessToken, refreshData.refreshToken || getRefreshToken())
                }

                processQueue(null)
                isRefreshing = false
                
                return api(originalRequest)
            } catch (refreshError) {
                processQueue(refreshError)
                isRefreshing = false
                if (requestSession === undefined || requestSession === sessionCounter) {
                    setCsrfToken(null)
                    clearTokens()
                    // Clear state directly — don't call logout() which re-triggers /auth/logout → 401 loop
                    useAuthStore.setState({ user: null, isAuthenticated: false })
                }
                return Promise.reject(refreshError)
            }
        }
        return Promise.reject(error)
    }
)

export default api
