import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider } from "@/contexts/AuthContext";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { BusinessProvider } from "@/contexts/BusinessContext";
import { BrandingProvider } from "@/contexts/BrandingContext";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import Landing from "./pages/Landing";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Dashboard from "./pages/user/Dashboard";
import ServicesManagement from "./pages/user/ServicesManagement";
import OrdersManagement from "./pages/user/OrdersManagement";
import CallHistory from "./pages/user/CallHistory";
import Analytics from "./pages/user/Analytics";
import Settings from "./pages/user/Settings";
import Appointments from "./pages/user/Appointments";
import Integrations from "./pages/user/Integrations";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminLogin from "./pages/admin/AdminLogin";
import TenantsManagement from "./pages/admin/TenantsManagement";
import TenantForm from "./pages/admin/TenantForm";
import TenantDetail from "./pages/admin/TenantDetail";
import UsersManagement from "./pages/admin/UsersManagement";
import AdminCalls from "./pages/admin/AdminCalls";
import DemoLeads from "./pages/admin/DemoLeads";
import PlatformAnalytics from "./pages/admin/PlatformAnalytics";
import SystemSettings from "./pages/admin/SystemSettings";
import ActivityLog from "./pages/admin/ActivityLog";
import POSManagement from "./pages/admin/POSManagement";
import TenantCRM from "./pages/admin/TenantCRM";
import NotFound from "./pages/NotFound";

const queryClient = new QueryClient();

// Provider hierarchy: QueryClient > Theme > Auth > Business > Branding > UI
const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider>
      <AuthProvider>
        <BusinessProvider>
          <BrandingProvider>
            <TooltipProvider>
              <Toaster />
              <Sonner />
              <ErrorBoundary>
              <BrowserRouter>
                <Routes>
                  {/* Public Routes */}
                  <Route path="/" element={<Landing />} />
                  <Route path="/login" element={<Login />} />
                  <Route path="/signup" element={<Signup />} />

                  {/* User Dashboard Routes (auth required) */}
                  <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
                  <Route path="/dashboard/appointments" element={<ProtectedRoute><Appointments /></ProtectedRoute>} />
                  <Route path="/dashboard/services" element={<ProtectedRoute><ServicesManagement /></ProtectedRoute>} />
                  <Route path="/dashboard/bookings" element={<ProtectedRoute><OrdersManagement /></ProtectedRoute>} />
                  <Route path="/dashboard/calls" element={<ProtectedRoute><CallHistory /></ProtectedRoute>} />
                  <Route path="/dashboard/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
                  <Route path="/dashboard/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
                  <Route path="/dashboard/integrations" element={<ProtectedRoute><Integrations /></ProtectedRoute>} />
                  <Route path="/dashboard/orders" element={<Navigate to="/dashboard/bookings" replace />} />

                  {/* Admin Routes (admin role required) */}
                  <Route path="/admin/login" element={<AdminLogin />} />
                  <Route path="/admin" element={<ProtectedRoute requiredRole="admin"><AdminDashboard /></ProtectedRoute>} />
                  <Route path="/admin/tenants" element={<ProtectedRoute requiredRole="admin"><TenantsManagement /></ProtectedRoute>} />
                  <Route path="/admin/tenants/new" element={<ProtectedRoute requiredRole="admin"><TenantForm /></ProtectedRoute>} />
                  <Route path="/admin/tenants/:id" element={<ProtectedRoute requiredRole="admin"><TenantDetail /></ProtectedRoute>} />
                  <Route path="/admin/tenants/:id/edit" element={<ProtectedRoute requiredRole="admin"><TenantForm /></ProtectedRoute>} />
                  <Route path="/admin/tenants/:id/crm" element={<ProtectedRoute requiredRole="admin"><TenantCRM /></ProtectedRoute>} />
                  <Route path="/admin/users" element={<ProtectedRoute requiredRole="admin"><UsersManagement /></ProtectedRoute>} />
                  <Route path="/admin/calls" element={<ProtectedRoute requiredRole="admin"><AdminCalls /></ProtectedRoute>} />
                  <Route path="/admin/leads" element={<ProtectedRoute requiredRole="admin"><DemoLeads /></ProtectedRoute>} />
                  <Route path="/admin/analytics" element={<ProtectedRoute requiredRole="admin"><PlatformAnalytics /></ProtectedRoute>} />
                  <Route path="/admin/settings" element={<ProtectedRoute requiredRole="admin"><SystemSettings /></ProtectedRoute>} />
                  <Route path="/admin/logs" element={<ProtectedRoute requiredRole="admin"><ActivityLog /></ProtectedRoute>} />
                  <Route path="/admin/pos" element={<ProtectedRoute requiredRole="admin"><POSManagement /></ProtectedRoute>} />

                  <Route path="*" element={<NotFound />} />
                </Routes>
              </BrowserRouter>
              </ErrorBoundary>
            </TooltipProvider>
          </BrandingProvider>
        </BusinessProvider>
      </AuthProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
