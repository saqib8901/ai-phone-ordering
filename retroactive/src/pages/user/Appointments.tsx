import { Calendar, Phone, Clock, AlertTriangle, User, ExternalLink, Settings as SettingsIcon } from 'lucide-react';
import { format } from 'date-fns';
import { AppLayout } from '@/components/AppLayout';
import { EmptyState } from '@/components/EmptyState';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useAuth } from '@/contexts/AuthContext';
import { useQuery } from '@tanstack/react-query';
import { appointments, tenants } from '@/lib/api';
import { useNavigate } from 'react-router-dom';

export default function Appointments() {
  const { user } = useAuth();
  const navigate = useNavigate();

  // Fetch appointments
  const { data: appointmentList, isLoading } = useQuery({
    queryKey: ['appointments', user?.tenantId],
    queryFn: () => appointments.list(String(user?.tenantId)),
    enabled: !!user?.tenantId,
  });

  // Fetch tenant to check phone config
  const { data: tenantData } = useQuery({
    queryKey: ['tenant', user?.tenantId],
    queryFn: () => tenants.get(String(user?.tenantId)),
    enabled: !!user?.tenantId,
  });

  const hasPhoneConfigured = !!tenantData?.twilioPhoneNumber;

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'confirmed':
        return <Badge variant="default" className="bg-green-500">Confirmed</Badge>;
      case 'cancelled':
        return <Badge variant="destructive">Cancelled</Badge>;
      case 'pending':
      default:
        return <Badge variant="secondary">Pending</Badge>;
    }
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold">Appointment Requests</h1>
            <p className="text-muted-foreground mt-1">
              View and manage patient appointment requests from calls
            </p>
          </div>
        </div>

        <Card>
          {isLoading ? (
            <CardContent className="py-8">
              <div className="space-y-4">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-4">
                    <Skeleton className="h-12 w-12 rounded-full" />
                    <div className="flex-1 space-y-2">
                      <Skeleton className="h-4 w-48" />
                      <Skeleton className="h-3 w-32" />
                    </div>
                    <Skeleton className="h-8 w-20" />
                  </div>
                ))}
              </div>
            </CardContent>
          ) : appointmentList && appointmentList.length > 0 ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Patient</TableHead>
                    <TableHead>Phone</TableHead>
                    <TableHead>Service</TableHead>
                    <TableHead>Preferred Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Emergency</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {appointmentList.map((apt) => (
                    <TableRow key={apt.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                            <User className="w-4 h-4 text-primary" />
                          </div>
                          <div>
                            <p className="font-medium">{apt.patientName}</p>
                            {apt.isNewPatient && (
                              <Badge variant="outline" className="text-xs">New Patient</Badge>
                            )}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono">{apt.patientPhone}</TableCell>
                      <TableCell>{apt.serviceType}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Calendar className="w-4 h-4 text-muted-foreground" />
                          {apt.preferredDate} {apt.preferredTime}
                        </div>
                      </TableCell>
                      <TableCell>{getStatusBadge(apt.status)}</TableCell>
                      <TableCell>
                        {apt.isEmergency && (
                          <Badge variant="destructive" className="gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            Emergency
                          </Badge>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <CardContent>
              <EmptyState
                icon={<Calendar className="w-8 h-8 text-muted-foreground" />}
                title="No appointment requests yet"
                description={
                  hasPhoneConfigured
                    ? "When patients call and book appointments, they'll appear here. Sarah will also send an email notification."
                    : "Configure your Twilio phone number first to start receiving calls from patients."
                }
                action={
                  <div className="flex flex-col sm:flex-row gap-3 mt-2">
                    {!hasPhoneConfigured ? (
                      <Button onClick={() => navigate('/dashboard/settings')}>
                        <SettingsIcon className="w-4 h-4 mr-2" />
                        Configure Phone Number
                      </Button>
                    ) : (
                      <>
                        <Button variant="outline" onClick={() => navigate('/dashboard/settings')}>
                          Check Phone Setup
                        </Button>
                        <Button variant="outline" asChild>
                          <a href="https://console.twilio.com" target="_blank" rel="noopener noreferrer">
                            Open Twilio Console
                            <ExternalLink className="w-4 h-4 ml-2" />
                          </a>
                        </Button>
                      </>
                    )}
                  </div>
                }
              />
            </CardContent>
          )}
        </Card>

        {/* Stats Summary */}
        {appointmentList && appointmentList.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                    <Calendar className="w-6 h-6 text-primary" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold">{appointmentList.length}</p>
                    <p className="text-sm text-muted-foreground">Total Requests</p>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-yellow-500/10 flex items-center justify-center">
                    <Clock className="w-6 h-6 text-yellow-500" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold">
                      {appointmentList.filter(a => a.status === 'pending').length}
                    </p>
                    <p className="text-sm text-muted-foreground">Pending</p>
                  </div>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="flex items-center gap-4">
                  <div className="w-12 h-12 rounded-full bg-red-500/10 flex items-center justify-center">
                    <AlertTriangle className="w-6 h-6 text-red-500" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold">
                      {appointmentList.filter(a => a.isEmergency).length}
                    </p>
                    <p className="text-sm text-muted-foreground">Emergencies</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </AppLayout>
  );
}