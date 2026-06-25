import { useState } from 'react';
import { Phone, Clock, CheckCircle, Copy, Loader2, Send } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { format } from 'date-fns';
import { PhoneRequest, phoneRequests as phoneRequestsApi } from '@/lib/api';

interface PhoneRequestCardProps {
  phoneRequest: PhoneRequest | null;
  twilioPhone: string | null;
  loading?: boolean;
  tenantId?: string;
  onRequestSubmitted: () => void;
}

export function PhoneRequestCard({
  phoneRequest,
  twilioPhone,
  loading,
  tenantId,
  onRequestSubmitted,
}: PhoneRequestCardProps) {
  const [notes, setNotes] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmitRequest = async () => {
    setIsSubmitting(true);
    try {
      await phoneRequestsApi.create(notes || undefined, tenantId);
      toast.success('Phone number request submitted! An admin will review your request.');
      setNotes('');
      onRequestSubmitted();
    } catch (error: any) {
      console.error('Phone request error:', error);
      // More helpful error message
      const errorMessage = error.message || 'Failed to submit request';
      if (errorMessage.includes('401') || errorMessage.includes('Session expired')) {
        toast.error('Your session has expired. Please log in again.');
      } else if (errorMessage.includes('fetch') || errorMessage.includes('network')) {
        toast.error('Unable to connect to server. Please check your connection and try again.');
      } else {
        toast.error(errorMessage);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const copyPhoneNumber = () => {
    if (twilioPhone) {
      navigator.clipboard.writeText(twilioPhone);
      toast.success('Phone number copied!');
    }
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Phone className="w-5 h-5" />
            Phone Number
          </CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  // State 3: Approved - has phone number
  if (twilioPhone) {
    return (
      <Card className="border-success/30 bg-success/5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Phone className="w-5 h-5 text-success" />
            Phone Number
          </CardTitle>
          <CardDescription>Your AI receptionist line is active</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-4 bg-success/10 rounded-lg border border-success/20">
            <div className="flex items-center gap-3">
              <CheckCircle className="w-5 h-5 text-success" />
              <span className="text-2xl font-mono font-bold">{twilioPhone}</span>
            </div>
            <Button variant="ghost" size="icon" onClick={copyPhoneNumber}>
              <Copy className="w-4 h-4" />
            </Button>
          </div>
          <Badge variant="default" className="bg-success hover:bg-success/90 gap-1">
            <CheckCircle className="w-3 h-3" />
            Active
          </Badge>
        </CardContent>
      </Card>
    );
  }

  // State 2: Pending
  if (phoneRequest && phoneRequest.status === 'pending') {
    return (
      <Card className="border-warning/30 bg-warning/5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Phone className="w-5 h-5" />
            Phone Number
          </CardTitle>
          <CardDescription>Awaiting admin approval</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col items-center text-center py-4">
            <div className="w-12 h-12 rounded-full bg-warning/20 flex items-center justify-center mb-3">
              <Clock className="w-6 h-6 text-warning animate-pulse" />
            </div>
            <p className="font-medium">Request submitted</p>
            <p className="text-sm text-muted-foreground">
              on {format(new Date(phoneRequest.createdAt), 'MMM d, yyyy')}
            </p>
            <p className="text-sm text-muted-foreground mt-2">
              An admin will review your request shortly
            </p>
          </div>
          <Badge variant="secondary" className="bg-warning/20 text-warning border-warning/30 gap-1">
            <Clock className="w-3 h-3" />
            Pending
          </Badge>
        </CardContent>
      </Card>
    );
  }

  // State 2b: Rejected - allow resubmission
  if (phoneRequest && phoneRequest.status === 'rejected') {
    return (
      <Card className="border-destructive/30 bg-destructive/5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Phone className="w-5 h-5" />
            Phone Number
          </CardTitle>
          <CardDescription>Your previous request was not approved</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col items-center text-center py-4">
            <div className="w-12 h-12 rounded-full bg-destructive/20 flex items-center justify-center mb-3">
              <Phone className="w-6 h-6 text-destructive" />
            </div>
            <p className="font-medium">Request was rejected</p>
            {phoneRequest.adminNotes && (
              <p className="text-sm text-muted-foreground mt-2">
                Reason: {phoneRequest.adminNotes}
              </p>
            )}
            <p className="text-sm text-muted-foreground mt-2">
              Please contact support to request a new phone number.
            </p>
          </div>
          <Badge variant="destructive" className="gap-1">
            Rejected
          </Badge>
        </CardContent>
      </Card>
    );
  }

  // State 1: No request - initial
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Phone className="w-5 h-5" />
          Phone Number
        </CardTitle>
        <CardDescription>Request a phone number to get started</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Textarea
          placeholder="Notes for admin (optional). e.g., Need NYC area code"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          className="min-h-[80px] resize-none"
        />
        <Button
          onClick={handleSubmitRequest}
          disabled={isSubmitting}
          className="w-full gradient-primary"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Submitting...
            </>
          ) : (
            <>
              <Send className="w-4 h-4 mr-2" />
              Submit Request
            </>
          )}
        </Button>
      </CardContent>
    </Card>
  );
}