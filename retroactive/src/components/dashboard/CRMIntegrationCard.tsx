import { useState, useEffect } from 'react';
import { Settings2, CheckCircle2, AlertCircle, XCircle, ChevronDown, ChevronUp, Info, Loader2 } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { crmConfig } from '@/lib/api';

type CRMProvider = 'none' | 'gohighlevel' | 'healow';

interface CRMConfig {
  provider: CRMProvider;
  apiKey: string;
  locationId: string;
  endpoint: string | null;
  syncEnabled: boolean;
  syncContacts: boolean;
  syncCalls: boolean;
  syncAppointments: boolean;
}

interface CRMIntegrationCardProps {
  tenantId: string;
  loading?: boolean;
}

const PROVIDER_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'gohighlevel', label: 'GoHighLevel' },
  { value: 'healow', label: 'Healow' },
] as const;

export function CRMIntegrationCard({ tenantId, loading = false }: CRMIntegrationCardProps) {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'not_configured' | 'failed' | null>(null);

  const [config, setConfig] = useState<CRMConfig>({
    provider: 'none',
    apiKey: '',
    locationId: '',
    endpoint: null,
    syncEnabled: false,
    syncContacts: true,
    syncCalls: true,
    syncAppointments: true,
  });

  // Fetch current CRM config on mount
  useEffect(() => {
    if (!tenantId) return;

    const fetchConfig = async () => {
      try {
        const data = await crmConfig.get(tenantId);
        if (data) {
          setConfig({
            provider: data.provider || 'none',
            apiKey: data.apiKey || '',
            locationId: data.locationId || '',
            endpoint: data.endpoint || null,
            syncEnabled: data.syncEnabled ?? false,
            syncContacts: data.syncContacts ?? true,
            syncCalls: data.syncCalls ?? true,
            syncAppointments: data.syncAppointments ?? true,
          });
          
          // Set connection status based on config
          if (data.provider && data.provider !== 'none' && data.apiKey) {
            setConnectionStatus('connected');
          } else if (data.provider === 'none' || !data.provider) {
            setConnectionStatus('not_configured');
          }
        }
      } catch (error) {
        console.error('Failed to fetch CRM config:', error);
        setConnectionStatus('not_configured');
      } finally {
        setIsLoading(false);
      }
    };

    fetchConfig();
  }, [tenantId]);

  const handleProviderChange = (value: CRMProvider) => {
    if (value === 'none') {
      setConfig({
        provider: 'none',
        apiKey: '',
        locationId: '',
        endpoint: null,
        syncEnabled: false,
        syncContacts: true,
        syncCalls: true,
        syncAppointments: true,
      });
      setConnectionStatus('not_configured');
    } else {
      setConfig(prev => ({ ...prev, provider: value }));
    }
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    try {
      const result = await crmConfig.test(tenantId);
      if (result.success) {
        setConnectionStatus('connected');
        toast({
          title: 'Connection Successful',
          description: result.message || 'Successfully connected to your CRM.',
        });
      } else {
        setConnectionStatus('failed');
        toast({
          title: 'Connection Failed',
          description: result.message || 'Could not connect to your CRM. Please check your credentials.',
          variant: 'destructive',
        });
      }
    } catch (error: any) {
      setConnectionStatus('failed');
      toast({
        title: 'Connection Test Failed',
        description: error.message || 'An error occurred while testing the connection.',
        variant: 'destructive',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await crmConfig.update(tenantId, {
        provider: config.provider,
        apiKey: config.apiKey,
        locationId: config.locationId,
        endpoint: config.endpoint,
        syncEnabled: config.syncEnabled,
        syncContacts: config.syncContacts,
        syncCalls: config.syncCalls,
        syncAppointments: config.syncAppointments,
      });
      
      if (config.provider !== 'none') {
        setConnectionStatus('connected');
      } else {
        setConnectionStatus('not_configured');
      }
      
      toast({
        title: 'Configuration Saved',
        description: 'Your CRM integration settings have been updated.',
      });
    } catch (error: any) {
      toast({
        title: 'Save Failed',
        description: error.message || 'Failed to save CRM configuration.',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const isProviderSelected = config.provider !== 'none';
  const isSaveDisabled = isProviderSelected && (!config.apiKey || !config.locationId);

  if (loading || isLoading) {
    return (
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Settings2 className="h-5 w-5 text-muted-foreground" />
            <CardTitle className="text-lg">CRM Integration</CardTitle>
          </div>
          <CardDescription>Configure automatic data syncing to your CRM</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Settings2 className="h-5 w-5 text-primary" />
            <CardTitle className="text-lg">CRM Integration</CardTitle>
          </div>
          {connectionStatus && (
            <StatusIndicator status={connectionStatus} />
          )}
        </div>
        <CardDescription>Configure automatic data syncing to your CRM</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        {/* Provider Selection */}
        <div className="space-y-2">
          <div className="flex items-center gap-1">
            <Label htmlFor="crm-provider">CRM Provider</Label>
            <HelpTooltip text="Select your CRM provider to automatically sync call data" />
          </div>
          <Select value={config.provider} onValueChange={handleProviderChange}>
            <SelectTrigger id="crm-provider">
              <SelectValue placeholder="Select provider" />
            </SelectTrigger>
            <SelectContent>
              {PROVIDER_OPTIONS.map(option => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Configuration Fields - Show when provider is selected */}
        {isProviderSelected && (
          <>
            {/* API Key */}
            <div className="space-y-2">
              <div className="flex items-center gap-1">
                <Label htmlFor="crm-api-key">API Key</Label>
                <HelpTooltip text="Find this in your CRM dashboard settings" />
              </div>
              <Input
                id="crm-api-key"
                type="password"
                placeholder="Enter your CRM API key"
                value={config.apiKey}
                onChange={(e) => setConfig(prev => ({ ...prev, apiKey: e.target.value }))}
              />
            </div>

            {/* Location ID */}
            <div className="space-y-2">
              <div className="flex items-center gap-1">
                <Label htmlFor="crm-location-id">Location ID</Label>
                <HelpTooltip text={config.provider === 'gohighlevel' ? 'GoHighLevel Location ID' : 'Healow Practice ID'} />
              </div>
              <Input
                id="crm-location-id"
                type="text"
                placeholder="Enter location/practice ID"
                value={config.locationId}
                onChange={(e) => setConfig(prev => ({ ...prev, locationId: e.target.value }))}
              />
            </div>

            {/* Advanced Options */}
            <Collapsible open={showAdvanced} onOpenChange={setShowAdvanced}>
              <CollapsibleTrigger asChild>
                <Button variant="ghost" size="sm" className="w-full justify-between px-0 hover:bg-transparent">
                  <span className="text-sm text-muted-foreground">Advanced Options</span>
                  {showAdvanced ? (
                    <ChevronUp className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <ChevronDown className="h-4 w-4 text-muted-foreground" />
                  )}
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="pt-2">
                <div className="space-y-2">
                  <div className="flex items-center gap-1">
                    <Label htmlFor="crm-endpoint">Custom Endpoint</Label>
                    <HelpTooltip text="Leave empty to use default endpoint" />
                  </div>
                  <Input
                    id="crm-endpoint"
                    type="text"
                    placeholder="https://api.custom-crm.com/v1"
                    value={config.endpoint || ''}
                    onChange={(e) => setConfig(prev => ({ ...prev, endpoint: e.target.value || null }))}
                  />
                </div>
              </CollapsibleContent>
            </Collapsible>

            {/* Sync Options */}
            <div className="space-y-3 pt-2">
              <Label className="text-sm font-medium">Sync Options</Label>
              
              <div className="flex items-start gap-3">
                <Checkbox
                  id="sync-contacts"
                  checked={config.syncContacts}
                  onCheckedChange={(checked) => setConfig(prev => ({ ...prev, syncContacts: !!checked }))}
                />
                <div className="space-y-0.5">
                  <Label htmlFor="sync-contacts" className="font-normal cursor-pointer">
                    Sync Contacts/Patients
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Create or update contacts in CRM after each call
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Checkbox
                  id="sync-calls"
                  checked={config.syncCalls}
                  onCheckedChange={(checked) => setConfig(prev => ({ ...prev, syncCalls: !!checked }))}
                />
                <div className="space-y-0.5">
                  <Label htmlFor="sync-calls" className="font-normal cursor-pointer">
                    Sync Call Logs
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Save call transcripts as notes/activities
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3">
                <Checkbox
                  id="sync-appointments"
                  checked={config.syncAppointments}
                  onCheckedChange={(checked) => setConfig(prev => ({ ...prev, syncAppointments: !!checked }))}
                />
                <div className="space-y-0.5">
                  <Label htmlFor="sync-appointments" className="font-normal cursor-pointer">
                    Sync Appointments
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Create appointments when booked during call
                  </p>
                </div>
              </div>
            </div>

            {/* Master Toggle */}
            <div className="flex items-center justify-between pt-2 pb-1 border-t">
              <div className="space-y-0.5">
                <Label htmlFor="sync-enabled" className="font-medium">Enable CRM Syncing</Label>
                <p className="text-xs text-muted-foreground">
                  When disabled, no data is sent to CRM
                </p>
              </div>
              <Switch
                id="sync-enabled"
                checked={config.syncEnabled}
                onCheckedChange={(checked) => setConfig(prev => ({ ...prev, syncEnabled: checked }))}
              />
            </div>
          </>
        )}

        {/* Action Buttons */}
        <div className="flex gap-2 pt-2">
          {isProviderSelected && (
            <Button
              variant="outline"
              onClick={handleTestConnection}
              disabled={isTesting || !config.apiKey || !config.locationId}
              className="flex-1"
            >
              {isTesting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Testing...
                </>
              ) : (
                'Test Connection'
              )}
            </Button>
          )}
          <Button
            onClick={handleSave}
            disabled={isSaving || isSaveDisabled}
            className={isProviderSelected ? 'flex-1' : 'w-full'}
          >
            {isSaving ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : (
              'Save Configuration'
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function StatusIndicator({ status }: { status: 'connected' | 'not_configured' | 'failed' }) {
  const statusConfig = {
    connected: {
      icon: CheckCircle2,
      label: 'Connected',
      className: 'text-green-600 dark:text-green-500',
    },
    not_configured: {
      icon: AlertCircle,
      label: 'Not Configured',
      className: 'text-yellow-600 dark:text-yellow-500',
    },
    failed: {
      icon: XCircle,
      label: 'Connection Failed',
      className: 'text-red-600 dark:text-red-500',
    },
  };

  const config = statusConfig[status];
  const Icon = config.icon;

  return (
    <div className={`flex items-center gap-1.5 text-xs font-medium ${config.className}`}>
      <Icon className="h-4 w-4" />
      <span>{config.label}</span>
    </div>
  );
}

function HelpTooltip({ text }: { text: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Info className="h-3.5 w-3.5 text-muted-foreground cursor-help" />
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-xs">
        <p className="text-xs">{text}</p>
      </TooltipContent>
    </Tooltip>
  );
}
