import axios from 'axios'
import { getTenantSlugClient } from '../utils/tenantClient'
import { getTenantFromHost } from '../utils/tenantResolver'

let csrfToken: string | null = null

export const setCsrfToken = (token: string | null) => {
    csrfToken = token
}

export const getCsrfToken = () => csrfToken

let onUnauthorized: (() => void) | null = null

export const setOnUnauthorized = (callback: () => void) => {
    onUnauthorized = callback
}

const api = axios.create({
    baseURL: '/api/v1',
    withCredentials: true,
    headers: {
        'Content-Type': 'application/json',
    },
})

// Add CSRF token and tenant ID to requests
api.interceptors.request.use((config) => {
    // Attach CSRF token if present
    if (csrfToken && !['GET', 'HEAD', 'OPTIONS'].includes(config.method?.toUpperCase() || '')) {
        config.headers['X-CSRF-Token'] = csrfToken
    }

    const tenantSlug = getTenantFromHost() || getTenantSlugClient()
    if (tenantSlug) {
        config.headers['X-Tenant-Slug'] = tenantSlug
        config.headers['X-Tenant-ID'] = tenantSlug
    }
    config.headers['X-API-Key'] = 'sk_test_key' // Required by backend auth middleware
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
        return response
    },
    async (error) => {
        const originalRequest = error.config

        if (error.response?.status === 401 && !originalRequest._retry) {
            // Avoid infinite loops if refresh request itself fails
            if (
                originalRequest.url?.includes('/auth/refresh') ||
                originalRequest.url?.includes('/auth/customer/login-email') ||
                originalRequest.url?.includes('/auth/customer/verify-otp') ||
                originalRequest.url?.includes('/auth/logout') ||
                originalRequest.url?.includes('/auth/customer/logout')
            ) {
                setCsrfToken(null)
                // Clear state directly — don't call logout() which re-triggers /auth/logout → 401 loop
                if (onUnauthorized) {
                    onUnauthorized()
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
                const refreshResponse = await api.post('/auth/refresh')
                
                if (refreshResponse.data?.requiresRetry) {
                    isRefreshing = false
                    processQueue(null)
                    return api(originalRequest)
                }

                const newCsrfToken = refreshResponse.data?.csrfToken
                if (newCsrfToken) {
                    setCsrfToken(newCsrfToken)
                }

                processQueue(null)
                isRefreshing = false
                
                return api(originalRequest)
            } catch (refreshError) {
                processQueue(refreshError)
                isRefreshing = false
                setCsrfToken(null)
                // Clear state directly — don't call logout() which re-triggers /auth/logout → 401 loop
                if (onUnauthorized) {
                    onUnauthorized()
                }
                return Promise.reject(refreshError)
            }
        }
        return Promise.reject(error)
    }
)

export default api

