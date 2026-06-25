import { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import {
  Phone,
  Clock,
  MessageSquare,
  Loader2,
  Building2,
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
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import AdminLayout from '@/components/layouts/AdminLayout';
import { StatusBadge } from '@/components/StatusBadge';
import { TranscriptModal } from '@/components/TranscriptModal';
import { useAllCalls, useTenants } from '@/hooks/useAdminData';
import { Call } from '@/lib/api';
import { format, formatDistanceToNow } from 'date-fns';
import { cn } from '@/lib/utils';

export default function AdminCalls() {
  const [selectedTenantId, setSelectedTenantId] = useState<string>('all');
  const [selectedCall, setSelectedCall] = useState<Call | null>(null);
  const { data: allCalls, loading: callsLoading } = useAllCalls();
  const { data: tenantList, loading: tenantsLoading } = useTenants();

  const loading = callsLoading || tenantsLoading;

  // Build tenant name lookup map
  const tenantMap = useMemo(() => {
    const map = new Map<string, string>();
    if (tenantList) {
      tenantList.forEach(t => {
        map.set(String(t.id), t.businessName || t.name || `Tenant ${t.id}`);
      });
    }
    return map;
  }, [tenantList]);

  // Filter calls by selected tenant
  const filteredCalls = useMemo(() => {
    if (!allCalls) return [];
    if (selectedTenantId === 'all') return allCalls;
    return allCalls.filter(c => String(c.tenant_id) === selectedTenantId);
  }, [allCalls, selectedTenantId]);

  // Per-tenant call counts for summary
  const tenantCallCounts = useMemo(() => {
    if (!allCalls || !tenantList) return [];
    const counts = new Map<string, number>();
    allCalls.forEach(c => {
      const tid = String(c.tenant_id);
      counts.set(tid, (counts.get(tid) || 0) + 1);
    });
    return tenantList
      .map(t => ({
        id: String(t.id),
        name: t.businessName || t.name || `Tenant ${t.id}`,
        count: counts.get(String(t.id)) || 0,
      }))
      .sort((a, b) => b.count - a.count);
  }, [allCalls, tenantList]);

  const formatDuration = (s?: number) => {
    if (!s) return '--';
    return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
  };

  const getConfidenceColor = (c?: number) => {
    if (!c) return 'text-muted-foreground';
    return c >= 0.85 ? 'text-green-400' : c >= 0.65 ? 'text-yellow-400' : 'text-red-400';
  };

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-64">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
          <span className="ml-3 text-muted-foreground">Loading calls...</span>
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
            <h1 className="text-2xl font-bold text-foreground">Calls</h1>
            <p className="text-muted-foreground">
              {selectedTenantId === 'all'
                ? `${filteredCalls.length} calls across all tenants`
                : `${filteredCalls.length} calls for ${tenantMap.get(selectedTenantId) || 'tenant'}`}
            </p>
          </div>
          <Select value={selectedTenantId} onValueChange={setSelectedTenantId}>
            <SelectTrigger className="w-[250px] bg-secondary border-border text-foreground">
              <SelectValue placeholder="Filter by tenant" />
            </SelectTrigger>
            <SelectContent className="bg-card border-border">
              <SelectItem value="all">All Tenants</SelectItem>
              {tenantCallCounts.map(t => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name} ({t.count})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Per-Tenant Summary Cards */}
        {selectedTenantId === 'all' && tenantCallCounts.length > 0 && (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {tenantCallCounts.map((t, idx) => (
              <motion.div
                key={t.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05 }}
              >
                <Card
                  className={cn(
                    'bg-card border-border cursor-pointer transition-all hover:border-primary/50',
                    selectedTenantId === t.id && 'border-primary'
                  )}
                  onClick={() => setSelectedTenantId(t.id)}
                >
                  <CardContent className="p-4">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                        <Building2 className="w-4 h-4 text-primary" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs text-muted-foreground truncate">{t.name}</p>
                        <p className="text-lg font-bold text-foreground">{t.count}</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
          </div>
        )}

        {/* Calls Table */}
        <Card className="bg-card border-border">
          <CardHeader>
            <CardTitle className="text-foreground">
              {selectedTenantId === 'all' ? 'All Calls' : tenantMap.get(selectedTenantId) || 'Calls'}
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              {selectedTenantId !== 'all' && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-primary p-0 h-auto"
                  onClick={() => setSelectedTenantId('all')}
                >
                  Show all tenants
                </Button>
              )}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {filteredCalls.length > 0 ? (
              <Table>
                <TableHeader>
                  <TableRow className="border-border">
                    {selectedTenantId === 'all' && (
                      <TableHead className="text-muted-foreground">Tenant</TableHead>
                    )}
                    <TableHead className="text-muted-foreground">Customer</TableHead>
                    <TableHead className="text-muted-foreground">Status</TableHead>
                    <TableHead className="text-muted-foreground">Confidence</TableHead>
                    <TableHead className="text-muted-foreground">Duration</TableHead>
                    <TableHead className="text-muted-foreground">Date</TableHead>
                    <TableHead className="text-right text-muted-foreground">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredCalls.map((call) => (
                    <TableRow
                      key={call.id}
                      className="border-border cursor-pointer hover:bg-secondary"
                      onClick={() => setSelectedCall(call)}
                    >
                      {selectedTenantId === 'all' && (
                        <TableCell>
                          <Badge variant="outline" className="border-border text-muted-foreground font-normal">
                            {tenantMap.get(String(call.tenant_id)) || `Tenant ${call.tenant_id}`}
                          </Badge>
                        </TableCell>
                      )}
                      <TableCell>
                        <p className="font-medium text-foreground">{call.customerPhone}</p>
                        {call.customerName && (
                          <p className="text-sm text-muted-foreground">{call.customerName}</p>
                        )}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={call.status} />
                      </TableCell>
                      <TableCell>
                        <span className={cn('font-mono font-medium', getConfidenceColor(call.confidence))}>
                          {call.confidence ? `${(call.confidence * 100).toFixed(0)}%` : '--'}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="flex items-center text-muted-foreground">
                          <Clock className="w-3.5 h-3.5 mr-1" />
                          {formatDuration(call.duration)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <p className="text-sm text-foreground">{format(new Date(call.created_at), 'MMM d, yyyy')}</p>
                        <p className="text-xs text-muted-foreground">
                          {formatDistanceToNow(new Date(call.created_at), { addSuffix: true })}
                        </p>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedCall(call);
                          }}
                          className="gap-1 text-foreground"
                        >
                          <MessageSquare className="w-4 h-4" />
                          Transcript
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <div className="text-center py-12">
                <Phone className="w-12 h-12 text-muted-foreground mx-auto mb-4" />
                <p className="text-muted-foreground">No calls found</p>
                <p className="text-sm text-muted-foreground">
                  {selectedTenantId !== 'all'
                    ? 'This tenant has no calls yet'
                    : 'No calls have been recorded yet'}
                </p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Transcript Modal */}
      <TranscriptModal
        call={selectedCall}
        open={!!selectedCall}
        onClose={() => setSelectedCall(null)}
      />
    </AdminLayout>
  );
}
