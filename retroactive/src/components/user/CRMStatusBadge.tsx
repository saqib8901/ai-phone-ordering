import { CheckCircle2, AlertCircle, Settings2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useQuery } from '@tanstack/react-query';
import { crmConfig } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';

export function CRMStatusBadge() {
  const { user } = useAuth();
  const tenantId = user?.tenantId || user?.tenant?.id;

  const { data: config, isLoading } = useQuery({
    queryKey: ['crm-status', tenantId],
    queryFn: () => crmConfig.get(String(tenantId)),
    enabled: !!tenantId,
  });

  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Settings2 className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-lg">CRM Integration</CardTitle>
          </div>
          <CardDescription>View your CRM connection status</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-4 w-3/4" />
        </CardContent>
      </Card>
    );
  }

  const isConnected = config?.provider && config.provider !== 'none' && config.syncEnabled;
  const providerName = config?.provider === 'gohighlevel' ? 'GoHighLevel' : 
                       config?.provider === 'healow' ? 'Healow' : 
                       config?.provider || 'None';

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings2 className="h-5 w-5 text-primary" />
            <CardTitle className="text-lg">CRM Integration</CardTitle>
          </div>
          {isConnected ? (
            <div className="flex items-center gap-1.5 text-xs font-medium text-green-600 dark:text-green-500">
              <CheckCircle2 className="h-4 w-4" />
              <span>Connected</span>
            </div>
          ) : (
            <div className="flex items-center gap-1.5 text-xs font-medium text-yellow-600 dark:text-yellow-500">
              <AlertCircle className="h-4 w-4" />
              <span>Not Configured</span>
            </div>
          )}
        </div>
        <CardDescription>View your CRM connection status</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isConnected ? (
          <div className="p-4 bg-green-50 dark:bg-green-500/10 rounded-lg border border-green-200 dark:border-green-500/30">
            <div className="flex items-center gap-2 mb-2">
              <CheckCircle2 className="h-5 w-5 text-green-600 dark:text-green-500" />
              <span className="font-medium text-green-700 dark:text-green-400">
                Connected to {providerName}
              </span>
            </div>
            <p className="text-sm text-green-600 dark:text-green-400/80">
              Call data is automatically syncing to your CRM.
            </p>
          </div>
        ) : (
          <div className="p-4 bg-muted/50 rounded-lg border border-border">
            <div className="flex items-center gap-2 mb-2">
              <AlertCircle className="h-5 w-5 text-muted-foreground" />
              <span className="font-medium text-foreground">No CRM Connected</span>
            </div>
            <p className="text-sm text-muted-foreground">
              CRM integration has not been configured for your account.
            </p>
          </div>
        )}
        
        <p className="text-sm text-muted-foreground bg-muted/30 p-3 rounded-md">
          Contact your administrator to configure CRM integration for your account.
        </p>
      </CardContent>
    </Card>
  );
}
