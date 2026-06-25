import { AlertCircle, Clock } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

interface PendingApprovalBannerProps {
  status?: string;
}

export function PendingApprovalBanner({ status }: PendingApprovalBannerProps) {
  if (status !== 'pending') return null;

  return (
    <Alert className="border-warning/50 bg-warning/10">
      <Clock className="h-4 w-4 text-warning" />
      <AlertTitle className="text-warning">Account Pending Approval</AlertTitle>
      <AlertDescription className="text-warning/80">
        Your account is pending admin approval. You'll be notified once activated and a phone number is assigned.
      </AlertDescription>
    </Alert>
  );
}