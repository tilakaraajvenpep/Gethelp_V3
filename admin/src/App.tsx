import { useEffect } from 'react'
import { Routes, Route } from 'react-router-dom'
import { useAuth } from './hooks/useAuth'
import LoginPage from './pages/LoginPage'

// Tenant Admin Pages
import DashboardPage from './pages/DashboardPage'
import ServicesPage from './pages/ServicesPage'
import CategoriesPage from './pages/CategoriesPage'
import BookingsPage from './pages/BookingsPage'
import TechniciansPage from './pages/TechniciansPage'
import LiveMapPage from './pages/LiveMapPage'
import CustomersPage from './pages/CustomersPage'
import PayoutsPage from './pages/PayoutsPage'
import UsersPage from './pages/UsersPage'
import SettingsPage from './pages/SettingsPage'
import Layout from './components/Layout'
import NotFoundPage from './pages/NotFoundPage'

// Super Admin Pages
import SuperAdminLayout from './components/SuperAdminLayout'
import SuperDashboardPage from './pages/superadmin/SuperDashboardPage'
import TenantsPage from './pages/superadmin/TenantsPage'
import PlatformSettingsPage from './pages/superadmin/PlatformSettingsPage'

function App() {
    const { isAuthenticated, user, isInitialized, initializeAuth } = useAuth()

    useEffect(() => {
        initializeAuth()
    }, [initializeAuth])

    if (!isInitialized) {
        return (
            <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center', backgroundColor: '#0f172a', color: '#f1f5f9', fontFamily: 'sans-serif' }}>
                <div>Loading...</div>
            </div>
        )
    }

    if (!isAuthenticated) {
        return <LoginPage />
    }

    if (user?.role === 'SUPER_ADMIN') {
        return (
            <SuperAdminLayout>
                <Routes>
                    <Route path="/" element={<SuperDashboardPage />} />
                    <Route path="/tenants" element={<TenantsPage />} />
                    <Route path="/settings" element={<PlatformSettingsPage />} />
                    <Route path="*" element={<NotFoundPage />} />
                </Routes>
            </SuperAdminLayout>
        )
    }

    return (
        <Layout>
            <Routes>
                <Route path="/"            element={<DashboardPage />} />
                <Route path="/services"    element={<ServicesPage />} />
                <Route path="/categories"  element={<CategoriesPage />} />
                <Route path="/technicians" element={<TechniciansPage />} />
                <Route path="/live-map"    element={<LiveMapPage />} />
                <Route path="/customers"   element={<CustomersPage />} />
                <Route path="/users"       element={<UsersPage />} />
                <Route path="/bookings"    element={<BookingsPage />} />
                <Route path="/payouts"     element={<PayoutsPage />} />
                <Route path="/settings"    element={<SettingsPage />} />
                <Route path="*"            element={<NotFoundPage />} />
            </Routes>
        </Layout>
    )
}

export default App


