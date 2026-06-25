import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Settings2, Loader2, CheckCircle2, XCircle, AlertCircle } from 'lucide-react';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/skeleton';
import { toast } from 'sonner';
import { tenants as tenantsApi, crmConfig, CRMConfigData } from '@/lib/api';

type CRMProvider = 'none' | 'gohighlevel' | 'healow';

const PROVIDER_OPTIONS = [
  { value: 'none', label: 'None' },
  { value: 'gohighlevel', label: 'GoHighLevel' },
  { value: 'healow', label: 'Healow' },
] as const;

export default function TenantCRM() {
  const { id: tenantId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Fetch tenant info
  const { data: tenant, isLoading: tenantLoading } = useQuery({
    queryKey: ['tenant', tenantId],
    queryFn: () => tenantsApi.get(String(tenantId)),
    enabled: !!tenantId,
  });

  // Fetch current CRM config
  const { data: crmData, isLoading: crmLoading } = useQuery({
    queryKey: ['crm-config', tenantId],
    queryFn: () => crmConfig.get(String(tenantId)),
    enabled: !!tenantId,
  });

  // Form state
  const [provider, setProvider] = useState<CRMProvider>('none');
  const [apiKey, setApiKey] = useState('');
  const [locationId, setLocationId] = useState('');
  const [endpoint, setEndpoint] = useState('');
  const [syncEnabled, setSyncEnabled] = useState(false);
  const [syncContacts, setSyncContacts] = useState(true);
  const [syncCalls, setSyncCalls] = useState(true);
  const [syncAppointments, setSyncAppointments] = useState(true);

  // Load config into form when data arrives
  useEffect(() => {
    if (crmData) {
      setProvider(crmData.provider || 'none');
      setApiKey(crmData.apiKey || '');
      setLocationId(crmData.locationId || '');
      setEndpoint(crmData.endpoint || '');
      setSyncEnabled(crmData.syncEnabled || false);
      setSyncContacts(crmData.syncContacts ?? true);
      setSyncCalls(crmData.syncCalls ?? true);
      setSyncAppointments(crmData.syncAppointments ?? true);
    }
  }, [crmData]);

  // Update mutation
  const updateMutation = useMutation({
    mutationFn: (config: Partial<CRMConfigData>) => crmConfig.update(String(tenantId), config),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['crm-config', tenantId] });
      toast.success('CRM configuration saved successfully');
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Failed to save CRM configuration');
    },
  });

  // Test connection mutation
  const testMutation = useMutation({
    mutationFn: () => crmConfig.test(String(tenantId)),
    onSuccess: (result) => {
      if (result.success) {
        toast.success('CRM connection successful!');
      } else {
        toast.error(result.error || result.message || 'CRM connection failed');
      }
    },
    onError: (error: Error) => {
      toast.error(error.message || 'CRM connection test failed');
    },
  });

  const handleProviderChange = (value: CRMProvider) => {
    if (value === 'none') {
      setProvider('none');
      setApiKey('');
      setLocationId('');
      setEndpoint('');
      setSyncEnabled(false);
    } else {
      setProvider(value);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateMutation.mutate({
      provider: provider === 'none' ? 'none' : provider,
      apiKey: provider === 'none' ? '' : apiKey,
      locationId: provider === 'none' ? '' : locationId,
      endpoint: provider === 'none' ? null : (endpoint || null),
      syncEnabled,
      syncContacts,
      syncCalls,
      syncAppointments,
    });
  };

  const handleTestConnection = () => {
    testMutation.mutate();
  };

  const isLoading = tenantLoading || crmLoading;
  const isProviderSelected = provider !== 'none';
  const canSave = !isProviderSelected || (apiKey && locationId);

  if (isLoading) {
    return (
      <AdminLayout>
        <div className="space-y-6">
          <Skeleton className="h-12 w-64" />
          <Card className="bg-card border-border">
            <CardHeader>
              <Skeleton className="h-6 w-48" />
              <Skeleton className="h-4 w-72" />
            </CardHeader>
            <CardContent className="space-y-4">
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
              <Skeleton className="h-10 w-full" />
            </CardContent>
          </Card>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => navigate(`/admin/tenants/${tenantId}`)}
            className="text-muted-foreground"
          >
            <ArrowLeft className="w-5 h-5" />
          </Button>
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              CRM Integration
            </h1>
            <p className="text-muted-foreground">
              Configure CRM for {tenant?.businessName || tenant?.name || 'Tenant'}
            </p>
          </div>
        </div>

        {/* CRM Configuration Form */}
        <Card className="bg-card border-border">
          <CardHeader>
            <div className="flex items-center gap-2">
              <Settings2 className="h-5 w-5 text-primary" />
              <CardTitle className="text-foreground">CRM Configuration</CardTitle>
            </div>
            <CardDescription className="text-muted-foreground">
              Configure automatic data syncing to the tenant's CRM system
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Provider Selection */}
              <div className="space-y-2">
                <Label className="text-foreground">CRM Provider</Label>
                <Select value={provider} onValueChange={handleProviderChange}>
                  <SelectTrigger className="bg-secondary border-border text-foreground">
                    <SelectValue placeholder="Select provider" />
                  </SelectTrigger>
                  <SelectContent className="bg-card border-border">
                    {PROVIDER_OPTIONS.map(option => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {isProviderSelected && (
                <>
                  {/* API Key */}
                  <div className="space-y-2">
                    <Label className="text-foreground">API Key</Label>
                    <Input
                      type="password"
                      placeholder="Enter API key"
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      className="bg-secondary border-border text-foreground"
                      required
                    />
                  </div>

                  {/* Location ID */}
                  <div className="space-y-2">
                    <Label className="text-foreground">
                      {provider === 'gohighlevel' ? 'Location ID' : 'Practice ID'}
                    </Label>
                    <Input
                      type="text"
                      placeholder={provider === 'gohighlevel' ? 'Enter Location ID' : 'Enter Practice ID'}
                      value={locationId}
                      onChange={(e) => setLocationId(e.target.value)}
                      className="bg-secondary border-border text-foreground"
                      required
                    />
                  </div>

                  {/* Custom Endpoint (Optional) */}
                  <div className="space-y-2">
                    <Label className="text-foreground">Custom Endpoint (Optional)</Label>
                    <Input
                      type="text"
                      placeholder="https://api.custom-endpoint.com/v1"
                      value={endpoint}
                      onChange={(e) => setEndpoint(e.target.value)}
                      className="bg-secondary border-border text-foreground"
                    />
                    <p className="text-xs text-muted-foreground">
                      Leave empty to use the default endpoint
                    </p>
                  </div>

                  {/* Sync Options */}
                  <div className="space-y-4 pt-4 border-t border-border">
                    <Label className="text-foreground font-medium">Sync Options</Label>
                    
                    <div className="flex items-center gap-3">
                      <Checkbox
                        id="sync-enabled"
                        checked={syncEnabled}
                        onCheckedChange={(checked) => setSyncEnabled(!!checked)}
                      />
                      <Label htmlFor="sync-enabled" className="font-medium text-foreground cursor-pointer">
                        Enable CRM Syncing
                      </Label>
                    </div>

                    <div className="flex items-center gap-3 pl-6">
                      <Checkbox
                        id="sync-contacts"
                        checked={syncContacts}
                        onCheckedChange={(checked) => setSyncContacts(!!checked)}
                        disabled={!syncEnabled}
                      />
                      <Label htmlFor="sync-contacts" className="text-foreground cursor-pointer">
                        Sync Contacts
                      </Label>
                    </div>

                    <div className="flex items-center gap-3 pl-6">
                      <Checkbox
                        id="sync-calls"
                        checked={syncCalls}
                        onCheckedChange={(checked) => setSyncCalls(!!checked)}
                        disabled={!syncEnabled}
                      />
                      <Label htmlFor="sync-calls" className="text-foreground cursor-pointer">
                        Sync Call Logs
                      </Label>
                    </div>

                    <div className="flex items-center gap-3 pl-6">
                      <Checkbox
                        id="sync-appointments"
                        checked={syncAppointments}
                        onCheckedChange={(checked) => setSyncAppointments(!!checked)}
                        disabled={!syncEnabled}
                      />
                      <Label htmlFor="sync-appointments" className="text-foreground cursor-pointer">
                        Sync Appointments
                      </Label>
                    </div>
                  </div>

                  {/* Test Connection Button */}
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleTestConnection}
                    disabled={testMutation.isPending || !apiKey || !locationId}
                    className="w-full border-border text-foreground"
                  >
                    {testMutation.isPending ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Testing Connection...
                      </>
                    ) : (
                      'Test Connection'
                    )}
                  </Button>
                </>
              )}

              {/* Save Button */}
              <Button
                type="submit"
                disabled={updateMutation.isPending || !canSave}
                className="w-full bg-primary hover:bg-primary/90"
              >
                {updateMutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : (
                  'Save CRM Configuration'
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
