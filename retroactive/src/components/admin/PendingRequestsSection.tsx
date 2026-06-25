import { useState, useEffect } from 'react';
import { Phone, Clock, Building2, CheckCircle, XCircle, Loader2, Filter } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { PhoneRequestApprovalModal } from './PhoneRequestApprovalModal';
import { phoneRequests, PhoneRequest } from '@/lib/api';
import { format } from 'date-fns';
import { toast } from 'sonner';

type StatusFilter = 'all' | 'pending' | 'approved' | 'rejected';

export function PendingRequestsSection() {
  const [requests, setRequests] = useState<PhoneRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('pending');
  const [selectedRequest, setSelectedRequest] = useState<PhoneRequest | null>(null);
  const [modalOpen, setModalOpen] = useState(false);

  const fetchRequests = async () => {
    setLoading(true);
    try {
      const data = await phoneRequests.list();
      console.log('Phone requests fetched:', data);
      setRequests(data || []);
    } catch (error) {
      console.error('Failed to fetch phone requests:', error);
      // Don't show error toast on every failure - might just be no data
      setRequests([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const filteredRequests = requests.filter((req) => {
    if (statusFilter === 'all') return true;
    return req.status === statusFilter;
  });

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'pending':
        return (
          <Badge className="bg-yellow-500/20 text-yellow-400 border-yellow-500/30">
            <Clock className="w-3 h-3 mr-1" />
            Pending
          </Badge>
        );
      case 'approved':
        return (
          <Badge className="bg-green-500/20 text-green-400 border-green-500/30">
            <CheckCircle className="w-3 h-3 mr-1" />
            Approved
          </Badge>
        );
      case 'rejected':
        return (
          <Badge className="bg-red-500/20 text-red-400 border-red-500/30">
            <XCircle className="w-3 h-3 mr-1" />
            Rejected
          </Badge>
        );
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const handleReviewClick = (request: PhoneRequest) => {
    setSelectedRequest(request);
    setModalOpen(true);
  };

  const pendingCount = requests.filter(r => r.status === 'pending').length;

  const getDisplayName = (request: PhoneRequest) => {
    return request.businessName || request.tenantName || 'N/A';
  };

  const getAssignedPhone = (request: PhoneRequest) => {
    return request.assignedPhone || request.phoneNumber || '-';
  };

  return (
    <>
      <Card className="bg-card border-border">
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="text-foreground flex items-center gap-2">
              <Phone className="w-5 h-5" />
              Phone Number Requests
              {pendingCount > 0 && (
                <Badge className="ml-2 bg-yellow-500/20 text-yellow-400 border-yellow-500/30">
                  {pendingCount} pending
                </Badge>
              )}
            </CardTitle>
            <CardDescription className="text-muted-foreground">
              Review and approve phone number requests from tenants
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {/* Filter Buttons */}
          <div className="flex items-center gap-2 mb-4">
            <Filter className="w-4 h-4 text-muted-foreground" />
            {(['all', 'pending', 'approved', 'rejected'] as StatusFilter[]).map((status) => (
              <Button
                key={status}
                variant={statusFilter === status ? 'default' : 'outline'}
                size="sm"
                onClick={() => setStatusFilter(status)}
                className={statusFilter === status 
                  ? 'bg-primary' 
                  : 'border-border text-muted-foreground'
                }
              >
                {status.charAt(0).toUpperCase() + status.slice(1)}
              </Button>
            ))}
          </div>

          {/* Table */}
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : filteredRequests.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">
              <Phone className="w-12 h-12 mx-auto mb-3 opacity-30" />
              <p>No {statusFilter === 'all' ? '' : statusFilter} requests found</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="border-border hover:bg-transparent">
                    <TableHead className="text-muted-foreground">Business Name</TableHead>
                    <TableHead className="text-muted-foreground">Type</TableHead>
                    <TableHead className="text-muted-foreground">Requested Date</TableHead>
                    <TableHead className="text-muted-foreground">Status</TableHead>
                    <TableHead className="text-muted-foreground">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredRequests.map((request) => (
                    <TableRow
                      key={request.id}
                      className="border-border hover:bg-secondary"
                    >
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-muted-foreground" />
                          <span className="text-foreground">
                            {getDisplayName(request)}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="border-border text-muted-foreground">
                          {request.businessType || 'Other'}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {request.createdAt 
                          ? format(new Date(request.createdAt), 'MMM dd, yyyy')
                          : 'N/A'
                        }
                      </TableCell>
                      <TableCell>{getStatusBadge(request.status)}</TableCell>
                      <TableCell>
                        {request.status === 'pending' ? (
                          <Button
                            size="sm"
                            onClick={() => handleReviewClick(request)}
                            className="bg-primary hover:bg-primary/90"
                          >
                            Review
                          </Button>
                        ) : (
                          <span className="text-sm text-muted-foreground">
                            {getAssignedPhone(request)}
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <PhoneRequestApprovalModal
        request={selectedRequest}
        open={modalOpen}
        onOpenChange={setModalOpen}
        onSuccess={fetchRequests}
      />
    </>
  );
}
