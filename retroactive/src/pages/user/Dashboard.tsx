import { useEffect, useState, useCallback } from 'react';
import { Wifi, WifiOff } from 'lucide-react';
import { AppLayout } from '@/components/AppLayout';
import { Badge } from '@/components/ui/badge';
import { useAuth } from '@/contexts/AuthContext';
import { tenants, phoneRequests } from '@/lib/api';
import { useQuery, useQueryClient } from '@tanstack/react-query';

import { SetupProgressCard } from '@/components/dashboard/SetupProgressCard';
import { PhoneRequestCard } from '@/components/dashboard/PhoneRequestCard';
import { AgentSelectionCard } from '@/components/dashboard/AgentSelectionCard';
import { CRMStatusBadge } from '@/components/user/CRMStatusBadge';
import { GoLiveCard } from '@/components/dashboard/GoLiveCard';
import { PendingApprovalBanner } from '@/components/dashboard/PendingApprovalBanner';

// Simple HTTP health check
const checkBackendHealth = async (): Promise<boolean> => {
  try {
    const response = await fetch('https://ai-phone-ordering-tv3y.onrender.com/api/tenants', {
      method: 'HEAD',
      signal: AbortSignal.timeout(5000),
    });
    return response.ok || response.status === 401; // 401 means backend is up but needs auth
  } catch {
    return false;
  }
};

export default function Dashboard() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [isConnected, setIsConnected] = useState(true);

  const tenantId = user?.tenantId || user?.tenant?.id;

  const checkConnection = useCallback(async () => {
    const healthy = await checkBackendHealth();
    setIsConnected(healthy);
  }, []);

  useEffect(() => {
    checkConnection();
    const interval = setInterval(checkConnection, 30000);
    return () => clearInterval(interval);
  }, [checkConnection]);

  // Fetch tenant data
  const { data: tenantData, isLoading: tenantLoading } = useQuery({
    queryKey: ['tenant', tenantId],
    queryFn: () => tenants.get(String(tenantId)),
    enabled: !!tenantId,
  });

  // Fetch phone request
  const { data: phoneRequest, isLoading: phoneRequestLoading, refetch: refetchPhoneRequest } = useQuery({
    queryKey: ['phoneRequest'],
    queryFn: () => phoneRequests.getMyRequest(),
  });

  const isLoading = tenantLoading || phoneRequestLoading;
  const hasPhone = !!tenantData?.twilioPhoneNumber;
  const hasAgent = !!tenantData?.agentTemplateKey;
  const isLive = !!tenantData?.isLive;

  const handleRefresh = () => {
    queryClient.invalidateQueries({ queryKey: ['tenant', tenantId] });
    refetchPhoneRequest();
    checkConnection();
  };

  return (
    <AppLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl lg:text-3xl font-bold">
              Welcome back, {user?.name?.split(' ')[0] || 'there'}!
            </h1>
            <p className="text-muted-foreground mt-1">
              {user?.businessName || 'Your AI Receptionist Dashboard'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Badge 
              variant={isConnected ? 'default' : 'secondary'} 
              className={`gap-1 w-fit cursor-pointer ${isConnected ? 'bg-green-600 hover:bg-green-700' : ''}`}
              onClick={handleRefresh}
            >
              {isConnected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
              {isConnected ? 'Connected' : 'Reconnecting...'}
            </Badge>
          </div>
        </div>

        {/* Pending Approval Banner */}
        <PendingApprovalBanner status={tenantData?.status} />

        {/* Dashboard Cards Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <SetupProgressCard
            hasPhone={hasPhone}
            hasAgent={hasAgent}
            isLive={isLive}
            loading={isLoading}
          />

          <PhoneRequestCard
            phoneRequest={phoneRequest || null}
            twilioPhone={tenantData?.twilioPhoneNumber || null}
            loading={isLoading}
            tenantId={String(tenantId)}
            onRequestSubmitted={handleRefresh}
          />

          <AgentSelectionCard
            tenantId={String(tenantId)}
            currentTemplate={tenantData?.agentTemplateKey}
            currentPrompt={tenantData?.customPrompt}
            loading={isLoading}
            onSaved={handleRefresh}
          />

          <CRMStatusBadge />

          <GoLiveCard
            tenantId={String(tenantId)}
            hasPhone={hasPhone}
            hasAgent={hasAgent}
            isLive={isLive}
            loading={isLoading}
            onGoLive={handleRefresh}
          />
        </div>
      </div>
    </AppLayout>
  );
}
