import { useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Building2,
  Phone,
  DollarSign,
  TrendingUp,
  Calendar,
  Edit,
  Power,
  Trash2,
  UserCheck,
  ArrowLeft,
  Activity,
  Settings,
  Users,
  CreditCard,
  FileText,
  Clock,
  CheckCircle,
  MapPin,
  Mail,
  MessageSquare,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import AdminLayout from '@/components/layouts/AdminLayout';
import { StatusBadge } from '@/components/StatusBadge';
import { TranscriptModal } from '@/components/TranscriptModal';
import { TenantTwilioSettings } from '@/components/admin/TenantTwilioSettings';
import { TenantSettingsPanel } from '@/components/admin/TenantSettingsPanel';
import { useTenant, useTenantCalls } from '@/hooks/useAdminData';
import { tenants as tenantsApi, Call } from '@/lib/api';
import { format, formatDistanceToNow } from 'date-fns';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export default function TenantDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: tenant, loading: tenantLoading, refetch: refetchTenant } = useTenant(id || '');
  const { data: tenantCalls, loading: callsLoading } = useTenantCalls(id || '');
  const [selectedCall, setSelectedCall] = useState<Call | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  if (tenantLoading) {
    return (
      <AdminLayout>
        <div className="space-y-6">
          <Skeleton className="h-12 w-64" />
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <Skeleton key={i} className="h-24" />
            ))}
          </div>
          <Skeleton className="h-96" />
        </div>
      </AdminLayout>
    );
  }

  if (!tenant) {
    return (
      <AdminLayout>
        <div className="flex flex-col items-center justify-center h-[60vh]">
          <Building2 className="w-16 h-16 text-muted-foreground mb-4" />
          <h2 className="text-xl font-semibold text-foreground">Tenant Not Found</h2>
          <p className="text-muted-foreground mb-4">The tenant you're looking for doesn't exist.</p>
          <Button asChild>
            <Link to="/admin/tenants">Back to Tenants</Link>
          </Button>
        </div>
      </AdminLayout>
    );
  }

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case 'active':
        return <Badge className="bg-green-500/20 text-green-400 border-green-500/30">Active</Badge>;
      case 'pending':
        return <Badge className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30">Pending</Badge>;
      case 'suspended':
        return <Badge className="bg-red-500/20 text-red-400 border-red-500/30">Suspended</Badge>;
      default:
        return <Badge className="bg-gray-500/20 text-gray-400 border-gray-500/30">Unknown</Badge>;
    }
  };

  const handleImpersonate = () => {
    toast.success(`Impersonating ${tenant.businessName || tenant.name}. Opening user dashboard...`);
  };

  const handleToggleStatus = async () => {
    try {
      const newStatus = tenant.status === 'active' ? 'suspended' : 'active';
      await tenantsApi.updateStatus(id!, newStatus);
      toast.success(`${tenant.businessName || tenant.name} ${newStatus === 'active' ? 'activated' : 'suspended'} successfully`);
      refetchTenant();
    } catch (error) {
      toast.error('Failed to update tenant status');
    }
  };


  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      await tenantsApi.delete(id!);
      toast.success(`${tenant.businessName || tenant.name} deleted successfully. All API usage has been revoked.`);
      navigate('/admin/tenants');
    } catch (error: any) {
      toast.error(error.message || 'Failed to delete tenant');
    } finally {
      setIsDeleting(false);
    }
  };

  const formatDuration = (s?: number) => {
    if (!s) return '--';
    return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, '0')}`;
  };

  const getConfidenceColor = (c?: number) => {
    if (!c) return 'text-muted-foreground';
    return c >= 0.85 ? 'text-green-400' : c >= 0.65 ? 'text-yellow-400' : 'text-red-400';
  };

  // Calculate stats from calls
  const totalCalls = tenantCalls?.length || 0;
  const completedCalls = tenantCalls?.filter(c => c.status === 'completed').length || 0;
  const totalRevenue = tenantCalls?.reduce((sum, c) => sum + (c.extracted_order?.total || 0), 0) || 0;
  const successRate = totalCalls > 0 ? (completedCalls / totalCalls) * 100 : 0;
  const avgConfidence = tenantCalls?.length 
    ? tenantCalls.reduce((sum, c) => sum + (c.confidence || 0), 0) / tenantCalls.length 
    : 0;

  const createdDate = tenant.createdAt 
    ? new Date(typeof tenant.createdAt === 'number' ? tenant.createdAt : tenant.createdAt)
    : new Date();

  const stats = [
    { label: 'Total Calls', value: totalCalls.toLocaleString(), icon: Phone, color: 'from-primary to-primary' },
    { label: 'Total Revenue', value: `$${totalRevenue.toFixed(2)}`, icon: DollarSign, color: 'from-success to-success' },
    { label: 'Success Rate', value: `${successRate.toFixed(1)}%`, icon: TrendingUp, color: 'from-info to-info' },
    { label: 'Avg Confidence', value: `${(avgConfidence * 100).toFixed(0)}%`, icon: Activity, color: 'from-orange-500 to-amber-500' },
    { label: 'Account Age', value: `${Math.floor((Date.now() - createdDate.getTime()) / (1000 * 60 * 60 * 24))} days`, icon: Calendar, color: 'from-pink-500 to-rose-500' },
  ];

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate('/admin/tenants')}
              className="text-muted-foreground"
            >
              <ArrowLeft className="w-5 h-5" />
            </Button>
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-bold text-foreground">{tenant.businessName || tenant.name}</h1>
                {getStatusBadge(tenant.status)}
              </div>
              <p className="text-muted-foreground">
                {tenant.businessType} • Created {format(createdDate, 'MMM dd, yyyy')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              onClick={handleImpersonate}
              className="border-border text-foreground"
            >
              <UserCheck className="w-4 h-4 mr-2" />
              Impersonate
            </Button>
            <Button
              variant="outline"
              onClick={() => navigate(`/admin/tenants/${id}/crm`)}
              className="border-border text-foreground"
            >
              <Settings className="w-4 h-4 mr-2" />
              Configure CRM
            </Button>
            <Button
              variant="outline"
              onClick={() => navigate(`/admin/tenants/${id}/edit`)}
              className="border-border text-foreground"
            >
              <Edit className="w-4 h-4 mr-2" />
              Edit
            </Button>
            <Button
              variant="outline"
              onClick={handleToggleStatus}
              className={tenant.status === 'active' ? 'border-red-500/30 text-red-400 hover:bg-red-500/10' : 'border-green-500/30 text-green-400 hover:bg-green-500/10'}
            >
              <Power className="w-4 h-4 mr-2" />
              {tenant.status === 'active' ? 'Suspend' : 'Activate'}
            </Button>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant="outline" className="border-red-500/30 text-red-400 hover:bg-red-500/10">
                  <Trash2 className="w-4 h-4" />
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent className="bg-card border-border">
                <AlertDialogHeader>
                  <AlertDialogTitle className="text-foreground">Delete Tenant</AlertDialogTitle>
                  <AlertDialogDescription className="text-muted-foreground">
                    Are you sure you want to delete <span className="font-semibold">{tenant.businessName || tenant.name}</span>? 
                    This will permanently remove all their data and revoke all API access. This action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel className="border-border text-foreground">Cancel</AlertDialogCancel>
                  <AlertDialogAction 
                    onClick={handleDelete} 
                    className="bg-red-500 hover:bg-red-600"
                    disabled={isDeleting}
                  >
                    {isDeleting ? 'Deleting...' : 'Delete Tenant'}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </div>

        {/* Quick Info */}
        <Card className="bg-card border-border">
          <CardContent className="p-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-secondary flex items-center justify-center">
                  <Phone className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Phone</p>
                  <p className="font-medium text-foreground">{tenant.phone || tenant.phoneNumber || 'N/A'}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-secondary flex items-center justify-center">
                  <Mail className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Email</p>
                  <p className="font-medium text-foreground">{tenant.email || 'N/A'}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-secondary flex items-center justify-center">
                  <MapPin className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="text-sm text-muted-foreground">Address</p>
                  <p className="font-medium text-foreground truncate max-w-[200px]">{tenant.address || 'Not set'}</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          {stats.map((stat, idx) => (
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
                      <stat.icon className="w-5 h-5 text-white" />
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">{stat.label}</p>
                      <p className="text-lg font-bold text-foreground">{stat.value}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        {/* Tabs */}
        <Tabs defaultValue="calls" className="space-y-4">
          <TabsList className="bg-secondary border border-border">
            <TabsTrigger value="calls" className="data-[state=active]:bg-primary data-[state=active]:text-white">
              <Phone className="w-4 h-4 mr-2" />
              Calls
            </TabsTrigger>
            <TabsTrigger value="activity" className="data-[state=active]:bg-primary data-[state=active]:text-white">
              <Activity className="w-4 h-4 mr-2" />
              Activity
            </TabsTrigger>
            <TabsTrigger value="twilio" className="data-[state=active]:bg-primary data-[state=active]:text-white">
              <Phone className="w-4 h-4 mr-2" />
              Twilio
            </TabsTrigger>
            <TabsTrigger value="settings" className="data-[state=active]:bg-primary data-[state=active]:text-white">
              <Settings className="w-4 h-4 mr-2" />
              Settings
            </TabsTrigger>
          </TabsList>

          <TabsContent value="calls">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground">Call History</CardTitle>
                <CardDescription className="text-muted-foreground">
                  All calls handled by this tenant's AI agent
                </CardDescription>
              </CardHeader>
              <CardContent>
                {callsLoading ? (
                  <div className="space-y-3">
                    {[1, 2, 3, 4, 5].map((i) => (
                      <Skeleton key={i} className="h-12 w-full" />
                    ))}
                  </div>
                ) : tenantCalls && tenantCalls.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow className="border-border">
                        <TableHead className="text-muted-foreground">Customer</TableHead>
                        <TableHead className="text-muted-foreground">Status</TableHead>
                        <TableHead className="text-muted-foreground">Confidence</TableHead>
                        <TableHead className="text-muted-foreground">Duration</TableHead>
                        <TableHead className="text-muted-foreground">Date</TableHead>
                        <TableHead className="text-right text-muted-foreground">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {tenantCalls.slice(0, 20).map((call) => (
                        <TableRow 
                          key={call.id} 
                          className="border-border cursor-pointer hover:bg-secondary"
                          onClick={() => setSelectedCall(call)}
                        >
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
                    <p className="text-muted-foreground">No calls yet</p>
                    <p className="text-sm text-muted-foreground">Calls will appear here once the AI agent handles them</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="activity">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground">Recent Activity</CardTitle>
                <CardDescription className="text-muted-foreground">
                  Latest events and changes for this tenant
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[300px]">
                  <div className="space-y-4">
                    {tenantCalls && tenantCalls.length > 0 ? (
                      tenantCalls.slice(0, 10).map((call) => (
                        <div key={call.id} className="flex items-start gap-3 p-3 rounded-lg bg-secondary">
                          <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
                            <Phone className="w-4 h-4 text-primary" />
                          </div>
                          <div className="flex-1">
                            <p className="text-sm font-medium text-foreground">
                              Call {call.status} from {call.customerPhone}
                            </p>
                            {call.extracted_order && (
                              <p className="text-xs text-muted-foreground">
                                Order: ${call.extracted_order.total.toFixed(2)} - {call.extracted_order.items.length} item(s)
                              </p>
                            )}
                            <p className="text-xs text-muted-foreground mt-1">
                              {format(new Date(call.created_at), 'MMM dd, yyyy HH:mm')}
                            </p>
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelectedCall(call)}
                            className="text-primary"
                          >
                            View
                          </Button>
                        </div>
                      ))
                    ) : (
                      <p className="text-center text-muted-foreground py-8">No recent activity</p>
                    )}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="twilio">
            <TenantTwilioSettings
              tenantId={id!}
              tenant={{
                id: id!,
                businessName: tenant.businessName,
                name: tenant.name,
                twilioPhoneNumber: tenant.twilioPhoneNumber,
                settings: tenant.settings,
              }}
              onUpdate={refetchTenant}
            />
          </TabsContent>

          <TabsContent value="settings">
            <TenantSettingsPanel
              tenantId={id!}
              tenant={{
                id: id!,
                agentTemplateKey: tenant.agentTemplateKey,
                settings: tenant.settings,
              }}
              onUpdate={refetchTenant}
            />
          </TabsContent>
        </Tabs>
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
