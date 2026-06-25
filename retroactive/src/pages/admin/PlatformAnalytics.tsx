import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  TrendingUp,
  DollarSign,
  Phone,
  Building2,
  Loader2,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import AdminLayout from '@/components/layouts/AdminLayout';
import { useAdminPlatformStats, useAllCalls, useTenants } from '@/hooks/useAdminData';
import {
  PieChart,
  Pie,
  Cell,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { format, subDays } from 'date-fns';

const COLORS = ['#4F6AE8', '#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#ec4899', '#6366f1'];

export default function PlatformAnalytics() {
  const [timeRange, setTimeRange] = useState('30');
  const { data: stats, loading: statsLoading } = useAdminPlatformStats();
  const { data: allCalls, loading: callsLoading } = useAllCalls();
  const { data: tenantList, loading: tenantsLoading } = useTenants();

  const loading = statsLoading || callsLoading || tenantsLoading;

  // Filter calls by time range
  const filteredCalls = useMemo(() => {
    if (!allCalls) return [];
    const days = parseInt(timeRange);
    const cutoff = subDays(new Date(), days);
    return allCalls.filter(c => new Date(c.created_at) >= cutoff);
  }, [allCalls, timeRange]);

  // Call volume by day
  const callVolumeData = useMemo(() => {
    if (!filteredCalls.length) return [];
    const days = parseInt(timeRange);
    const byDay = new Map<string, number>();

    // Initialize all days in range
    for (let i = days - 1; i >= 0; i--) {
      const date = format(subDays(new Date(), i), 'MMM dd');
      byDay.set(date, 0);
    }

    filteredCalls.forEach(c => {
      const date = format(new Date(c.created_at), 'MMM dd');
      byDay.set(date, (byDay.get(date) || 0) + 1);
    });

    return Array.from(byDay.entries()).map(([date, calls]) => ({ date, calls }));
  }, [filteredCalls, timeRange]);

  // Tenant type distribution
  const tenantTypeDistribution = useMemo(() => {
    if (!tenantList) return [];
    const counts = new Map<string, number>();
    tenantList.forEach(t => {
      const type = t.businessType || 'other';
      counts.set(type, (counts.get(type) || 0) + 1);
    });
    return Array.from(counts.entries()).map(([name, value]) => ({
      name: name.charAt(0).toUpperCase() + name.slice(1),
      value,
    }));
  }, [tenantList]);

  const kpis = stats ? [
    {
      label: 'Total Calls',
      value: stats.totalCalls.toLocaleString(),
      change: `${stats.successRate.toFixed(0)}% success`,
      icon: Phone,
      color: 'from-info to-info',
    },
    {
      label: 'Completed',
      value: stats.completedCalls.toLocaleString(),
      change: `${stats.totalCalls > 0 ? ((stats.completedCalls / stats.totalCalls) * 100).toFixed(0) : 0}%`,
      icon: TrendingUp,
      color: 'from-success to-success',
    },
    {
      label: 'Active Tenants',
      value: stats.activeTenants.toString(),
      change: `${stats.totalTenants} total`,
      icon: Building2,
      color: 'from-primary to-primary',
    },
    {
      label: 'Total Revenue',
      value: `$${stats.totalRevenue > 0 ? stats.totalRevenue.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 }) : '0'}`,
      change: `${stats.avgConfidence > 0 ? (stats.avgConfidence * 100).toFixed(0) : 0}% avg confidence`,
      icon: DollarSign,
      color: 'from-orange-500 to-amber-500',
    },
  ] : [];

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-64">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <span className="ml-3 text-muted-foreground">Loading analytics...</span>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Platform Analytics</h1>
            <p className="text-muted-foreground">
              Real-time platform metrics and insights
            </p>
          </div>
          <Select value={timeRange} onValueChange={setTimeRange}>
            <SelectTrigger className="w-[150px] bg-secondary border-border text-foreground">
              <SelectValue />
            </SelectTrigger>
            <SelectContent className="bg-card border-border">
              <SelectItem value="7">Last 7 days</SelectItem>
              <SelectItem value="30">Last 30 days</SelectItem>
              <SelectItem value="90">Last 90 days</SelectItem>
              <SelectItem value="365">Last year</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {kpis.map((kpi, idx) => (
            <motion.div
              key={kpi.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.1 }}
            >
              <Card className="bg-card border-border">
                <CardContent className="p-6">
                  <div className="flex items-start justify-between">
                    <div className="space-y-2">
                      <p className="text-sm text-muted-foreground">{kpi.label}</p>
                      <p className="text-2xl font-bold text-foreground">{kpi.value}</p>
                      <p className="text-xs text-muted-foreground">
                        {kpi.change}
                      </p>
                    </div>
                    <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${kpi.color} flex items-center justify-center`}>
                      <kpi.icon className="w-6 h-6 text-white" />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        {/* Charts Row */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Call Volume Trend */}
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="text-foreground">Call Volume Trend</CardTitle>
              <CardDescription className="text-muted-foreground">
                Daily call volume across all tenants
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[300px]">
                {callVolumeData.length > 0 ? (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={callVolumeData}>
                      <defs>
                        <linearGradient id="colorCalls" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="hsl(230, 70%, 55%)" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="hsl(230, 70%, 55%)" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                      <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'hsl(var(--card))',
                          border: '1px solid hsl(var(--border))',
                          borderRadius: '8px',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="calls"
                        stroke="hsl(230, 70%, 55%)"
                        strokeWidth={2}
                        fillOpacity={1}
                        fill="url(#colorCalls)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex items-center justify-center h-full text-muted-foreground">
                    No call data for this period
                  </div>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Tenant Type Distribution */}
          <Card className="bg-card border-border">
            <CardHeader>
              <CardTitle className="text-foreground">Tenant Distribution</CardTitle>
              <CardDescription className="text-muted-foreground">
                By business type
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[300px]">
                {tenantTypeDistribution.length > 0 ? (
                  <>
                    <ResponsiveContainer width="100%" height={250}>
                      <PieChart>
                        <Pie
                          data={tenantTypeDistribution}
                          cx="50%"
                          cy="50%"
                          innerRadius={60}
                          outerRadius={90}
                          paddingAngle={2}
                          dataKey="value"
                        >
                          {tenantTypeDistribution.map((_entry, index) => (
                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            backgroundColor: 'hsl(var(--card))',
                            border: '1px solid hsl(var(--border))',
                            borderRadius: '8px',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                    <div className="flex flex-wrap gap-2 justify-center mt-2">
                      {tenantTypeDistribution.map((entry, idx) => (
                        <Badge
                          key={entry.name}
                          variant="outline"
                          className="border-border"
                          style={{ color: COLORS[idx % COLORS.length] }}
                        >
                          {entry.name}: {entry.value}
                        </Badge>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="flex items-center justify-center h-full text-muted-foreground">
                    No tenant data available
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Call Status Breakdown */}
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="text-foreground">Call Status Breakdown</CardTitle>
            <CardDescription className="text-muted-foreground">
              Distribution of call outcomes
            </CardDescription>
          </CardHeader>
          <CardContent>
            {stats && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'Completed', value: stats.completedCalls, color: 'text-green-500', bg: 'bg-green-500/10' },
                  { label: 'Failed', value: stats.failedCalls, color: 'text-red-500', bg: 'bg-red-500/10' },
                  { label: 'Escalated', value: stats.escalatedCalls, color: 'text-orange-500', bg: 'bg-orange-500/10' },
                  { label: 'Success Rate', value: `${stats.successRate.toFixed(1)}%`, color: 'text-primary', bg: 'bg-primary/10' },
                ].map((item) => (
                  <div key={item.label} className={`${item.bg} rounded-xl p-4 text-center`}>
                    <p className={`text-2xl font-bold ${item.color}`}>{item.value}</p>
                    <p className="text-sm text-muted-foreground mt-1">{item.label}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* All Tenants Table */}
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="text-foreground">All Tenants</CardTitle>
            <CardDescription className="text-muted-foreground">
              Registered businesses on the platform
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">#</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Business</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Type</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Status</th>
                    <th className="text-left py-3 px-4 text-sm font-medium text-muted-foreground">Phone</th>
                  </tr>
                </thead>
                <tbody>
                  {tenantList && tenantList.length > 0 ? tenantList.map((tenant, idx) => (
                    <tr key={tenant.id} className="border-b border-border last:border-0">
                      <td className="py-3 px-4">
                        <span className="w-6 h-6 rounded-full bg-secondary flex items-center justify-center text-xs font-medium text-foreground">
                          {idx + 1}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-medium text-foreground">
                        {tenant.businessName || tenant.name || `Tenant ${tenant.id}`}
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant="outline" className="border-border text-muted-foreground">
                          {tenant.businessType || 'N/A'}
                        </Badge>
                      </td>
                      <td className="py-3 px-4">
                        <Badge className={
                          tenant.status === 'active' ? 'bg-green-500/20 text-green-600' :
                          tenant.status === 'suspended' ? 'bg-red-500/20 text-red-600' :
                          'bg-yellow-500/20 text-yellow-600'
                        }>
                          {tenant.status || 'pending'}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-sm text-muted-foreground font-mono">
                        {tenant.twilioPhoneNumber || tenant.phoneNumber || tenant.phone || '—'}
                      </td>
                    </tr>
                  )) : (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-muted-foreground">
                        No tenants found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
