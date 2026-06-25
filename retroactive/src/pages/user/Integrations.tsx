import { useState } from 'react';
import { motion } from 'framer-motion';
import { 
  Plus, 
  RefreshCw, 
  Settings2, 
  Trash2, 
  Zap, 
  CheckCircle2, 
  XCircle, 
  Clock,
  Sparkles,
  ExternalLink,
  Shield,
  Wifi,
  WifiOff
} from 'lucide-react';
import DashboardLayout from '@/components/layouts/DashboardLayout';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { usePOSIntegrations, usePOSOrders, usePOSInsights, useCreatePOSIntegration, useUpdatePOSIntegration, useDeletePOSIntegration, useSyncPOSOrders, useGeneratePOSInsights, POSProvider } from '@/hooks/usePOSIntegrations';
import { useAuth } from '@/contexts/AuthContext';
import { formatDistanceToNow, format } from 'date-fns';

const PROVIDER_INFO: Record<POSProvider, { name: string; logo: string; description: string }> = {
  square: {
    name: 'Square',
    logo: '⬛',
    description: 'Connect your Square POS to sync orders and inventory',
  },
  clover: {
    name: 'Clover',
    logo: '🍀',
    description: 'Integrate with Clover for seamless order management',
  },
  toast: {
    name: 'Toast',
    logo: '🍞',
    description: 'Sync your Toast restaurant POS data',
  },
  lightspeed: {
    name: 'Lightspeed',
    logo: '⚡',
    description: 'Connect Lightspeed for retail and restaurant',
  },
  shopify: {
    name: 'Shopify',
    logo: '🛒',
    description: 'Integrate your Shopify store orders',
  },
  custom: {
    name: 'Custom API',
    logo: '🔧',
    description: 'Connect any POS with custom API integration',
  },
};

