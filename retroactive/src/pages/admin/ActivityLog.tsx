import { useState, useMemo, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  FileText,
  Search,
  Download,
  RefreshCw,
  Activity,
  CheckCircle,
  XCircle,
  UserCheck,
  Settings,
  Phone,
  ShoppingCart,
  LogIn,
  LogOut,
  Loader2,
} from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ScrollArea } from '@/components/ui/scroll-area';
import AdminLayout from '@/components/layouts/AdminLayout';
import { useActivityLogs, useTenants } from '@/hooks/useAdminData';
import { format } from 'date-fns';
import { toast } from 'sonner';

const actionTypeIcons: Record<string, any> = {
  create: CheckCircle,
  update: Settings,
  delete: XCircle,
  login: LogIn,
  logout: LogOut,
  impersonate: UserCheck,
  settings: Settings,
  call: Phone,
  order: ShoppingCart,
  signup: LogIn,
  tenant: Activity,
  user: UserCheck,
};

const actionTypeColors: Record<string, string> = {
  create: 'text-green-400 bg-green-500/10',
  update: 'text-orange-400 bg-orange-500/10',
  delete: 'text-red-400 bg-red-500/10',
  login: 'text-amber-500 bg-amber-500/10',
  logout: 'text-gray-400 bg-gray-500/10',
  impersonate: 'text-orange-400 bg-orange-500/10',
  settings: 'text-orange-400 bg-orange-500/10',
  call: 'text-yellow-500 bg-yellow-500/10',
  order: 'text-emerald-400 bg-emerald-500/10',
  signup: 'text-green-400 bg-green-500/10',
  tenant: 'text-amber-500 bg-amber-500/10',
  user: 'text-orange-400 bg-orange-500/10',
};

function deriveActionType(log: { action: string; resource_type?: string }): string {
  const rt = log.resource_type?.toLowerCase() || '';
  const action = log.action?.toLowerCase() || '';

  if (rt === 'call' || action.includes('call')) return 'call';
  if (rt === 'order' || action.includes('order')) return 'order';
  if (rt === 'tenant' || action.includes('tenant')) return 'tenant';
  if (rt === 'user' || action.includes('user')) return 'user';
  if (action.includes('login') || action.includes('logged in')) return 'login';
  if (action.includes('logout') || action.includes('logged out')) return 'logout';
  if (action.includes('signup') || action.includes('registered') || action.includes('signed up')) return 'signup';
  if (action.includes('impersonat')) return 'impersonate';
  if (action.includes('setting') || action.includes('config')) return 'settings';
  if (action.includes('delet') || action.includes('remov')) return 'delete';
  if (action.includes('creat') || action.includes('add')) return 'create';
  if (action.includes('updat') || action.includes('chang') || action.includes('modif')) return 'update';
  return 'update';
}

