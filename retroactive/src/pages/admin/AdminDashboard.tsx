import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Building2,
  Phone,
  DollarSign,
  Activity,
  TrendingUp,
  ArrowRight,
  CheckCircle,
  Clock,
  XCircle,
  Loader2,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import AdminLayout from '@/components/layouts/AdminLayout';
import { useAdminPlatformStats, useTenants, useCompletedCallsAnalytics } from '@/hooks/useAdminData';
import { useCallStats } from '@/hooks/useCallData';
import { BackendStatus } from '@/components/BackendStatus';
import { PendingRequestsSection } from '@/components/admin/PendingRequestsSection';
import { PendingTenantsSection } from '@/components/admin/PendingTenantsSection';
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { format } from 'date-fns';

export default function AdminDashboard() {
  const { data: platformStats, loading: statsLoading } = useAdminPlatformStats();
  const { data: tenantsData, loading: tenantsLoading } = useTenants();
  const { data: callStats } = useCallStats();
  const { data: completedAnalytics, loading: analyticsLoading } = useCompletedCallsAnalytics();

  const isLoading = statsLoading || tenantsLoading || analyticsLoading;

  // Get the demo tenant
  const demoTenant = tenantsData?.[0];

  const getActionTypeIcon = (status: string) => {
    switch (status) {
      case 'completed':
        return <CheckCircle className="w-4 h-4 text-green-400" />;
      case 'in-progress':
        return <Clock className="w-4 h-4 text-orange-400" />;
      case 'failed':
      case 'escalated':
        return <XCircle className="w-4 h-4 text-red-400" />;
      default:
        return <Phone className="w-4 h-4 text-orange-400" />;
    }
  };

  if (isLoading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-[60vh]">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="space-y-6 animate-in">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Platform Overview</h1>
            <p className="text-muted-foreground">
              Welcome back, Admin. Here's what's happening on your platform.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <BackendStatus />
            <Button asChild className="bg-primary hover:bg-primary/90">
              <Link to="/admin/tenants/new">
                <Building2 className="w-4 h-4 mr-2" />
                Create Tenant
              </Link>
            </Button>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0 }}
          >
            <Card className="bg-card border-border overflow-hidden">
              <CardContent className="p-6">
                <div className="flex items-start justify-between">
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">Total Tenants</p>
                    <p className="text-2xl font-bold text-foreground">
                      {platformStats?.totalTenants || 0}
                    </p>
                    <p className="text-xs text-green-400 flex items-center gap-1">
                      <TrendingUp className="w-3 h-3" />
                      {platformStats?.activeTenants || 0} active
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-xl bg-primary/10 flex items-center justify-center shadow-lg">
                    <Building2 className="w-6 h-6 text-white" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
          >
            <Card className="bg-card border-border overflow-hidden">
              <CardContent className="p-6">
                <div className="flex items-start justify-between">
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">Total Calls</p>
                    <p className="text-2xl font-bold text-foreground">
                      {platformStats?.totalCalls || 0}
                    </p>
                    <p className="text-xs text-green-400 flex items-center gap-1">
                      <TrendingUp className="w-3 h-3" />
                      {platformStats?.completedCalls || 0} completed
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-xl bg-info/10 flex items-center justify-center shadow-lg">
                    <Phone className="w-6 h-6 text-white" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
          >
            <Card className="bg-card border-border overflow-hidden">
              <CardContent className="p-6">
                <div className="flex items-start justify-between">
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">Total Revenue</p>
                    <p className="text-2xl font-bold text-foreground">
                      ${((platformStats?.totalRevenue || 0) / 1000).toFixed(1)}K
                    </p>
                    <p className="text-xs text-green-400 flex items-center gap-1">
                      <TrendingUp className="w-3 h-3" />
                      {((platformStats?.successRate || 0) * 100).toFixed(1)}% success rate
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-xl bg-success/10 flex items-center justify-center shadow-lg">
                    <DollarSign className="w-6 h-6 text-white" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
          >
            <Card className="bg-card border-border overflow-hidden">
              <CardContent className="p-6">
                <div className="flex items-start justify-between">
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">System Health</p>
                    <p className="text-2xl font-bold text-foreground">
                      Healthy
                    </p>
                    <p className="text-xs text-green-400 flex items-center gap-1">
                      <TrendingUp className="w-3 h-3" />
                      All systems operational
                    </p>
                  </div>
                  <div className="w-12 h-12 rounded-xl bg-success/10 flex items-center justify-center shadow-lg">
                    <Activity className="w-6 h-6 text-white" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Completed Calls Chart */}
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="text-foreground">Completed Calls</CardTitle>
              <CardDescription className="text-muted-foreground">
                Daily completed calls for Demo Pizza Restaurant
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[300px]">
                {completedAnalytics?.callsByDay && completedAnalytics.callsByDay.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={completedAnalytics.callsByDay}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis
                        dataKey="date"
                        stroke="hsl(var(--muted-foreground))"
                        fontSize={12}
                        tickLine={false}
                        tickFormatter={(value) => format(new Date(value), 'MMM dd')}
                      />
                      <YAxis
                        stroke="hsl(var(--muted-foreground))"
                        fontSize={12}
                        tickLine={false}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'hsl(var(--card))',
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '8px',
                        }}
                        labelFormatter={(value) => format(new Date(value), 'MMM dd, yyyy')}
                      />
                      <Bar
                        dataKey="count"
                        name="Completed Calls"
                        fill="hsl(30 95% 55%)"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex items-center justify-center h-full text-muted-foreground">
                    No completed calls data available
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Revenue by Day Chart */}
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="text-foreground">Revenue Trend</CardTitle>
              <CardDescription className="text-muted-foreground">
                Daily revenue from completed orders
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[300px]">
                {completedAnalytics?.callsByDay && completedAnalytics.callsByDay.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={completedAnalytics.callsByDay}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis
                        dataKey="date"
                        stroke="hsl(var(--muted-foreground))"
                        fontSize={12}
                        tickLine={false}
                        tickFormatter={(value) => format(new Date(value), 'MMM dd')}
                      />
                      <YAxis
                        stroke="hsl(var(--muted-foreground))"
                        fontSize={12}
                        tickLine={false}
                        tickFormatter={(value) => `$${value}`}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'hsl(var(--card))',
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '8px',
                        }}
                        labelFormatter={(value) => format(new Date(value), 'MMM dd, yyyy')}
                        formatter={(value: number) => [`$${value.toFixed(2)}`, 'Revenue']}
                      />
                      <Line
                        type="monotone"
                        dataKey="revenue"
                        name="Revenue"
                        stroke="hsl(142 76% 36%)"
                        strokeWidth={2}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex items-center justify-center h-full text-muted-foreground">
                    No revenue data available
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Pending Client Requests */}
        <PendingTenantsSection />

        {/* Pending Phone Requests */}
        <PendingRequestsSection />

        {/* Bottom Row */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Recent Completed Calls */}
          <Card className="lg:col-span-2 bg-card border-border">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-foreground">Recent Completed Calls</CardTitle>
                <CardDescription className="text-muted-foreground">
                  Latest successfully processed calls
                </CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/admin/logs" className="text-primary">
                  View all
                  <ArrowRight className="w-4 h-4 ml-1" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[320px]">
                <div className="space-y-4">
                  {completedAnalytics?.calls.slice(0, 10).map((call) => (
                    <div
                      key={call.id}
                      className="flex items-start gap-3 p-3 rounded-lg bg-secondary"
                    >
                      {getActionTypeIcon(call.status)}
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-foreground truncate">
                          {call.customerName || call.customerPhone}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {call.extracted_order?.items?.length || 0} items • ${call.extracted_order?.total?.toFixed(2) || '0.00'}
                        </p>
                        <p className="text-xs text-muted-foreground mt-1">
                          {format(new Date(call.created_at), 'MMM dd, HH:mm')}
                        </p>
                      </div>
                      <Badge className="bg-green-500/20 text-green-400 border-green-500/30">
                        {((call.confidence || 0) * 100).toFixed(0)}%
                      </Badge>
                    </div>
                  ))}
                  {(!completedAnalytics?.calls || completedAnalytics.calls.length === 0) && (
                    <div className="text-center py-8 text-muted-foreground">
                      No completed calls yet
                    </div>
                  )}
                </div>
              </ScrollArea>
            </CardContent>
          </Card>

          {/* Demo Business Info */}
          <Card className="lg:col-span-1 bg-card border-border">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-foreground">Active Tenant</CardTitle>
                <CardDescription className="text-muted-foreground">
                  Demo business details
                </CardDescription>
              </div>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/admin/tenants" className="text-primary">
                  View all
                  <ArrowRight className="w-4 h-4 ml-1" />
                </Link>
              </Button>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {demoTenant ? (
                  <Link
                    to={`/admin/tenants/${demoTenant.id}`}
                    className="flex items-center gap-3 p-4 rounded-lg bg-secondary hover:bg-secondary/80 transition-colors"
                  >
                    <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center text-white font-bold">
                      {(demoTenant.name || demoTenant.businessName || 'D').charAt(0)}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">
                        {demoTenant.name || demoTenant.businessName || 'Demo Pizza Restaurant'}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {demoTenant.businessType || 'Restaurant'}
                      </p>
                    </div>
                    <Badge className="bg-green-500/20 text-green-400 border-green-500/30">
                      {demoTenant.status || 'Active'}
                    </Badge>
                  </Link>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    No tenants found
                  </div>
                )}

                {/* Stats Summary */}
                <div className="space-y-3 pt-4 border-t border-border">
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Total Completed</span>
                    <span className="text-sm font-mono font-medium text-foreground">
                      {completedAnalytics?.totalCompleted || 0} calls
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Total Revenue</span>
                    <span className="text-sm font-mono font-medium text-green-400">
                      ${(completedAnalytics?.totalRevenue || 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Avg Confidence</span>
                    <span className="text-sm font-mono font-medium text-foreground">
                      {((completedAnalytics?.avgConfidence || 0) * 100).toFixed(1)}%
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-sm text-muted-foreground">Success Rate</span>
                    <span className="text-sm font-mono font-medium text-foreground">
                      {((callStats?.successRate || 0) * 100).toFixed(1)}%
                    </span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </AdminLayout>
  );
}