export default function Integrations() {
  const { user } = useAuth();
  const tenantId = user?.tenantId || user?.tenant?.id || '';

  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState<POSProvider>('square');
  const [integrationName, setIntegrationName] = useState('');
  const [apiKey, setApiKey] = useState('');

  const { data: integrations, isLoading: integrationsLoading } = usePOSIntegrations(tenantId);
  const { data: orders, isLoading: ordersLoading } = usePOSOrders(tenantId);
  const { data: insights } = usePOSInsights(tenantId);

  const createIntegration = useCreatePOSIntegration();
  const updateIntegration = useUpdatePOSIntegration();
  const deleteIntegration = useDeletePOSIntegration();
  const syncOrders = useSyncPOSOrders();
  const generateInsights = useGeneratePOSInsights();

  const handleCreateIntegration = () => {
    createIntegration.mutate({
      tenant_id: tenantId,
      provider: selectedProvider,
      name: integrationName || PROVIDER_INFO[selectedProvider].name,
      api_key_encrypted: apiKey,
      is_active: true,
    }, {
      onSuccess: () => {
        setIsAddDialogOpen(false);
        setIntegrationName('');
        setApiKey('');
      },
    });
  };

  const handleSync = (integrationId: string) => {
    syncOrders.mutate({ integrationId, tenantId: tenantId });
  };

  const handleGenerateInsights = () => {
    generateInsights.mutate({ tenantId: tenantId });
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(amount);
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'completed': return 'bg-success/10 text-success';
      case 'pending': return 'bg-warning/10 text-warning';
      case 'cancelled': return 'bg-destructive/10 text-destructive';
      default: return 'bg-muted text-muted-foreground';
    }
  };

  return (
    <DashboardLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-foreground">Integrations</h1>
            <p className="text-muted-foreground">Connect your POS systems and sync orders automatically</p>
          </div>
          <div className="flex gap-2">
            <Button 
              variant="outline" 
              onClick={handleGenerateInsights}
              disabled={generateInsights.isPending}
            >
              <Sparkles className="h-4 w-4 mr-2" />
              Generate AI Insights
            </Button>
            <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
              <DialogTrigger asChild>
                <Button className="gradient-primary">
                  <Plus className="h-4 w-4 mr-2" />
                  Add Integration
                </Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                  <DialogTitle>Add New Integration</DialogTitle>
                  <DialogDescription>
                    Connect a POS system to sync orders and data automatically
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label>Provider</Label>
                    <Select value={selectedProvider} onValueChange={(v) => setSelectedProvider(v as POSProvider)}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {Object.entries(PROVIDER_INFO).map(([key, info]) => (
                          <SelectItem key={key} value={key}>
                            <span className="flex items-center gap-2">
                              <span>{info.logo}</span>
                              <span>{info.name}</span>
                            </span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <p className="text-sm text-muted-foreground">
                      {PROVIDER_INFO[selectedProvider].description}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="name">Integration Name</Label>
                    <Input
                      id="name"
                      placeholder={PROVIDER_INFO[selectedProvider].name}
                      value={integrationName}
                      onChange={(e) => setIntegrationName(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="apiKey">API Key</Label>
                    <Input
                      id="apiKey"
                      type="password"
                      placeholder="Enter your API key"
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setIsAddDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={handleCreateIntegration} disabled={createIntegration.isPending}>
                    {createIntegration.isPending ? 'Creating...' : 'Create Integration'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Tabs */}
        <Tabs defaultValue="integrations" className="space-y-4">
          <TabsList>
            <TabsTrigger value="integrations">Integrations</TabsTrigger>
            <TabsTrigger value="orders">Synced Orders</TabsTrigger>
            <TabsTrigger value="insights">AI Insights</TabsTrigger>
          </TabsList>

          {/* Integrations Tab */}
          <TabsContent value="integrations" className="space-y-4">
            {integrationsLoading ? (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {[1, 2, 3].map((i) => (
                  <Card key={i} className="animate-pulse">
                    <CardHeader className="space-y-2">
                      <div className="h-6 w-32 bg-muted rounded" />
                      <div className="h-4 w-48 bg-muted rounded" />
                    </CardHeader>
                    <CardContent>
                      <div className="h-20 bg-muted rounded" />
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : integrations?.length === 0 ? (
              <Card className="p-12 text-center">
                <div className="flex flex-col items-center gap-4">
                  <div className="p-4 rounded-full bg-muted">
                    <Zap className="h-8 w-8 text-muted-foreground" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-lg">No integrations yet</h3>
                    <p className="text-muted-foreground">Connect your first POS system to start syncing orders</p>
                  </div>
                  <Button onClick={() => setIsAddDialogOpen(true)}>
                    <Plus className="h-4 w-4 mr-2" />
                    Add Your First Integration
                  </Button>
                </div>
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                {integrations?.map((integration) => (
                  <motion.div
                    key={integration.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.3 }}
                  >
                    <Card className="hover-lift">
                      <CardHeader className="pb-3">
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-3">
                            <div className="text-3xl">
                              {PROVIDER_INFO[integration.provider as POSProvider]?.logo || '🔌'}
                            </div>
                            <div>
                              <CardTitle className="text-lg">{integration.name}</CardTitle>
                              <CardDescription className="capitalize">
                                {integration.provider}
                              </CardDescription>
                            </div>
                          </div>
                          <Switch
                            checked={integration.is_active}
                            onCheckedChange={(checked) => 
                              updateIntegration.mutate({ id: integration.id, is_active: checked })
                            }
                          />
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="flex items-center gap-2 text-sm">
                          {integration.is_active ? (
                            <Wifi className="h-4 w-4 text-success" />
                          ) : (
                            <WifiOff className="h-4 w-4 text-muted-foreground" />
                          )}
                          <span className={integration.is_active ? 'text-success' : 'text-muted-foreground'}>
                            {integration.is_active ? 'Connected' : 'Disconnected'}
                          </span>
                        </div>

                        {integration.last_sync_at && (
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <Clock className="h-4 w-4" />
                            <span>
                              Last synced {formatDistanceToNow(new Date(integration.last_sync_at))} ago
                            </span>
                          </div>
                        )}

                        <div className="flex gap-2 pt-2">
                          <Button
                            variant="outline"
                            size="sm"
                            className="flex-1"
                            onClick={() => handleSync(integration.id)}
                            disabled={syncOrders.isPending || !integration.is_active}
                          >
                            <RefreshCw className={`h-4 w-4 mr-2 ${syncOrders.isPending ? 'animate-spin' : ''}`} />
                            Sync Now
                          </Button>
                          <Button variant="ghost" size="sm">
                            <Settings2 className="h-4 w-4" />
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="sm"
                            onClick={() => deleteIntegration.mutate(integration.id)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                ))}
              </div>
            )}
          </TabsContent>

          {/* Orders Tab */}
          <TabsContent value="orders" className="space-y-4">
            {ordersLoading ? (
              <Card className="animate-pulse p-8">
                <div className="h-64 bg-muted rounded" />
              </Card>
            ) : orders?.length === 0 ? (
              <Card className="p-12 text-center">
                <div className="flex flex-col items-center gap-4">
                  <div className="p-4 rounded-full bg-muted">
                    <Clock className="h-8 w-8 text-muted-foreground" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-lg">No synced orders yet</h3>
                    <p className="text-muted-foreground">Orders will appear here after your first sync</p>
                  </div>
                </div>
              </Card>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle>Recent Synced Orders</CardTitle>
                  <CardDescription>Orders imported from your connected POS systems</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-3">
                    {orders?.map((order) => (
                      <motion.div
                        key={order.id}
                        initial={{ opacity: 0, x: -20 }}
                        animate={{ opacity: 1, x: 0 }}
                        className="flex items-center justify-between p-4 rounded-lg border bg-card hover:bg-muted/50 transition-colors"
                      >
                        <div className="flex items-center gap-4">
                          <div className="flex flex-col">
                            <span className="font-medium">{order.order_number || order.external_order_id}</span>
                            <span className="text-sm text-muted-foreground">
                              {order.customer_name || 'Walk-in Customer'}
                            </span>
                          </div>
                        </div>
                        <div className="flex items-center gap-4">
                          <Badge className={getStatusColor(order.status)}>
                            {order.status}
                          </Badge>
                          <div className="text-right">
                            <div className="font-mono font-semibold">
                              {formatCurrency(order.total_amount)}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {format(new Date(order.order_date), 'MMM d, h:mm a')}
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* AI Insights Tab */}
          <TabsContent value="insights" className="space-y-4">
            {insights?.length === 0 ? (
              <Card className="p-12 text-center">
                <div className="flex flex-col items-center gap-4">
                  <div className="p-4 rounded-full bg-accent/10">
                    <Sparkles className="h-8 w-8 text-accent" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-lg">No insights yet</h3>
                    <p className="text-muted-foreground">Generate AI-powered insights from your order data</p>
                  </div>
                  <Button onClick={handleGenerateInsights} disabled={generateInsights.isPending}>
                    <Sparkles className="h-4 w-4 mr-2" />
                    Generate Insights
                  </Button>
                </div>
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {insights?.map((insight) => (
                  <motion.div
                    key={insight.id}
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 0.3 }}
                  >
                    <Card className="h-full">
                      <CardHeader>
                        <div className="flex items-center gap-2">
                          <Sparkles className="h-5 w-5 text-accent" />
                          <CardTitle className="text-lg">{insight.title}</CardTitle>
                        </div>
                        <CardDescription>
                          Generated {formatDistanceToNow(new Date(insight.created_at))} ago
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="prose prose-sm dark:prose-invert max-w-none">
                          <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                            {insight.content}
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  </motion.div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </DashboardLayout>
  );
}
