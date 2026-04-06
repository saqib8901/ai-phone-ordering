import { Routes, Route, Navigate } from 'react-router-dom';
import { useAuth } from './context/AuthContext';
import Layout from './components/Layout';
import Login from './pages/Login';
import Tenants from './pages/Tenants';
import TenantPrompt from './pages/TenantPrompt';
import TenantRecordings from './pages/TenantRecordings';
import CallLogs from './pages/CallLogs';

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="loading-screen">
        <div className="loading-spinner" />
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Navigate to="/tenants" replace />} />
        <Route path="/tenants" element={<Tenants />} />
        <Route path="/tenants/:id/prompt" element={<TenantPrompt />} />
        <Route path="/tenants/:id/recordings" element={<TenantRecordings />} />
        <Route path="/calls" element={<CallLogs />} />
      </Route>
      <Route path="/login" element={<Navigate to="/tenants" replace />} />
      <Route path="*" element={<Navigate to="/tenants" replace />} />
    </Routes>
  );
}
