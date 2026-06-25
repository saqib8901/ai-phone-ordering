import { useState, useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Building2,
  Search,
  Plus,
  Download,
  MoreHorizontal,
  Eye,
  Edit,
  UserCheck,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown,
  Loader2,
  CheckCircle,
  Clock,
  XCircle,
  Trash2,
  Settings2,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import AdminLayout from '@/components/layouts/AdminLayout';
import { useTenants } from '@/hooks/useAdminData';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { Tenant, tenants as tenantsApi } from '@/lib/api';

type SortField = 'name' | 'businessType';
type SortDirection = 'asc' | 'desc';

const businessTypeLabels: Record<string, string> = {
  restaurant: 'Restaurant',
  barbershop: 'Barbershop',
  salon: 'Salon',
  hvac: 'HVAC',
  plumber: 'Plumber',
  'auto-repair': 'Auto Repair',
  cleaning: 'Cleaning',
  other: 'Other',
};

export default function TenantsManagement() {
  const navigate = useNavigate();
  const { data: tenantsData, loading, error } = useTenants();

  const [searchQuery, setSearchQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedTenants, setSelectedTenants] = useState<string[]>([]);
  const [sortField, setSortField] = useState<SortField>('name');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(10);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [deletingTenant, setDeletingTenant] = useState<Tenant | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const filteredTenants = useMemo(() => {
    if (!tenantsData) return [];
    
    let result = [...tenantsData];

    // Search filter
    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      result = result.filter(
        (t) =>
          (t.name || t.businessName || '').toLowerCase().includes(query) ||
          (t.phone || t.phoneNumber || '').includes(query) ||
          (t.email || '').toLowerCase().includes(query)
      );
    }

    // Type filter
    if (typeFilter !== 'all') {
      result = result.filter((t) => t.businessType === typeFilter);
    }

    // Status filter
    if (statusFilter !== 'all') {
      result = result.filter((t) => (t.status || 'active') === statusFilter);
    }

    // Sort
    result.sort((a, b) => {
      let comparison = 0;
      const aName = a.name || a.businessName || '';
      const bName = b.name || b.businessName || '';
      switch (sortField) {
        case 'name':
          comparison = aName.localeCompare(bName);
          break;
        case 'businessType':
          comparison = (a.businessType || '').localeCompare(b.businessType || '');
          break;
      }
      return sortDirection === 'asc' ? comparison : -comparison;
    });

    return result;
  }, [tenantsData, searchQuery, typeFilter, statusFilter, sortField, sortDirection]);

  const paginatedTenants = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredTenants.slice(start, start + pageSize);
  }, [filteredTenants, currentPage, pageSize]);

  const totalPages = Math.ceil(filteredTenants.length / pageSize);

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedTenants(paginatedTenants.map((t) => t.id));
    } else {
      setSelectedTenants([]);
    }
  };

  const handleSelectTenant = (tenantId: string, checked: boolean) => {
    if (checked) {
      setSelectedTenants([...selectedTenants, tenantId]);
    } else {
      setSelectedTenants(selectedTenants.filter((id) => id !== tenantId));
    }
  };

  const handleImpersonate = (tenant: Tenant) => {
    toast.success(`Impersonating ${tenant.name || tenant.businessName}. Opening in new tab...`);
  };

  const handleApproveTenant = async (tenant: Tenant) => {
    setApprovingId(tenant.id);
    try {
      await tenantsApi.approve(tenant.id);
      toast.success(`${tenant.name || tenant.businessName} has been approved!`);
      window.location.reload();
    } catch (error: any) {
      toast.error(error.message || 'Failed to approve tenant');
    } finally {
      setApprovingId(null);
    }
  };

  const handleDeleteTenant = async () => {
    if (!deletingTenant) return;
    setIsDeleting(true);
    try {
      await tenantsApi.delete(deletingTenant.id);
      toast.success(`${deletingTenant.name || deletingTenant.businessName} deleted successfully. All API usage has been revoked.`);
      setDeletingTenant(null);
      window.location.reload();
    } catch (error: any) {
      toast.error(error.message || 'Failed to delete tenant');
    } finally {
      setIsDeleting(false);
    }
  };

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case 'pending':
        return (
          <Badge className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30">
            <Clock className="w-3 h-3 mr-1" />
            Pending
          </Badge>
        );
      case 'suspended':
        return (
          <Badge className="bg-red-500/20 text-red-400 border-red-500/30">
            <XCircle className="w-3 h-3 mr-1" />
            Suspended
          </Badge>
        );
      case 'active':
      default:
        return (
          <Badge className="bg-green-500/20 text-green-400 border-green-500/30">
            <CheckCircle className="w-3 h-3 mr-1" />
            Active
          </Badge>
        );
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
          <p className="text-red-400">Failed to load tenants: {error.message}</p>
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
            <h1 className="text-2xl font-bold text-foreground">
              Tenants Management
            </h1>
            <p className="text-muted-foreground">
              Manage all businesses on the platform ({filteredTenants.length} total)
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              className="border-border text-foreground"
              onClick={() => {
                if (!tenantsData || tenantsData.length === 0) {
                  toast.error('No tenant data to export');
                  return;
                }
                const headers = ['ID', 'Business Name', 'Type', 'Email', 'Phone', 'Status', 'Created At'];
                const rows = tenantsData.map(t => [
                  t.id,
                  t.businessName || t.name || '',
                  t.businessType || '',
                  t.email || '',
                  t.phone || t.phoneNumber || t.twilioPhoneNumber || '',
                  t.status || 'active',
                  t.createdAt ? new Date(t.createdAt).toLocaleDateString() : '',
                ]);
                const csv = [headers, ...rows].map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
                const blob = new Blob([csv], { type: 'text/csv' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = `tenants-${new Date().toISOString().slice(0, 10)}.csv`;
                a.click();
                URL.revokeObjectURL(url);
                toast.success(`Exported ${tenantsData.length} tenants`);
              }}
            >
              <Download className="w-4 h-4 mr-2" />
              Export CSV
            </Button>
            <Button
              asChild
              className="bg-primary hover:bg-primary/90"
            >
              <Link to="/admin/tenants/new">
                <Plus className="w-4 h-4 mr-2" />
                Create Tenant
              </Link>
            </Button>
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
                    placeholder="Search by name or phone..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9 bg-secondary border-border text-foreground"
                  />
                </div>
              </div>
              <Select value={typeFilter} onValueChange={setTypeFilter}>
                <SelectTrigger className="w-full md:w-[150px] bg-secondary border-border text-foreground">
                  <SelectValue placeholder="Type" />
                </SelectTrigger>
                <SelectContent className="bg-card border-border">
                  <SelectItem value="all">All Types</SelectItem>
                  {Object.entries(businessTypeLabels).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full md:w-[150px] bg-secondary border-border text-foreground">
                  <SelectValue placeholder="Status" />
                </SelectTrigger>
                <SelectContent className="bg-card border-border">
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="pending">Pending Approval</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="suspended">Suspended</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </CardContent>
        </Card>

        {/* Table */}
        <Card className="bg-card border-border">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="w-12">
                      <Checkbox
                        checked={
                          paginatedTenants.length > 0 &&
                          selectedTenants.length === paginatedTenants.length
                        }
                        onCheckedChange={handleSelectAll}
                      />
                    </TableHead>
                    <TableHead
                      className="cursor-pointer text-muted-foreground"
                      onClick={() => handleSort('name')}
                    >
                      <div className="flex items-center gap-1">
                        Business Name
                        <ArrowUpDown className="w-4 h-4" />
                      </div>
                    </TableHead>
                    <TableHead
                      className="cursor-pointer text-muted-foreground"
                      onClick={() => handleSort('businessType')}
                    >
                      <div className="flex items-center gap-1">
                        Type
                        <ArrowUpDown className="w-4 h-4" />
                      </div>
                    </TableHead>
                    <TableHead className="text-muted-foreground">Phone</TableHead>
                    <TableHead className="text-muted-foreground">Status</TableHead>
                    <TableHead className="text-muted-foreground">Created</TableHead>
                    <TableHead className="w-12"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedTenants.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                        No tenants found
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedTenants.map((tenant) => (
                      <TableRow
                        key={tenant.id}
                        className="border-border hover:bg-secondary"
                      >
                        <TableCell>
                          <Checkbox
                            checked={selectedTenants.includes(tenant.id)}
                            onCheckedChange={(checked) =>
                              handleSelectTenant(tenant.id, checked as boolean)
                            }
                          />
                        </TableCell>
                        <TableCell>
                          <div>
                            <p className="font-medium text-foreground">
                              {tenant.name || tenant.businessName || 'Unnamed Tenant'}
                            </p>
                            <p className="text-sm text-muted-foreground">
                              {tenant.email || `ID: ${tenant.id}`}
                            </p>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="border-border text-muted-foreground">
                            {businessTypeLabels[tenant.businessType || ''] || tenant.businessType || 'Other'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-foreground">
                          {tenant.twilioPhoneNumber || tenant.phone || tenant.phoneNumber || '-'}
                        </TableCell>
                        <TableCell>
                          {getStatusBadge(tenant.status)}
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm">
                          {tenant.createdAt ? format(new Date(tenant.createdAt), 'MMM dd, yyyy') : '-'}
                        </TableCell>
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="text-muted-foreground">
                                <MoreHorizontal className="w-4 h-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                              align="end"
                              className="bg-card border-border"
                            >
                              <DropdownMenuLabel className="text-foreground">
                                Actions
                              </DropdownMenuLabel>
                              <DropdownMenuSeparator className="bg-border" />
                              <DropdownMenuItem
                                className="cursor-pointer text-foreground"
                                onClick={() => navigate(`/admin/tenants/${tenant.id}`)}
                              >
                                <Eye className="w-4 h-4 mr-2" />
                                View Details
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="cursor-pointer text-foreground"
                                onClick={() => navigate(`/admin/tenants/${tenant.id}/edit`)}
                              >
                                <Edit className="w-4 h-4 mr-2" />
                                Edit
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="cursor-pointer text-foreground"
                                onClick={() => navigate(`/admin/tenants/${tenant.id}/crm`)}
                              >
                                <Settings2 className="w-4 h-4 mr-2" />
                                Configure CRM
                              </DropdownMenuItem>
                              <DropdownMenuItem
                                className="cursor-pointer text-foreground"
                                onClick={() => handleImpersonate(tenant)}
                              >
                                <UserCheck className="w-4 h-4 mr-2" />
                                Impersonate
                              </DropdownMenuItem>
                              {tenant.status === 'pending' && (
                                <DropdownMenuItem
                                  className="cursor-pointer text-green-400"
                                  onClick={() => handleApproveTenant(tenant)}
                                  disabled={approvingId === tenant.id}
                                >
                                  <CheckCircle className="w-4 h-4 mr-2" />
                                  {approvingId === tenant.id ? 'Approving...' : 'Approve Tenant'}
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuSeparator className="bg-border" />
                              <DropdownMenuItem
                                className="cursor-pointer text-red-400 focus:text-red-400 focus:bg-red-500/10"
                                onClick={() => setDeletingTenant(tenant)}
                              >
                                <Trash2 className="w-4 h-4 mr-2" />
                                Delete Tenant
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between p-4 border-t border-border">
                <p className="text-sm text-muted-foreground">
                  Showing {(currentPage - 1) * pageSize + 1} to{' '}
                  {Math.min(currentPage * pageSize, filteredTenants.length)} of{' '}
                  {filteredTenants.length} tenants
                </p>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="icon"
                    className="border-border"
                    onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                    disabled={currentPage === 1}
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </Button>
                  <span className="text-sm text-foreground">
                    Page {currentPage} of {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="icon"
                    className="border-border"
                    onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                    disabled={currentPage === totalPages}
                  >
                    <ChevronRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deletingTenant} onOpenChange={(open) => !open && setDeletingTenant(null)}>
        <AlertDialogContent className="bg-card border-border">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-foreground">Delete Tenant</AlertDialogTitle>
            <AlertDialogDescription className="text-muted-foreground">
              Are you sure you want to delete <span className="font-semibold">{deletingTenant?.name || deletingTenant?.businessName}</span>? 
              This will permanently remove all their data and revoke all API access. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel 
              className="border-border text-foreground"
              onClick={() => setDeletingTenant(null)}
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction 
              onClick={handleDeleteTenant} 
              className="bg-red-500 hover:bg-red-600"
              disabled={isDeleting}
            >
              {isDeleting ? 'Deleting...' : 'Delete Tenant'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
