import { useState, useMemo } from 'react';
import { Calendar, MapPin, Phone, User, DollarSign, Package, AlertTriangle, Clock, Scissors, Wrench, Home, PhoneCall, RefreshCw, CheckCircle, Mail, FileText, Stethoscope, Loader2 } from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import { AppLayout } from '@/components/AppLayout';
import { StatusBadge } from '@/components/StatusBadge';
import { EmptyState } from '@/components/EmptyState';
import { KPICard } from '@/components/KPICard';
import { useBusiness } from '@/contexts/BusinessContext';
import { useAuth } from '@/contexts/AuthContext';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useCallHistory } from '@/hooks/useCallData';
import type { Call } from '@/lib/api';

// Order type derived from Call + ExtractedOrder (replaces mockData Order)
interface Order {
  id: string;
  customerPhone: string;
  customerName?: string;
  items: { name: string; quantity: number; price: number; modifications?: string[] }[];
  total: number;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
  deliveryMethod: 'pickup' | 'delivery';
  address?: string;
  notes?: string;
  createdAt: string;
  scheduledAt?: string;
}

// Extended order with industry-specific fields
interface ExtendedOrder extends Order {
  // Restaurant
  tableNumber?: string;
  tipAmount?: number;
  specialInstructions?: string;
  // Beauty
  assignedWorker?: string;
  isPreferred?: boolean;
  duration?: number;
  // Field Service
  isEmergency?: boolean;
  assignedTech?: string;
  partsCost?: number;
  estimatedCompletion?: string;
  // Cleaning
  propertySize?: string;
  frequency?: string;
  bedrooms?: number;
  bathrooms?: number;
}

// Medical/Dental appointment type
interface MedicalAppointment {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  reasonForCall: string;
  appointmentType?: string;
  preferredDate?: string;
  preferredTime?: string;
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled';
  isEmergency: boolean;
  isNewPatient: boolean;
  notes?: string;
  createdAt: string;
}

/** Convert a Call into a MedicalAppointment */
function callToMedicalAppointment(call: Call): MedicalAppointment {
  const order = call.extracted_order;
  const fullName = order?.customer_name || call.customerName || 'Unknown';
  const nameParts = fullName.trim().split(/\s+/);
  const firstName = nameParts[0] || 'Unknown';
  const lastName = nameParts.length > 1 ? nameParts.slice(1).join(' ') : '';

  // Derive appointment type from the first item in the order
  const appointmentType = order?.items?.[0]?.name || 'General';
  const reasonForCall = order?.special_instructions || appointmentType;

  // Determine emergency from escalation or keywords
  const isEmergency = !!(call.escalated ||
    call.escalationReason?.toLowerCase().includes('emergency') ||
    appointmentType.toLowerCase().includes('emergency') ||
    reasonForCall.toLowerCase().includes('emergency') ||
    reasonForCall.toLowerCase().includes('urgent') ||
    reasonForCall.toLowerCase().includes('pain'));

  // Map call status to appointment status
  let status: MedicalAppointment['status'] = 'pending';
  if (call.status === 'completed') status = 'confirmed';
  else if (call.status === 'failed') status = 'cancelled';

  return {
    id: call.id,
    firstName,
    lastName,
    email: '',
    phone: call.customerPhone,
    reasonForCall,
    appointmentType,
    status,
    isEmergency,
    isNewPatient: false,
    notes: order?.special_instructions || undefined,
    createdAt: call.created_at,
  };
}

/** Map call status to order status */
function deriveOrderStatus(callStatus: Call['status']): Order['status'] {
  switch (callStatus) {
    case 'completed':
      return 'completed';
    case 'in-progress':
      return 'pending';
    case 'escalated':
      return 'pending';
    case 'failed':
      return 'cancelled';
    default:
      return 'pending';
  }
}

/** Convert a Call with extracted_order into an ExtendedOrder */
function callToOrder(call: Call): ExtendedOrder {
  const order = call.extracted_order!;
  return {
    id: call.id,
    customerPhone: call.customerPhone,
    customerName: order.customer_name || call.customerName,
    items: order.items,
    total: order.total,
    status: deriveOrderStatus(call.status),
    deliveryMethod: order.delivery_method,
    address: order.customer_address,
    notes: order.special_instructions,
    createdAt: call.created_at,
  };
}

