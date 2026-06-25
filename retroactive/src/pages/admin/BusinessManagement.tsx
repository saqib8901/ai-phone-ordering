import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, MoreHorizontal, Eye, Settings2, Loader2, CheckCircle, Clock, XCircle } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import AdminLayout from '@/components/layouts/AdminLayout';
import { useTenants } from '@/hooks/useAdminData';

const businessTypeLabels: Record<string, string> = {
  restaurant: 'Restaurant',
  barbershop: 'Barbershop',
  salon: 'Salon',
  hvac: 'HVAC',
  plumber: 'Plumber',
  'auto-repair': 'Auto Repair',
  cleaning: 'Cleaning',
  dental: 'Dental',
  medical: 'Medical',
  automotive: 'Automotive',
  retail: 'Retail',
  other: 'Other',
};

export default function BusinessManagement() {
  const navigate = useNavigate();
  const { data: tenantsData, loading, error } = useTenants();
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = useMemo(() => {
    if (!tenantsData) return [];
    if (!searchQuery) return tenantsData;
    const q = searchQuery.toLowerCase();
    return tenantsData.filter(
      (t) =>
        (t.businessName || t.name || '').toLowerCase().includes(q) ||
        (t.businessType || '').toLowerCase().includes(q) ||
        (t.email || '').toLowerCase().includes(q)
    );
  }, [tenantsData, searchQuery]);

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case 'pending':
        return <Badge className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30"><Clock className="w-3 h-3 mr-1" />Pending</Badge>;
      case 'suspended':
        return <Badge className="bg-red-500/20 text-red-400 border-red-500/30"><XCircle className="w-3 h-3 mr-1" />Suspended</Badge>;
      default:
        return <Badge className="bg-green-500/20 text-green-400 border-green-500/30"><CheckCircle className="w-3 h-3 mr-1" />Active</Badge>;
    }
  };

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-[60vh]">
          <Loader2 className="w-8 h-8 animate-spin text-primary" />
        </div>
      </AdminLayout>
    );
  }

  if (error) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-[60vh]">
          <p className="text-red-400">Failed to load businesses: {error.message}</p>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Businesses</h1>
          <p className="text-muted-foreground mt-1">Manage all registered businesses</p>
        </div>

        <Card className="bg-card border-border">
          <CardHeader>
            <div className="flex flex-col sm:flex-row gap-4 sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-foreground">All Businesses</CardTitle>
                <CardDescription className="text-muted-foreground">
                  {filtered.length} of {tenantsData?.length || 0} businesses
                </CardDescription>
              </div>
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                <Input
                  placeholder="Search by name or type..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-10 bg-secondary border-border text-foreground"
                />
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {filtered.length === 0 ? (
                <div className="text-center py-12 text-muted-foreground">
                  {searchQuery ? 'No businesses match your search' : 'No businesses registered yet'}
                </div>
              ) : (
                filtered.map((biz) => (
                  <div
                    key={biz.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between p-4 rounded-lg border border-border hover:bg-secondary transition-colors gap-4"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-white font-bold flex-shrink-0">
                        {(biz.businessName || biz.name || '?').charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-medium text-foreground">
                            {biz.businessName || biz.name || `Tenant ${biz.id}`}
                          </span>
                          {getStatusBadge(biz.status)}
                        </div>
                        <p className="text-sm text-muted-foreground">
                          {businessTypeLabels[biz.businessType || ''] || biz.businessType || 'Other'}
                          {biz.email ? ` • ${biz.email}` : ''}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-4 ml-auto">
                      <div className="text-right">
                        <p className="text-sm font-mono text-foreground">
                          {biz.twilioPhoneNumber || biz.phoneNumber || biz.phone || '—'}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {biz.agentTemplate || biz.agentTemplateKey || 'No agent'}
                        </p>
                      </div>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" className="text-muted-foreground">
                            <MoreHorizontal className="w-4 h-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="bg-card border-border">
                          <DropdownMenuItem
                            className="cursor-pointer text-foreground"
                            onClick={() => navigate(`/admin/tenants/${biz.id}`)}
                          >
                            <Eye className="w-4 h-4 mr-2" />
                            View Details
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="cursor-pointer text-foreground"
                            onClick={() => navigate(`/admin/tenants/${biz.id}/edit`)}
                          >
                            <Settings2 className="w-4 h-4 mr-2" />
                            Configure
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
