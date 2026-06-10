import axios from 'axios';
import { getTenantFromHost } from '../utils/tenantResolver';

let csrfToken: string | null = null;

export const setCsrfToken = (token: string | null) => {
    csrfToken = token;
};

export const getCsrfToken = () => csrfToken;

const apiClient = axios.create({
    baseURL: '/api/v1',
    withCredentials: true,
    headers: {
        'Content-Type': 'application/json',
        'X-API-Key': 'sk_demo',
    },
});

// Request Interceptor to dynamically set X-Tenant-ID and X-Tenant-Slug headers
apiClient.interceptors.request.use(
    (config) => {
        // Attach CSRF token if present
        if (csrfToken && !['GET', 'HEAD', 'OPTIONS'].includes(config.method?.toUpperCase() || '')) {
            config.headers['X-CSRF-Token'] = csrfToken;
        }

        const tenantSlug = getTenantFromHost();

        if (tenantSlug) {
            config.headers['X-Tenant-Slug'] = tenantSlug;
            config.headers['X-Tenant-ID'] = tenantSlug;
        } else {
            const resolvedSlug = localStorage.getItem('lastTenantSlug') || 'demo';
            config.headers['X-Tenant-ID'] = resolvedSlug;
            config.headers['X-Tenant-Slug'] = resolvedSlug;
        }
        return config;
    },
    (error) => {
        return Promise.reject(error);
    }
);

let isRefreshing = false;
let failedQueue: any[] = [];

const processQueue = (error: any) => {
    failedQueue.forEach((prom) => {
        if (error) {
            prom.reject(error);
        } else {
            prom.resolve();
        }
    });
    failedQueue = [];
};

// Response Interceptor to handle auth errors, update CSRF tokens, and perform refresh rotation
apiClient.interceptors.response.use(
    (response) => {
        const token = response.data?.csrfToken || response.data?.data?.csrfToken;
        if (token) {
            setCsrfToken(token);
        }
        return response;
    },
    async (error) => {
        const originalRequest = error.config;

        if (error.response?.status === 401 && !originalRequest._retry) {
            // Avoid infinite loops if refresh request itself fails
            if (
                originalRequest.url?.includes('/auth/refresh') ||
                originalRequest.url?.includes('/auth/technician/login-simple') ||
                originalRequest.url?.includes('/auth/technician/login') ||
                originalRequest.url?.includes('/auth/logout') ||
                originalRequest.url?.includes('/auth/technician/logout')
            ) {
                setCsrfToken(null);
                const { useTechnicianStore } = await import('../store/technicianStore');
                // Clear state directly — don't call logout() which re-triggers /auth/logout → 401 loop
                useTechnicianStore.setState({ technician: null, isAuthenticated: false, isInitialized: true, notifications: [] });
                return Promise.reject(error);
            }

            if (isRefreshing) {
                return new Promise((resolve, reject) => {
                    failedQueue.push({ resolve, reject });
                })
                    .then(() => {
                        return apiClient(originalRequest);
                    })
                    .catch((err) => {
                        return Promise.reject(err);
                    });
            }

            originalRequest._retry = true;
            isRefreshing = true;

            try {
                const refreshResponse = await apiClient.post('/auth/refresh');
                
                if (refreshResponse.data?.requiresRetry) {
                    isRefreshing = false;
                    processQueue(null);
                    return apiClient(originalRequest);
                }

                const newCsrfToken = refreshResponse.data?.csrfToken;
                if (newCsrfToken) {
                    setCsrfToken(newCsrfToken);
                }

                processQueue(null);
                isRefreshing = false;
                
                return apiClient(originalRequest);
            } catch (refreshError) {
                processQueue(refreshError);
                isRefreshing = false;
                setCsrfToken(null);
                const { useTechnicianStore } = await import('../store/technicianStore');
                // Clear state directly — don't call logout() which re-triggers /auth/logout → 401 loop
                useTechnicianStore.setState({ technician: null, isAuthenticated: false, isInitialized: true, notifications: [] });
                return Promise.reject(refreshError);
            }
        }
        return Promise.reject(error);
    }
);

export default apiClient;

