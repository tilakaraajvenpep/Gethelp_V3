import { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useTechnicianStore } from './store/technicianStore';
import AboutPage    from './pages/AboutPage';
import DashboardPage from './pages/DashboardPage';
import EarningsPage  from './pages/EarningsPage';
import ProfilePage   from './pages/ProfilePage';
import NotFoundPage  from './pages/NotFoundPage';
import { AlertProvider } from './components/AlertProvider';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useTechnicianStore((state) => state.isAuthenticated);
  const isInitialized = useTechnicianStore((state) => state.isInitialized);
  
  if (!isInitialized) {
    return null;
  }
  if (!isAuthenticated) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

function App() {
  const { isInitialized, initializeAuth } = useTechnicianStore();

  useEffect(() => {
    initializeAuth();
  }, [initializeAuth]);

  if (!isInitialized) {
    return (
      <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center', backgroundColor: '#0f172a', color: '#f1f5f9', fontFamily: 'sans-serif' }}>
        <div>Loading...</div>
      </div>
    );
  }

  return (
    <AlertProvider>
      <BrowserRouter>
        <Routes>
          {/* Entry / Login Pages */}
          <Route path="/" element={<AboutPage />} />
          <Route path="/about" element={<AboutPage />} />

          {/* Authenticated Pages */}
          <Route
            path="/dashboard"
            element={<ProtectedRoute><DashboardPage /></ProtectedRoute>}
          />
          <Route
            path="/earnings"
            element={<ProtectedRoute><EarningsPage /></ProtectedRoute>}
          />
          <Route
            path="/profile"
            element={<ProtectedRoute><ProfilePage /></ProtectedRoute>}
          />

          {/* 404 */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
    </AlertProvider>
  );
}

export default App;