export default function ActivityLog() {
  const [searchQuery, setSearchQuery] = useState('');
  const [tenantFilter, setTenantFilter] = useState<string>('all');
  const [actionTypeFilter, setActionTypeFilter] = useState<string>('all');
  const [autoRefresh, setAutoRefresh] = useState(false);

  const { data: logs, loading: logsLoading, refetch } = useActivityLogs(
    tenantFilter !== 'all' ? tenantFilter : undefined
  );
  const { data: tenantList, loading: tenantsLoading } = useTenants();

  const loading = logsLoading || tenantsLoading;

  useEffect(() => {
    if (!autoRefresh) return;
    const interval = setInterval(() => { refetch(); }, 10000);
    return () => clearInterval(interval);
  }, [autoRefresh, refetch]);

  const filteredLogs = useMemo(() => {
    if (!logs) return [];
    let result = [...logs];

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (log) =>
          log.action?.toLowerCase().includes(query) ||
          log.details?.toLowerCase().includes(query) ||
          log.tenant_name?.toLowerCase().includes(query) ||
          log.user_name?.toLowerCase().includes(query) ||
          log.user_email?.toLowerCase().includes(query)
      );
    }

    if (actionTypeFilter !== 'all') {
      result = result.filter((log) => deriveActionType(log) === actionTypeFilter);
    }

    return result.sort((a, b) => {
      const dateA = typeof a.created_at === 'number' ? a.created_at : new Date(a.created_at).getTime();
      const dateB = typeof b.created_at === 'number' ? b.created_at : new Date(b.created_at).getTime();
      return dateB - dateA;
    });
  }, [logs, searchQuery, actionTypeFilter]);

  const handleExport = (fmt: 'csv' | 'json') => {
    toast.success(`Exporting logs as ${fmt.toUpperCase()}...`);
  };

  const handleRefresh = () => {
    refetch();
    toast.success('Logs refreshed');
  };

  const getActionIcon = (actionType: string) => {
    return actionTypeIcons[actionType] || Activity;
  };

  const statsData = useMemo(() => {
    if (!logs) return { total: 0, admin: 0, tenant: 0, today: 0 };
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    return {
      total: logs.length,
      admin: logs.filter(l => l.user_name || l.user_email).length,
      tenant: logs.filter(l => l.tenant_id && !l.user_name).length,
      today: logs.filter(l => {
        const ts = typeof l.created_at === 'number'
          ? (l.created_at < 10000000000 ? l.created_at * 1000 : l.created_at)
          : new Date(l.created_at).getTime();
        return ts >= todayStart;
      }).length,
    };
  }, [logs]);

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-64">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <span className="ml-3 text-muted-foreground">Loading activity logs...</span>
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
            <h1 className="text-2xl font-bold text-foreground">Activity Log</h1>
            <p className="text-muted-foreground">
              Real-time activity stream across the platform
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <Switch checked={autoRefresh} onCheckedChange={setAutoRefresh} id="auto-refresh" />
              <Label htmlFor="auto-refresh" className="text-sm text-muted-foreground">
                Auto-refresh
              </Label>
            </div>
            <Button
              variant="outline"
              onClick={handleRefresh}
              className="border-border text-foreground"
            >
              <RefreshCw className="w-4 h-4 mr-2" />
              Refresh
            </Button>
            <Select onValueChange={(v) => handleExport(v as 'csv' | 'json')}>
              <SelectTrigger className="w-[120px] bg-secondary border-border text-foreground">
                <Download className="w-4 h-4 mr-2" />
                <SelectValue placeholder="Export" />
              </SelectTrigger>
              <SelectContent className="bg-card border-border">
                <SelectItem value="csv">Export CSV</SelectItem>
                <SelectItem value="json">Export JSON</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Filters */}
        <Card className="bg-card border-border">
          <CardContent className="p-4">
            <div className="flex flex-col md:flex-row gap-4">
              <div className="flex-1">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Search logs..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 bg-secondary border-border text-foreground"
                  />
                </div>
              </div>
              <Select value={tenantFilter} onValueChange={setTenantFilter}>
                <SelectTrigger className="w-full md:w-[180px] bg-secondary border-border text-foreground">
                  <SelectValue placeholder="Tenant" />
                </SelectTrigger>
                <SelectContent className="bg-card border-border">
                  <SelectItem value="all">All Tenants</SelectItem>
                  {tenantList?.map((t) => (
                    <SelectItem key={t.id} value={String(t.id)}>
                      {t.businessName || t.name || `Tenant ${t.id}`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={actionTypeFilter} onValueChange={setActionTypeFilter}>
                <SelectTrigger className="w-full md:w-[150px] bg-secondary border-border text-foreground">
                  <SelectValue placeholder="Action Type" />
                </SelectTrigger>
                <SelectContent className="bg-card border-border">
                  <SelectItem value="all">All Actions</SelectItem>
                  <SelectItem value="create">Create</SelectItem>
                  <SelectItem value="update">Update</SelectItem>
                  <SelectItem value="delete">Delete</SelectItem>
                  <SelectItem value="login">Login</SelectItem>
                  <SelectItem value="logout">Logout</SelectItem>
                  <SelectItem value="signup">Signup</SelectItem>
                  <SelectItem value="settings">Settings</SelectItem>
                  <SelectItem value="call">Call</SelectItem>
                  <SelectItem value="order">Order</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Stats */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { label: 'Total Logs', value: statsData.total, color: 'from-primary to-primary' },
            { label: 'With User', value: statsData.admin, color: 'from-info to-info' },
            { label: 'Tenant Activity', value: statsData.tenant, color: 'from-success to-success' },
            { label: 'Today', value: statsData.today, color: 'from-orange-500 to-amber-500' },
          ].map((stat, idx) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.1 }}
            >
              <Card className="bg-card border-border">
                <CardContent className="p-4">
                  <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${stat.color} flex items-center justify-center`}>
                      <FileText className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">{stat.label}</p>
                      <p className="text-xl font-bold text-foreground">{stat.value}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        {/* Activity Stream */}
        <Card className="bg-card border-border">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-foreground">
                Activity Stream
                <Badge variant="outline" className="ml-2 border-border">
                  {filteredLogs.length} entries
                </Badge>
              </CardTitle>
              {autoRefresh && (
                <Badge className="bg-green-500/20 text-green-400 border-green-500/30">
                  <span className="w-2 h-2 rounded-full bg-green-400 mr-2 animate-pulse" />
                  Live
                </Badge>
              )}
            </div>
          </CardHeader>
          <CardContent>
            <ScrollArea className="h-[500px]">
              <div className="space-y-3">
                {filteredLogs.map((log, idx) => {
                  const actionType = deriveActionType(log);
                  const Icon = getActionIcon(actionType);
                  const colorClass = actionTypeColors[actionType] || 'text-gray-400 bg-gray-500/10';

                  const ts = typeof log.created_at === 'number'
                    ? (log.created_at < 10000000000 ? log.created_at * 1000 : log.created_at)
                    : new Date(log.created_at).getTime();
                  const dateStr = format(new Date(ts), 'MMM dd, HH:mm');

                  return (
                    <motion.div
                      key={log.id || idx}
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: Math.min(idx * 0.02, 0.5) }}
                      className="flex items-start gap-4 p-4 rounded-lg bg-secondary hover:bg-secondary/80 transition-colors"
                    >
                      <div className={`w-10 h-10 rounded-lg ${colorClass} flex items-center justify-center flex-shrink-0`}>
                        <Icon className="w-5 h-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-4">
                          <div>
                            <p className="font-medium text-foreground">{log.action}</p>
                            {log.details && (
                              <p className="text-sm text-muted-foreground mt-0.5">{log.details}</p>
                            )}
                            <div className="flex flex-wrap items-center gap-2 mt-2">
                              {log.tenant_name && (
                                <Badge variant="outline" className="border-border text-xs">
                                  {log.tenant_name}
                                </Badge>
                              )}
                              {(log.user_name || log.user_email) && (
                                <Badge className="bg-amber-500/20 text-amber-500 text-xs">
                                  {log.user_name || log.user_email}
                                </Badge>
                              )}
                              <Badge variant="outline" className="border-border text-xs capitalize">
                                {actionType}
                              </Badge>
                            </div>
                          </div>
                          <div className="text-right flex-shrink-0">
                            <p className="text-sm text-muted-foreground">
                              {dateStr}
                            </p>
                            {log.ip_address && (
                              <p className="text-xs text-muted-foreground font-mono mt-1">
                                {log.ip_address}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}

                {filteredLogs.length === 0 && (
                  <div className="text-center py-12">
                    <FileText className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                    <p className="text-muted-foreground">No activity logs found</p>
                  </div>
                )}
              </div>
            </ScrollArea>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
