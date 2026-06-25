import { useState } from 'react';
import { Phone, Building2, Mail, Calendar, FileText, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { phoneRequests, PhoneRequest } from '@/lib/api';
import { format } from 'date-fns';

interface PhoneRequestApprovalModalProps {
  request: PhoneRequest | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
}

export function PhoneRequestApprovalModal({
  request,
  open,
  onOpenChange,
  onSuccess,
}: PhoneRequestApprovalModalProps) {
  const [phoneNumber, setPhoneNumber] = useState('');
  const [adminNotes, setAdminNotes] = useState('');
  const [isApproving, setIsApproving] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [phoneError, setPhoneError] = useState('');

  const validatePhone = (phone: string) => {
    // E.164 format validation: +[country code][number]
    const e164Regex = /^\+[1-9]\d{1,14}$/;
    return e164Regex.test(phone);
  };

  // Format phone number to E.164 as user types
  const formatToE164 = (input: string): string => {
    // Remove all non-digit characters except leading +
    let cleaned = input.replace(/[^\d+]/g, '');
    
    // Ensure it starts with +
    if (!cleaned.startsWith('+')) {
      // If starts with digits, assume US number and add +1
      if (cleaned.length > 0) {
        // If it's 10 digits, it's likely a US number without country code
        if (cleaned.length === 10 && !cleaned.startsWith('1')) {
          cleaned = '+1' + cleaned;
        } else if (cleaned.startsWith('1') && cleaned.length === 11) {
          // Already has US country code
          cleaned = '+' + cleaned;
        } else {
          cleaned = '+' + cleaned;
        }
      }
    }
    
    // Limit to E.164 max length (15 digits + plus sign)
    if (cleaned.length > 16) {
      cleaned = cleaned.substring(0, 16);
    }
    
    return cleaned;
  };

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawValue = e.target.value;
    const formatted = formatToE164(rawValue);
    setPhoneNumber(formatted);
    setPhoneError('');
  };

  const handleApprove = async () => {
    if (!request) return;
    
    if (!phoneNumber) {
      setPhoneError('Phone number is required');
      return;
    }
    
    if (!validatePhone(phoneNumber)) {
      setPhoneError('Please enter a valid E.164 format phone number (e.g., +14155551234)');
      return;
    }

    setPhoneError('');
    setIsApproving(true);
    try {
      await phoneRequests.approve(request.id, phoneNumber, adminNotes);
      toast.success('Phone request approved and number assigned!');
      onSuccess();
      onOpenChange(false);
      resetForm();
    } catch (error: any) {
      toast.error(error.message || 'Failed to approve request');
    } finally {
      setIsApproving(false);
    }
  };

  const handleReject = async () => {
    if (!request) return;
    
    setIsRejecting(true);
    try {
      await phoneRequests.reject(request.id, adminNotes);
      toast.success('Phone request rejected');
      onSuccess();
      onOpenChange(false);
      resetForm();
    } catch (error: any) {
      toast.error(error.message || 'Failed to reject request');
    } finally {
      setIsRejecting(false);
    }
  };

  const resetForm = () => {
    setPhoneNumber('');
    setAdminNotes('');
    setPhoneError('');
  };

  if (!request) return null;

  const displayBusinessName = request.businessName || request.tenantName || 'N/A';
  const displayEmail = request.email || request.tenantEmail || 'N/A';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Use !flex to override DialogContent's default "grid" display so footer stays visible */}
      <DialogContent className="sm:max-w-[500px] bg-card border-border max-h-[85vh] overflow-hidden !flex !flex-col">
        <DialogHeader className="flex-shrink-0">
          <DialogTitle className="text-foreground flex items-center gap-2">
            <Phone className="w-5 h-5" />
            Review Phone Number Request
          </DialogTitle>
          <DialogDescription className="text-muted-foreground">
            Review and approve or reject this phone number request.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto space-y-4 py-4 pr-2">
          {/* Request Details */}
          <div className="space-y-3 p-4 rounded-lg bg-secondary">
            <div className="flex items-center gap-3">
              <Building2 className="w-4 h-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Business Name</p>
                <p className="text-sm font-medium text-foreground">
                  {displayBusinessName}
                </p>
              </div>
            </div>
            
            <div className="flex items-center gap-3">
              <Badge variant="outline" className="border-border">
                {request.businessType || 'Other'}
              </Badge>
            </div>

            <div className="flex items-center gap-3">
              <Mail className="w-4 h-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Requester Email</p>
                <p className="text-sm text-foreground">
                  {displayEmail}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <Calendar className="w-4 h-4 text-muted-foreground" />
              <div>
                <p className="text-xs text-muted-foreground">Requested Date</p>
                <p className="text-sm text-foreground">
                  {request.createdAt ? format(new Date(request.createdAt), 'MMM dd, yyyy HH:mm') : 'N/A'}
                </p>
              </div>
            </div>

            {request.notes && (
              <div className="flex items-start gap-3">
                <FileText className="w-4 h-4 text-muted-foreground mt-0.5" />
                <div>
                  <p className="text-xs text-muted-foreground">Request Notes</p>
                  <p className="text-sm text-foreground">
                    {request.notes}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* Phone Number Input */}
          <div className="space-y-2">
            <Label htmlFor="phoneNumber" className="text-foreground">
              Twilio Phone Number <span className="text-red-400">*</span>
            </Label>
            <Input
              id="phoneNumber"
              placeholder="+14155551234"
              value={phoneNumber}
              onChange={handlePhoneChange}
              className="bg-secondary border-border text-foreground font-mono"
            />
            {phoneError && (
              <p className="text-xs text-red-400">{phoneError}</p>
            )}
            <p className="text-xs text-muted-foreground">
              Auto-formats to E.164 (e.g., 4155551234 → +14155551234)
            </p>
          </div>

          {/* Admin Notes */}
          <div className="space-y-2">
            <Label htmlFor="adminNotes" className="text-foreground">
              Admin Notes (optional)
            </Label>
            <Textarea
              id="adminNotes"
              placeholder="Add any notes about this request..."
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
              className="bg-secondary border-border text-foreground min-h-[60px]"
            />
          </div>
        </div>

        <DialogFooter className="flex-shrink-0 flex flex-row justify-start gap-2 pt-4 border-t border-border">
          <Button
            variant="outline"
            onClick={handleReject}
            disabled={isApproving || isRejecting}
            className="border-red-500/30 text-red-400 hover:bg-red-500/10"
          >
            {isRejecting ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Rejecting...
              </>
            ) : (
              'Reject Request'
            )}
          </Button>
          <Button
            onClick={handleApprove}
            disabled={isApproving || isRejecting}
            className="bg-green-600 hover:bg-green-700 text-white"
          >
            {isApproving ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Approving...
              </>
            ) : (
              'Approve & Assign'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