export default function OrdersManagement() {
  const { user } = useAuth();
  const { terminology, isRestaurant, isBeauty, isFieldService, isCleaning } = useBusiness();

  // Fetch real call data via API
  const { data: callData, loading, error, refetch } = useCallHistory({ limit: 200 });

  const [typeFilter, setTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');

  // Check if this is a medical/dental business
  const isMedical = user?.businessType === 'dental' || user?.businessType === 'medical' ||
                    user?.tenant?.businessType === 'dental' || user?.tenant?.businessType === 'medical';

  // Derive medical appointments from real call data
  const medicalAppointments: MedicalAppointment[] = useMemo(() => {
    if (!callData) return [];
    return callData.map(callToMedicalAppointment);
  }, [callData]);

  // Local status overrides for medical appointment actions (optimistic UI)
  const [appointmentStatusOverrides, setAppointmentStatusOverrides] = useState<Record<string, MedicalAppointment['status']>>({});

  const appointmentsWithOverrides: MedicalAppointment[] = useMemo(() => {
    return medicalAppointments.map((a) =>
      appointmentStatusOverrides[a.id] ? { ...a, status: appointmentStatusOverrides[a.id] } : a
    );
  }, [medicalAppointments, appointmentStatusOverrides]);

  // Derive orders from calls that have an extracted_order
  const orders: ExtendedOrder[] = useMemo(() => {
    if (!callData) return [];
    return callData
      .filter((call) => call.extracted_order != null)
      .map(callToOrder);
  }, [callData]);

  // Local status overrides for "mark complete" (optimistic UI)
  const [statusOverrides, setStatusOverrides] = useState<Record<string, Order['status']>>({});

  const ordersWithOverrides: ExtendedOrder[] = useMemo(() => {
    return orders.map((o) =>
      statusOverrides[o.id] ? { ...o, status: statusOverrides[o.id] } : o
    );
  }, [orders, statusOverrides]);

  const filteredOrders = ordersWithOverrides.filter((o) => typeFilter === 'all' || o.deliveryMethod === typeFilter);
  const filteredAppointments = appointmentsWithOverrides.filter((a) => statusFilter === 'all' || a.status === statusFilter);

  const formatCurrency = (v: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(v);
  const totalRevenue = filteredOrders.reduce((s, o) => s + o.total, 0);

  const handleCallCustomer = (phone: string) => {
    window.location.href = `tel:${phone.replace(/\D/g, '')}`;
  };

  const handleEmailCustomer = (email: string) => {
    window.location.href = `mailto:${email}`;
  };

  const handleOpenMaps = (address: string) => {
    window.open(`https://maps.google.com?q=${encodeURIComponent(address)}`, '_blank');
  };

  const handleMarkComplete = (orderId: string) => {
    setStatusOverrides((prev) => ({ ...prev, [orderId]: 'completed' }));
  };

  const handleUpdateAppointmentStatus = (id: string, status: MedicalAppointment['status']) => {
    setAppointmentStatusOverrides((prev) => ({ ...prev, [id]: status }));
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'confirmed':
        return <Badge className="bg-green-500/20 text-green-600 border-green-500/30">Confirmed</Badge>;
      case 'completed':
        return <Badge className="bg-orange-500/20 text-orange-600 border-orange-500/30">Completed</Badge>;
      case 'cancelled':
        return <Badge className="bg-red-500/20 text-red-600 border-red-500/30">Cancelled</Badge>;
      case 'pending':
      default:
        return <Badge className="bg-yellow-500/20 text-yellow-600 border-yellow-500/30">Pending</Badge>;
    }
  };

  // Medical/Dental View
  if (isMedical) {
    return (
      <AppLayout>
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div>
              <h1 className="text-2xl lg:text-3xl font-bold">Patient Requests</h1>
              <p className="text-muted-foreground mt-1 flex items-center gap-2">
                View and manage incoming patient appointment requests
                {loading && (
                  <span className="inline-flex items-center gap-1 text-xs">
                    <Loader2 className="w-3 h-3 animate-spin text-primary" />
                    Loading...
                  </span>
                )}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => refetch()} disabled={loading}>
                <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </Button>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-[140px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="confirmed">Confirmed</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Loading skeleton */}
          {loading && !callData && (
            <div className="flex flex-col items-center justify-center py-16 gap-4">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
              <p className="text-muted-foreground">Loading patient requests...</p>
            </div>
          )}

          {/* Error state */}
          {error && (
            <Card className="border-destructive/50 bg-destructive/5">
              <CardContent className="py-4">
                <div className="flex items-center gap-2 text-destructive">
                  <AlertTriangle className="w-4 h-4" />
                  <span className="text-sm font-medium">Failed to load patient data: {error.message}</span>
                  <Button variant="outline" size="sm" className="ml-auto" onClick={() => refetch()}>
                    Retry
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          {(!loading || callData) && !error && (<>


          {/* KPI Cards for Medical */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <KPICard
              title="Total Requests"
              value={filteredAppointments.length}
              icon={Stethoscope}
              variant="primary"
            />
            <KPICard
              title="Pending"
              value={appointmentsWithOverrides.filter(a => a.status === 'pending').length}
              icon={Clock}
            />
            <KPICard
              title="Confirmed"
              value={appointmentsWithOverrides.filter(a => a.status === 'confirmed').length}
              icon={CheckCircle}
              variant="success"
            />
            <KPICard
              title="Emergencies"
              value={appointmentsWithOverrides.filter(a => a.isEmergency).length}
              icon={AlertTriangle}
              variant="destructive"
            />
          </div>

          {/* Appointments Table */}
          {filteredAppointments.length === 0 ? (
            <EmptyState
              icon={<Stethoscope className="w-8 h-8 text-muted-foreground" />}
              title="No patient requests found"
              description="When patients call and request appointments, they'll appear here."
            />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <User className="w-5 h-5" />
                  Patient Information
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Patient Name</TableHead>
                        <TableHead>Contact</TableHead>
                        <TableHead>Reason for Call</TableHead>
                        <TableHead>Preferred Date/Time</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredAppointments.map((apt) => (
                        <TableRow key={apt.id} className={apt.isEmergency ? 'bg-red-500/5' : ''}>
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
                                <User className="w-5 h-5 text-primary" />
                              </div>
                              <div>
                                <p className="font-medium">
                                  {apt.firstName} {apt.lastName}
                                </p>
                                <div className="flex items-center gap-2">
                                  {apt.isNewPatient && (
                                    <Badge variant="outline" className="text-xs">New Patient</Badge>
                                  )}
                                  {apt.isEmergency && (
                                    <Badge variant="destructive" className="text-xs flex items-center gap-1">
                                      <AlertTriangle className="w-3 h-3" />
                                      Emergency
                                    </Badge>
                                  )}
                                </div>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="space-y-1">
                              <button
                                onClick={() => handleCallCustomer(apt.phone)}
                                className="flex items-center gap-1 text-sm hover:text-primary transition-colors"
                              >
                                <Phone className="w-3 h-3" />
                                {apt.phone}
                              </button>
                              <button
                                onClick={() => handleEmailCustomer(apt.email)}
                                className="flex items-center gap-1 text-sm text-muted-foreground hover:text-primary transition-colors"
                              >
                                <Mail className="w-3 h-3" />
                                {apt.email}
                              </button>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="max-w-xs">
                              <p className="font-medium text-sm">{apt.appointmentType}</p>
                              <p className="text-sm text-muted-foreground truncate" title={apt.reasonForCall}>
                                {apt.reasonForCall}
                              </p>
                              {apt.notes && (
                                <p className="text-xs text-muted-foreground italic mt-1 flex items-center gap-1">
                                  <FileText className="w-3 h-3" />
                                  {apt.notes}
                                </p>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            {apt.preferredDate ? (
                              <div className="flex items-center gap-1 text-sm">
                                <Calendar className="w-4 h-4 text-muted-foreground" />
                                <span>{format(new Date(apt.preferredDate), 'MMM d, yyyy')}</span>
                                {apt.preferredTime && (
                                  <span className="text-muted-foreground">at {apt.preferredTime}</span>
                                )}
                              </div>
                            ) : (
                              <span className="text-muted-foreground text-sm">To be scheduled</span>
                            )}
                          </TableCell>
                          <TableCell>
                            {getStatusBadge(apt.status)}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleCallCustomer(apt.phone)}
                              >
                                <PhoneCall className="w-3.5 h-3.5" />
                              </Button>
                              {apt.status === 'pending' && (
                                <Button
                                  size="sm"
                                  onClick={() => handleUpdateAppointmentStatus(apt.id, 'confirmed')}
                                >
                                  Confirm
                                </Button>
                              )}
                              {apt.status === 'confirmed' && (
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => handleUpdateAppointmentStatus(apt.id, 'completed')}
                                >
                                  Complete
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          )}
          </>)}
        </div>
      </AppLayout>
    );
  }

  // Standard Orders View (Restaurant, Beauty, Field Service, Cleaning)
  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold">{terminology.orders}</h1>
            <p className="text-muted-foreground mt-1 flex items-center gap-2">
              View all {terminology.orders.toLowerCase()}
              {loading && (
                <span className="inline-flex items-center gap-1 text-xs">
                  <Loader2 className="w-3 h-3 animate-spin text-primary" />
                  Loading...
                </span>
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => refetch()} disabled={loading}>
              <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="w-[140px]">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All types</SelectItem>
                <SelectItem value="pickup">{terminology.pickup}</SelectItem>
                <SelectItem value="delivery">{terminology.delivery}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Error state */}
        {error && (
          <Card className="border-destructive/50 bg-destructive/5">
            <CardContent className="py-4">
              <div className="flex items-center gap-2 text-destructive">
                <AlertTriangle className="w-4 h-4" />
                <span className="text-sm font-medium">Failed to load orders: {error.message}</span>
                <Button variant="outline" size="sm" className="ml-auto" onClick={() => refetch()}>
                  Retry
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Loading skeleton */}
        {loading && !callData && (
          <div className="flex flex-col items-center justify-center py-16 gap-4">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
            <p className="text-muted-foreground">Loading {terminology.orders.toLowerCase()}...</p>
          </div>
        )}

        {/* Content - show once data has loaded at least once */}
        {(!loading || callData) && !error && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <KPICard title={`Total ${terminology.orders}`} value={filteredOrders.length} icon={Package} variant="primary" />
              <KPICard title="Total Revenue" value={formatCurrency(totalRevenue)} icon={DollarSign} variant="success" />
              <KPICard title="Avg Value" value={formatCurrency(filteredOrders.length > 0 ? totalRevenue / filteredOrders.length : 0)} icon={DollarSign} />
            </div>
            {filteredOrders.length === 0 ? <EmptyState icon={<Package className="w-8 h-8 text-muted-foreground" />} title={`No ${terminology.orders.toLowerCase()} found`} description={`When customers place orders via phone, they'll appear here.`} /> : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredOrders.map((o) => (
                  <Card key={o.id} className="h-full hover:shadow-lg transition-shadow group">
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center"><User className="w-5 h-5 text-primary" /></div>
                          <div>
                            <CardTitle className="text-base">{o.customerName || 'Customer'}</CardTitle>
                            <button onClick={() => handleCallCustomer(o.customerPhone)} className="text-sm text-muted-foreground flex items-center gap-1 hover:text-primary transition-colors">
                              <Phone className="w-3 h-3" />{o.customerPhone}
                            </button>
                          </div>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <StatusBadge status={o.status} />
                          {isFieldService && o.isEmergency && (
                            <Badge variant="destructive" className="flex items-center gap-1 text-[10px]">
                              <AlertTriangle className="w-3 h-3" />Emergency
                            </Badge>
                          )}
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {/* Items */}
                      <div className="space-y-2">
                        {o.items.slice(0, 3).map((i, idx) => (
                          <div key={idx} className="flex justify-between text-sm">
                            <span className="text-muted-foreground">{i.quantity}x {i.name}</span>
                            <span className="font-mono">{formatCurrency(i.price)}</span>
                          </div>
                        ))}
                        {o.items.length > 3 && <p className="text-sm text-muted-foreground">+{o.items.length - 3} more</p>}
                      </div>

                      {/* Industry-Specific Fields */}
                      {isRestaurant && (
                        <div className="space-y-2 p-3 bg-muted/50 rounded-lg text-sm">
                          {o.tableNumber && <div className="flex justify-between"><span className="text-muted-foreground">Table/Order</span><span className="font-medium">{o.tableNumber}</span></div>}
                          {o.tipAmount && <div className="flex justify-between"><span className="text-muted-foreground">Tip</span><span className="font-mono text-success">{formatCurrency(o.tipAmount)}</span></div>}
                          {o.specialInstructions && <p className="text-xs text-muted-foreground italic">"{o.specialInstructions}"</p>}
                        </div>
                      )}

                      {isBeauty && (
                        <div className="space-y-2 p-3 bg-muted/50 rounded-lg text-sm">
                          <div className="flex justify-between items-center">
                            <span className="text-muted-foreground flex items-center gap-1"><Scissors className="w-3 h-3" />{terminology.worker}</span>
                            <span className="font-medium">{o.assignedWorker}{o.isPreferred && <Badge variant="secondary" className="ml-2 text-[10px]">Preferred</Badge>}</span>
                          </div>
                          {o.duration && <div className="flex justify-between"><span className="text-muted-foreground flex items-center gap-1"><Clock className="w-3 h-3" />Duration</span><span>{o.duration} min</span></div>}
                        </div>
                      )}

                      {isFieldService && (
                        <div className="space-y-2 p-3 bg-muted/50 rounded-lg text-sm">
                          <div className="flex justify-between items-center">
                            <span className="text-muted-foreground flex items-center gap-1"><Wrench className="w-3 h-3" />{terminology.worker}</span>
                            <span className="font-medium">{o.assignedTech}</span>
                          </div>
                          {o.partsCost && <div className="flex justify-between"><span className="text-muted-foreground">Parts/Materials</span><span className="font-mono">{formatCurrency(o.partsCost)}</span></div>}
                          {o.estimatedCompletion && <div className="flex justify-between"><span className="text-muted-foreground">Est. Completion</span><span>{format(new Date(o.estimatedCompletion), 'h:mm a')}</span></div>}
                        </div>
                      )}

                      {isCleaning && (
                        <div className="space-y-2 p-3 bg-muted/50 rounded-lg text-sm">
                          <div className="flex justify-between"><span className="text-muted-foreground flex items-center gap-1"><Home className="w-3 h-3" />Property</span><span className="capitalize">{o.propertySize}</span></div>
                          <div className="flex justify-between"><span className="text-muted-foreground">Frequency</span><span className="capitalize">{o.frequency}</span></div>
                          <div className="flex justify-between"><span className="text-muted-foreground">Rooms</span><span>{o.bedrooms} bed, {o.bathrooms} bath</span></div>
                        </div>
                      )}

                      {/* Total */}
                      <div className="flex justify-between pt-3 border-t">
                        <span className="font-medium">Total</span>
                        <span className="text-xl font-bold font-mono text-primary">{formatCurrency(o.total)}</span>
                      </div>

                      {/* Footer */}
                      <div className="flex justify-between text-sm">
                        <Badge variant="outline">{o.deliveryMethod}</Badge>
                        <span className="text-muted-foreground">{formatDistanceToNow(new Date(o.createdAt), { addSuffix: true })}</span>
                      </div>

                      {o.address && (
                        <button onClick={() => handleOpenMaps(o.address!)} className="text-sm text-muted-foreground flex items-center gap-1 hover:text-primary transition-colors w-full">
                          <MapPin className="w-3 h-3 flex-shrink-0" /><span className="truncate">{o.address}</span>
                        </button>
                      )}

                      {o.scheduledAt && <p className="text-sm text-muted-foreground flex items-center gap-1"><Calendar className="w-3 h-3" />{format(new Date(o.scheduledAt), 'MMM d, h:mm a')}</p>}

                      {/* Quick Actions - always visible on mobile, hover on desktop */}
                      <div className="flex gap-2 pt-2 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                        <Button variant="outline" size="sm" className="flex-1" onClick={() => handleCallCustomer(o.customerPhone)}>
                          <PhoneCall className="w-3.5 h-3.5 mr-1" />Call
                        </Button>
                        {o.address && (
                          <Button variant="outline" size="sm" className="flex-1" onClick={() => handleOpenMaps(o.address!)}>
                            <MapPin className="w-3.5 h-3.5 mr-1" />Map
                          </Button>
                        )}
                        {o.status !== 'completed' && (
                          <Button
                            variant="default"
                            size="sm"
                            className="flex-1"
                            onClick={() => handleMarkComplete(o.id)}
                          >
                            <CheckCircle className="w-3.5 h-3.5 mr-1" />Complete
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </AppLayout>
  );
}
