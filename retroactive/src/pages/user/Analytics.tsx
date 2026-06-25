import { useState, useMemo } from 'react';
import { Phone, DollarSign, Target, TrendingUp, Clock, BarChart3, PieChart as PieChartIcon, Activity, Trophy, Loader2 } from 'lucide-react';
import { format, subDays } from 'date-fns';
import { AppLayout } from '@/components/AppLayout';
import { KPICard } from '@/components/KPICard';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { useCallStats, useCallHistory } from '@/hooks/useCallData';
import { LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { cn } from '@/lib/utils';
import type { Call } from '@/lib/api';

const COLORS = {
  completed: 'hsl(142, 76%, 36%)',
  failed: 'hsl(0, 84%, 60%)',
  escalated: 'hsl(38, 92%, 50%)',
  'in-progress': 'hsl(199, 89%, 48%)',
};

const STATUS_LABELS: Record<string, string> = {
  completed: 'Completed',
  failed: 'Failed',
  escalated: 'Escalated',
  'in-progress': 'In Progress',
};

// Compute daily stats from an array of calls, filtered to the last N days
function computeDailyStats(allCalls: Call[], days: number) {
  const cutoff = subDays(new Date(), days);
  const filtered = allCalls.filter((c) => new Date(c.created_at) >= cutoff);

  const byDate = new Map<string, { calls: number; revenue: number; completed: number }>();

  // Pre-fill every date in the range so the chart has no gaps
  for (let i = days - 1; i >= 0; i--) {
    const d = format(subDays(new Date(), i), 'yyyy-MM-dd');
    byDate.set(d, { calls: 0, revenue: 0, completed: 0 });
  }

  filtered.forEach((call) => {
    const date = format(new Date(call.created_at), 'yyyy-MM-dd');
    const existing = byDate.get(date) || { calls: 0, revenue: 0, completed: 0 };
    existing.calls += 1;
    existing.revenue += call.extracted_order?.total || 0;
    if (call.status === 'completed') existing.completed += 1;
    byDate.set(date, existing);
  });

  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, data]) => ({
      date,
      calls: data.calls,
      revenue: data.revenue,
      successRate: data.calls > 0 ? (data.completed / data.calls) * 100 : 0,
    }));
}

// Compute hourly distribution across all calls
function computeHourlyStats(allCalls: Call[]) {
  const hours = new Array(24).fill(0);
  allCalls.forEach((call) => {
    const hour = new Date(call.created_at).getHours();
    hours[hour] += 1;
  });
  return hours.map((calls, hour) => ({ hour, calls }));
}

// Aggregate order items across all calls to find top sellers
function computeTopServices(allCalls: Call[]) {
  const serviceMap: Record<string, { name: string; count: number; revenue: number }> = {};

  allCalls.forEach((call) => {
    if (!call.extracted_order?.items) return;
    call.extracted_order.items.forEach((item) => {
      if (!serviceMap[item.name]) {
        serviceMap[item.name] = { name: item.name, count: 0, revenue: 0 };
      }
      serviceMap[item.name].count += item.quantity;
      serviceMap[item.name].revenue += item.price * item.quantity;
    });
  });

  return Object.values(serviceMap)
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 5);
}

// Compute call status distribution
function computeStatusDistribution(allCalls: Call[]) {
  const statusCount: Record<string, number> = {
    completed: 0,
    failed: 0,
    escalated: 0,
    'in-progress': 0,
  };

  allCalls.forEach((call) => {
    if (statusCount[call.status] !== undefined) {
      statusCount[call.status] += 1;
    }
  });

  const total = allCalls.length || 1; // avoid division by zero
  return Object.entries(statusCount).map(([status, count]) => ({
    status,
    count,
    percentage: (count / total) * 100,
  }));
}

