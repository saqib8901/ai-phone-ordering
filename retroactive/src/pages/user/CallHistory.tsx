import { useState } from 'react';
import { Search, Phone, Download, Eye, Clock, MessageSquare, ChevronLeft, ChevronRight, AlertCircle } from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import { AppLayout } from '@/components/AppLayout';
import { StatusBadge } from '@/components/StatusBadge';
import { EmptyState } from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Progress } from '@/components/ui/progress';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { toast } from 'sonner';
import { useCallHistory } from '@/hooks/useCallData';
import { Call } from '@/lib/api';
import { cn } from '@/lib/utils';
import { TranscriptModal } from '@/components/TranscriptModal';

type StatusFilter = 'all' | 'completed' | 'failed' | 'escalated' | 'in-progress';

export default function CallHistory() {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [page, setPage] = useState(1);
  const [selectedCall, setSelectedCall] = useState<Call | null>(null);

  const { data: calls, loading, error, totalPages, refetch } = useCallHistory({
    status: statusFilter,
    page,
    limit: 20,
  });

  const filteredCalls = calls?.filter((c) =>
    c.customerPhone.toLowerCase().includes(searchQuery.toLowerCase())
  ) || [];

  const formatDuration = (s?: number) => {
    if (!s) return '--';
    return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
  };

  const formatCurrency = (v: number) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(v);

  const getConfidenceColor = (c?: number) => {
    if (!c) return 'text-muted-foreground';
    return c >= 0.85 ? 'text-success' : c >= 0.65 ? 'text-warning' : 'text-destructive';
  };

  const handleExport = () => {
    if (!calls || calls.length === 0) {
      toast.error('No data to export');
      return;
    }

    const csv = [
      ['Call SID', 'Phone', 'Status', 'Confidence', 'Duration', 'Date'].join(','),
      ...calls.map((c) =>
        [
          c.callSid,
          c.customerPhone,
          c.status,
          c.confidence ? (c.confidence * 100).toFixed(0) + '%' : '',
          formatDuration(c.duration),
          format(new Date(c.created_at), 'yyyy-MM-dd HH:mm'),
        ].join(',')
      ),
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `call-history-${format(new Date(), 'yyyy-MM-dd')}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    toast.success('Export downloaded');
  };

  const handleFilterChange = (newStatus: StatusFilter) => {
    setStatusFilter(newStatus);
    setPage(1);
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold">Calls</h1>
            <p className="text-muted-foreground mt-1">View all AI-handled calls</p>
          </div>
          <Button variant="outline" onClick={handleExport}>
            <Download className="w-4 h-4 mr-2" />
            Export CSV
          </Button>
        </div>

        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              placeholder="Search by phone..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10"
            />
          </div>
          <div className="flex gap-2 flex-wrap">
            {(['all', 'completed', 'failed', 'escalated', 'in-progress'] as StatusFilter[]).map((s) => (
              <Button
                key={s}
                variant={statusFilter === s ? 'default' : 'outline'}
                size="sm"
                onClick={() => handleFilterChange(s)}
                className={cn(statusFilter === s && 'gradient-primary')}
              >
                {s === 'all' ? 'All' : s.charAt(0).toUpperCase() + s.slice(1)}
              </Button>
            ))}
          </div>
        </div>

        {error && (
          <Card className="border-destructive/50 bg-destructive/5">
            <CardContent className="p-4 flex items-center gap-3">
              <AlertCircle className="w-5 h-5 text-destructive flex-shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-medium text-destructive">Failed to load calls</p>
                <p className="text-xs text-muted-foreground">{error.message}</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => refetch()}>Retry</Button>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardContent className="p-0">
            {loading ? (
              <div className="p-6 space-y-4">
                {[1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="flex items-center gap-4">
                    <Skeleton className="h-12 w-full" />
                  </div>
                ))}
              </div>
            ) : filteredCalls.length === 0 ? (
              <EmptyState
                icon={<Phone className="w-8 h-8 text-muted-foreground" />}
                title="No calls found"
                description="Try adjusting your filters"
                className="py-16"
              />
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Customer</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="hidden md:table-cell">Confidence</TableHead>
                      <TableHead className="hidden sm:table-cell">Duration</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCalls.map((c) => (
                      <TableRow
                        key={c.id}
                        className="cursor-pointer hover:bg-muted/50"
                        onClick={() => setSelectedCall(c)}
                      >
                        <TableCell>
                          <p className="font-medium">{c.customerPhone}</p>
                          {c.customerName && (
                            <p className="text-sm text-muted-foreground">{c.customerName}</p>
                          )}
                        </TableCell>
                        <TableCell>
                          <StatusBadge status={c.status} />
                        </TableCell>
                        <TableCell className="hidden md:table-cell">
                          {c.confidence ? (
                            <div className="flex items-center gap-2 min-w-[100px]">
                              <Progress
                                value={c.confidence * 100}
                                className={cn(
                                  'h-2 w-16',
                                  c.confidence >= 0.85 ? '[&>div]:bg-green-500' :
                                  c.confidence >= 0.65 ? '[&>div]:bg-yellow-500' :
                                  '[&>div]:bg-red-500'
                                )}
                              />
                              <span className={cn('font-mono text-xs font-medium', getConfidenceColor(c.confidence))}>
                                {(c.confidence * 100).toFixed(0)}%
                              </span>
                            </div>
                          ) : (
                            <span className="text-muted-foreground text-sm">--</span>
                          )}
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                          <span className="flex items-center text-muted-foreground">
                            <Clock className="w-3.5 h-3.5 mr-1" />
                            {formatDuration(c.duration)}
                          </span>
                        </TableCell>
                        <TableCell>
                          <p className="text-sm">{(() => { try { return format(new Date(c.created_at), 'MMM d, yyyy'); } catch { return '--'; } })()}</p>
                          <p className="text-xs text-muted-foreground">
                            {(() => { try { return formatDistanceToNow(new Date(c.created_at), { addSuffix: true }); } catch { return ''; } })()}
                          </p>
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedCall(c);
                            }}
                            className="gap-1"
                          >
                            <MessageSquare className="w-4 h-4" />
                            <span className="hidden sm:inline">Transcript</span>
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page === 1}
            >
              <ChevronLeft className="w-4 h-4" />
            </Button>
            <span className="text-sm text-muted-foreground">
              Page {page} of {totalPages}
            </span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={page === totalPages}
            >
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        )}
      </div>

      {/* Transcript Modal */}
      <TranscriptModal
        call={selectedCall}
        open={!!selectedCall}
        onClose={() => setSelectedCall(null)}
      />
    </AppLayout>
  );
}