export default function Analytics() {
  const [period, setPeriod] = useState('30');

  // Real API data
  const { data: stats, loading: statsLoading } = useCallStats();
  const { data: callHistory, loading: historyLoading } = useCallHistory({ limit: 10000 });

  const allCalls = callHistory || [];
  const isLoading = statsLoading || historyLoading;

  // Derived analytics computed from call history
  const dailyStats = useMemo(() => computeDailyStats(allCalls, parseInt(period)), [allCalls, period]);
  const hourlyStats = useMemo(() => computeHourlyStats(allCalls), [allCalls]);
  const topServices = useMemo(() => computeTopServices(allCalls), [allCalls]);
  const statusDist = useMemo(() => computeStatusDistribution(allCalls), [allCalls]);

  const formatCurrency = (v: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(v);
  const tooltipStyle = {
    backgroundColor: 'hsl(var(--card))',
    border: '1px solid hsl(var(--border))',
    borderRadius: '8px',
    padding: '12px',
    boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
  };

  // Calculate period summary
  const totalPeriodRevenue = dailyStats.reduce((sum, d) => sum + d.revenue, 0);
  const totalPeriodCalls = dailyStats.reduce((sum, d) => sum + d.calls, 0);
  const avgDailyRevenue = dailyStats.length > 0 ? totalPeriodRevenue / dailyStats.length : 0;
  const avgSuccessRate = dailyStats.length > 0
    ? dailyStats.reduce((sum, d) => sum + d.successRate, 0) / dailyStats.length
    : 0;

  if (isLoading) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center min-h-[60vh]">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-muted-foreground">Loading analytics...</p>
          </div>
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-8">
        {/* Header Section */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold tracking-tight">Analytics Dashboard</h1>
            <p className="text-muted-foreground mt-1">
              Comprehensive insights into your business performance
            </p>
          </div>
          <div className="flex items-center gap-2 bg-muted/50 p-1 rounded-lg">
            {[{ v: '7', l: '7D' }, { v: '30', l: '30D' }, { v: '90', l: '90D' }].map((o) => (
              <Button
                key={o.v}
                variant={period === o.v ? 'default' : 'ghost'}
                size="sm"
                onClick={() => setPeriod(o.v)}
                className={cn(
                  'px-4 transition-all',
                  period === o.v && 'shadow-sm'
                )}
              >
                {o.l}
              </Button>
            ))}
          </div>
        </div>

        {/* Key Metrics Overview */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <Activity className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-semibold">Key Performance Indicators</h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <KPICard
              title="Total Calls"
              value={stats?.totalCalls ?? 0}
              icon={Phone}
              variant="primary"
            />
            <KPICard
              title="Total Revenue"
              value={formatCurrency(stats?.totalRevenue ?? 0)}
              icon={DollarSign}
              variant="success"
            />
            <KPICard
              title="Success Rate"
              value={`${(stats?.successRate ?? 0).toFixed(1)}%`}
              icon={Target}
            />
            <KPICard
              title="Avg Confidence"
              value={`${((stats?.averageConfidence ?? 0) * 100).toFixed(1)}%`}
              icon={TrendingUp}
              variant="primary"
            />
          </div>
        </section>

        {/* Revenue & Call Volume Section */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <BarChart3 className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-semibold">Revenue & Call Volume</h2>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Revenue Trend */}
            <Card className="overflow-hidden">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base font-medium">Revenue Trend</CardTitle>
                    <CardDescription>Daily revenue over selected period</CardDescription>
                  </div>
                  <Badge variant="secondary" className="font-mono">
                    {formatCurrency(totalPeriodRevenue)}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={dailyStats} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                      <defs>
                        <linearGradient id="revenueGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="hsl(142, 76%, 36%)" stopOpacity={0.3}/>
                          <stop offset="95%" stopColor="hsl(142, 76%, 36%)" stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                      <XAxis
                        dataKey="date"
                        tickFormatter={(v) => format(new Date(v), 'MMM d')}
                        tick={{ fontSize: 12 }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        tickFormatter={(v) => `$${(v/1000).toFixed(0)}k`}
                        tick={{ fontSize: 12 }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(value: number) => [formatCurrency(value), 'Revenue']}
                        labelFormatter={(label) => format(new Date(label), 'MMMM d, yyyy')}
                      />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke="hsl(142, 76%, 36%)"
                        fill="url(#revenueGradient)"
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
                <div className="mt-4 pt-4 border-t grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p className="text-muted-foreground">Avg. Daily Revenue</p>
                    <p className="text-lg font-semibold">{formatCurrency(avgDailyRevenue)}</p>
                  </div>
                  <div>
                    <p className="text-muted-foreground">Period Total</p>
                    <p className="text-lg font-semibold">{formatCurrency(totalPeriodRevenue)}</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Call Volume */}
            <Card className="overflow-hidden">
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base font-medium">Call Volume</CardTitle>
                    <CardDescription>Number of calls per day</CardDescription>
                  </div>
                  <Badge variant="outline" className="font-mono">
                    {totalPeriodCalls} total
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="h-[280px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={dailyStats} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                      <defs>
                        <linearGradient id="callsGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="hsl(220, 90%, 56%)" stopOpacity={1}/>
                          <stop offset="100%" stopColor="hsl(220, 90%, 56%)" stopOpacity={0.6}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                      <XAxis
                        dataKey="date"
                        tickFormatter={(v) => format(new Date(v), 'MMM d')}
                        tick={{ fontSize: 12 }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 12 }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(value: number) => [value, 'Calls']}
                        labelFormatter={(label) => format(new Date(label), 'MMMM d, yyyy')}
                      />
                      <Bar
                        dataKey="calls"
                        fill="url(#callsGradient)"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Call Analytics Section */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <Phone className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-semibold">Call Analytics</h2>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Success Rate Trend */}
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base font-medium">Success Rate</CardTitle>
                    <CardDescription>AI call completion rate</CardDescription>
                  </div>
                  <Badge
                    variant="secondary"
                    className={cn(
                      "font-mono",
                      avgSuccessRate >= 80 ? "bg-success/10 text-success" :
                      avgSuccessRate >= 60 ? "bg-warning/10 text-warning" : "bg-destructive/10 text-destructive"
                    )}
                  >
                    {avgSuccessRate.toFixed(1)}% avg
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="h-[180px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={dailyStats} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                      <XAxis
                        dataKey="date"
                        tickFormatter={(v) => format(new Date(v), 'd')}
                        tick={{ fontSize: 10 }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        domain={[0, 100]}
                        tickFormatter={(v) => `${v}%`}
                        tick={{ fontSize: 10 }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(value: number) => [`${value.toFixed(1)}%`, 'Success Rate']}
                        labelFormatter={(label) => format(new Date(label), 'MMMM d')}
                      />
                      <Line
                        type="monotone"
                        dataKey="successRate"
                        stroke="hsl(220, 90%, 56%)"
                        strokeWidth={2}
                        dot={false}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* Peak Hours */}
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base font-medium flex items-center gap-2">
                      <Clock className="w-4 h-4" />
                      Peak Hours
                    </CardTitle>
                    <CardDescription>Busiest times of day</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="h-[180px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={hourlyStats} margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
                      <XAxis
                        dataKey="hour"
                        tickFormatter={(v) => `${v}`}
                        tick={{ fontSize: 10 }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 10 }}
                        tickLine={false}
                        axisLine={false}
                      />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(value: number) => [value, 'Calls']}
                        labelFormatter={(label) => `${label}:00`}
                      />
                      <Bar
                        dataKey="calls"
                        fill="hsl(230, 70%, 55%)"
                        radius={[2, 2, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* Call Status Distribution */}
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base font-medium flex items-center gap-2">
                      <PieChartIcon className="w-4 h-4" />
                      Status Breakdown
                    </CardTitle>
                    <CardDescription>Call outcome distribution</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="h-[180px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusDist}
                        cx="50%"
                        cy="50%"
                        innerRadius={45}
                        outerRadius={70}
                        paddingAngle={3}
                        dataKey="count"
                      >
                        {statusDist.map((entry) => (
                          <Cell
                            key={entry.status}
                            fill={COLORS[entry.status as keyof typeof COLORS]}
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(value: number, _, props) => [
                          `${value} calls (${props.payload.percentage.toFixed(0)}%)`,
                          STATUS_LABELS[props.payload.status] || props.payload.status
                        ]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                {/* Legend */}
                <div className="mt-4 space-y-2">
                  {statusDist.map((item) => (
                    <div key={item.status} className="flex items-center justify-between text-sm">
                      <div className="flex items-center gap-2">
                        <div
                          className="w-3 h-3 rounded-full"
                          style={{ backgroundColor: COLORS[item.status as keyof typeof COLORS] }}
                        />
                        <span className="text-muted-foreground capitalize">
                          {STATUS_LABELS[item.status] || item.status}
                        </span>
                      </div>
                      <span className="font-medium">{item.percentage.toFixed(0)}%</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </section>

        {/* Top Sellers Section */}
        <section>
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="w-5 h-5 text-primary" />
            <h2 className="text-lg font-semibold">Performance Insights</h2>
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Top Services */}
            <Card>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-base font-medium flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-warning" />
                      Top Sellers
                    </CardTitle>
                    <CardDescription>Best performing items</CardDescription>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-4">
                <div className="space-y-3">
                  {topServices.length === 0 && (
                    <p className="text-sm text-muted-foreground text-center py-4">No order data yet</p>
                  )}
                  {topServices.slice(0, 5).map((s, i) => (
                    <div
                      key={s.name}
                      className={cn(
                        "flex items-center gap-3 p-2 rounded-lg transition-colors",
                        i === 0 && "bg-warning/5"
                      )}
                    >
                      <span className={cn(
                        "flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold",
                        i === 0 ? "bg-warning text-warning-foreground" :
                        i === 1 ? "bg-muted text-muted-foreground" :
                        i === 2 ? "bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400" :
                        "bg-muted/50 text-muted-foreground"
                      )}>
                        {i + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium truncate text-sm">{s.name}</p>
                        <p className="text-xs text-muted-foreground">{s.count} sold</p>
                      </div>
                      <span className="font-mono text-sm font-semibold text-primary">
                        {formatCurrency(s.revenue)}
                      </span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </section>
      </div>
    </AppLayout>
  );
}
