import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  Settings,
  Bot,
  Key,
  Bell,
  Shield,
  CreditCard,
  Save,
  Eye,
  EyeOff,
  Plus,
  Trash2,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import AdminLayout from '@/components/layouts/AdminLayout';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export default function SystemSettings() {
  const [showApiKeys, setShowApiKeys] = useState<Record<string, boolean>>({});
  const [isLoading, setIsLoading] = useState(false);

  // Platform Config
  const [platformConfig, setPlatformConfig] = useState({
    defaultLanguage: 'en',
    defaultConfidenceThreshold: 80,
    rateLimitPerMinute: 60,
    featureFlags: {
      multiLanguage: true,
      advancedAnalytics: true,
      customBranding: false,
      webhooks: true,
    },
  });

  // API Keys
  const [apiKeys, setApiKeys] = useState({
    openai: 'sk-xxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    elevenlabs: 'xi-xxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    twilioSid: 'AC-xxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    twilioAuth: 'xxxxxxxxxxxxxxxxxxxxxxxxxxxx',
    stripe: 'sk_live_xxxxxxxxxxxxxxxxxxxxxxxxxxxx',
  });

  // Notifications
  const [notifications, setNotifications] = useState({
    newTenantSignups: true,
    highErrorRates: true,
    systemDowntime: true,
    billingIssues: true,
    slackWebhook: '',
  });

  // Security
  const [security, setSecurity] = useState({
    twoFactorRequired: false,
    sessionTimeout: 30,
    ipWhitelist: [] as string[],
    auditLogRetention: 90,
  });

  const handleSave = async () => {
    setIsLoading(true);
    await new Promise((r) => setTimeout(r, 1000));
    toast.success('Settings saved successfully');
    setIsLoading(false);
  };

  const toggleApiKeyVisibility = (key: string) => {
    setShowApiKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const maskApiKey = (key: string) => {
    if (key.length <= 8) return '••••••••';
    return key.slice(0, 4) + '••••••••••••' + key.slice(-4);
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">System Settings</h1>
            <p className="text-muted-foreground">
              Configure platform-wide settings and integrations
            </p>
          </div>
          <Button
            onClick={handleSave}
            disabled={isLoading}
            className="bg-primary hover:bg-primary/90"
          >
            {isLoading ? (
              <span className="flex items-center gap-2">
                <motion.span animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}>
                  ⏳
                </motion.span>
                Saving...
              </span>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" />
                Save Changes
              </>
            )}
          </Button>
        </div>

        <Tabs defaultValue="platform" className="space-y-6">
          <TabsList className="bg-secondary border border-border">
            <TabsTrigger value="platform" className="data-[state=active]:bg-primary data-[state=active]:text-white">
              <Settings className="w-4 h-4 mr-2" />
              Platform
            </TabsTrigger>
            <TabsTrigger value="api" className="data-[state=active]:bg-primary data-[state=active]:text-white">
              <Key className="w-4 h-4 mr-2" />
              API Keys
            </TabsTrigger>
            <TabsTrigger value="notifications" className="data-[state=active]:bg-primary data-[state=active]:text-white">
              <Bell className="w-4 h-4 mr-2" />
              Notifications
            </TabsTrigger>
            <TabsTrigger value="security" className="data-[state=active]:bg-primary data-[state=active]:text-white">
              <Shield className="w-4 h-4 mr-2" />
              Security
            </TabsTrigger>
            <TabsTrigger value="billing" className="data-[state=active]:bg-primary data-[state=active]:text-white">
              <CreditCard className="w-4 h-4 mr-2" />
              Billing
            </TabsTrigger>
          </TabsList>

          {/* Platform Config */}
          <TabsContent value="platform">
            <div className="grid gap-6">
              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="text-foreground">Default AI Settings</CardTitle>
                  <CardDescription className="text-muted-foreground">
                    These settings apply to new tenants by default
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <Label className="text-foreground">Default Language</Label>
                      <Select
                        value={platformConfig.defaultLanguage}
                        onValueChange={(v) => setPlatformConfig({ ...platformConfig, defaultLanguage: v })}
                      >
                        <SelectTrigger className="bg-secondary border-border text-foreground">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="bg-card border-border">
                          <SelectItem value="en">English</SelectItem>
                          <SelectItem value="es">Spanish</SelectItem>
                          <SelectItem value="zh">Chinese</SelectItem>
                          <SelectItem value="fr">French</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-foreground">Rate Limit (req/min)</Label>
                      <Input
                        type="number"
                        value={platformConfig.rateLimitPerMinute}
                        onChange={(e) => setPlatformConfig({ ...platformConfig, rateLimitPerMinute: parseInt(e.target.value) })}
                        className="bg-secondary border-border text-foreground"
                      />
                    </div>
                  </div>

                  <div className="space-y-4">
                    <Label className="text-foreground">
                      Default Confidence Threshold: {platformConfig.defaultConfidenceThreshold}%
                    </Label>
                    <Slider
                      value={[platformConfig.defaultConfidenceThreshold]}
                      onValueChange={([v]) => setPlatformConfig({ ...platformConfig, defaultConfidenceThreshold: v })}
                      max={100}
                      step={5}
                    />
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="text-foreground">Feature Flags</CardTitle>
                  <CardDescription className="text-muted-foreground">
                    Enable or disable platform features globally
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {Object.entries(platformConfig.featureFlags).map(([key, enabled]) => (
                    <div key={key} className="flex items-center justify-between p-4 rounded-lg bg-secondary">
                      <div>
                        <p className="font-medium text-foreground capitalize">
                          {key.replace(/([A-Z])/g, ' $1').trim()}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {enabled ? 'Enabled for all tenants' : 'Disabled globally'}
                        </p>
                      </div>
                      <Switch
                        checked={enabled}
                        onCheckedChange={(v) =>
                          setPlatformConfig({
                            ...platformConfig,
                            featureFlags: { ...platformConfig.featureFlags, [key]: v },
                          })
                        }
                      />
                    </div>
                  ))}
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* API Keys */}
          <TabsContent value="api">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground">Master API Keys</CardTitle>
                <CardDescription className="text-muted-foreground">
                  Platform-wide API credentials. These are used as defaults for all tenants.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {[
                  { key: 'openai', label: 'OpenAI API Key', placeholder: 'sk-...' },
                  { key: 'elevenlabs', label: 'ElevenLabs API Key', placeholder: 'xi-...' },
                  { key: 'twilioSid', label: 'Twilio Account SID', placeholder: 'AC-...' },
                  { key: 'twilioAuth', label: 'Twilio Auth Token', placeholder: 'Auth token' },
                  { key: 'stripe', label: 'Stripe Secret Key', placeholder: 'sk_live_...' },
                ].map(({ key, label, placeholder }) => (
                  <div key={key} className="space-y-2">
                    <Label className="text-foreground">{label}</Label>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Input
                          type={showApiKeys[key] ? 'text' : 'password'}
                          value={showApiKeys[key] ? apiKeys[key as keyof typeof apiKeys] : maskApiKey(apiKeys[key as keyof typeof apiKeys])}
                          onChange={(e) => setApiKeys({ ...apiKeys, [key]: e.target.value })}
                          placeholder={placeholder}
                          className="bg-secondary border-border text-foreground pr-10 font-mono"
                        />
                      </div>
                      <Button
                        variant="outline"
                        size="icon"
                        onClick={() => toggleApiKeyVisibility(key)}
                        className="border-border text-foreground"
                      >
                        {showApiKeys[key] ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </Button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Notifications */}
          <TabsContent value="notifications">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground">Email Alerts</CardTitle>
                <CardDescription className="text-muted-foreground">
                  Configure which events trigger admin email notifications
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {[
                  { key: 'newTenantSignups', label: 'New Tenant Signups', desc: 'Get notified when a new business registers' },
                  { key: 'highErrorRates', label: 'High Error Rates', desc: 'Alert when error rates exceed threshold' },
                  { key: 'systemDowntime', label: 'System Downtime', desc: 'Immediate notification of outages' },
                  { key: 'billingIssues', label: 'Billing Issues', desc: 'Failed payments and subscription issues' },
                ].map(({ key, label, desc }) => (
                  <div key={key} className="flex items-center justify-between p-4 rounded-lg bg-secondary">
                    <div>
                      <p className="font-medium text-foreground">{label}</p>
                      <p className="text-sm text-muted-foreground">{desc}</p>
                    </div>
                    <Switch
                      checked={notifications[key as keyof typeof notifications] as boolean}
                      onCheckedChange={(v) => setNotifications({ ...notifications, [key]: v })}
                    />
                  </div>
                ))}

                <div className="pt-4 border-t border-border">
                  <Label className="text-foreground">Slack Webhook URL</Label>
                  <Input
                    value={notifications.slackWebhook}
                    onChange={(e) => setNotifications({ ...notifications, slackWebhook: e.target.value })}
                    placeholder="https://hooks.slack.com/services/..."
                    className="mt-2 bg-secondary border-border text-foreground"
                  />
                  <p className="text-sm text-muted-foreground mt-1">
                    Optional: Receive alerts in your Slack workspace
                  </p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Security */}
          <TabsContent value="security">
            <div className="grid gap-6">
              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="text-foreground">Authentication</CardTitle>
                  <CardDescription className="text-muted-foreground">
                    Security settings for admin accounts
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="flex items-center justify-between p-4 rounded-lg bg-secondary">
                    <div>
                      <p className="font-medium text-foreground">Require Two-Factor Authentication</p>
                      <p className="text-sm text-muted-foreground">
                        All admin users must enable 2FA
                      </p>
                    </div>
                    <Switch
                      checked={security.twoFactorRequired}
                      onCheckedChange={(v) => setSecurity({ ...security, twoFactorRequired: v })}
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-foreground">Session Timeout (minutes)</Label>
                    <Input
                      type="number"
                      value={security.sessionTimeout}
                      onChange={(e) => setSecurity({ ...security, sessionTimeout: parseInt(e.target.value) })}
                      className="bg-secondary border-border text-foreground"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label className="text-foreground">Audit Log Retention (days)</Label>
                    <Input
                      type="number"
                      value={security.auditLogRetention}
                      onChange={(e) => setSecurity({ ...security, auditLogRetention: parseInt(e.target.value) })}
                      className="bg-secondary border-border text-foreground"
                    />
                  </div>
                </CardContent>
              </Card>

              <Card className="bg-card border-border">
                <CardHeader>
                  <CardTitle className="text-foreground">IP Whitelist</CardTitle>
                  <CardDescription className="text-muted-foreground">
                    Restrict admin access to specific IP addresses (optional)
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {security.ipWhitelist.map((ip, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <Input
                        value={ip}
                        onChange={(e) => {
                          const updated = [...security.ipWhitelist];
                          updated[idx] = e.target.value;
                          setSecurity({ ...security, ipWhitelist: updated });
                        }}
                        placeholder="192.168.1.1"
                        className="bg-secondary border-border text-foreground font-mono"
                      />
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-red-400 hover:bg-red-500/10"
                        onClick={() => setSecurity({ ...security, ipWhitelist: security.ipWhitelist.filter((_, i) => i !== idx) })}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    variant="outline"
                    onClick={() => setSecurity({ ...security, ipWhitelist: [...security.ipWhitelist, ''] })}
                    className="border-border text-foreground"
                  >
                    <Plus className="w-4 h-4 mr-2" />
                    Add IP Address
                  </Button>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Billing */}
          <TabsContent value="billing">
            <Card className="bg-card border-border">
              <CardHeader>
                <CardTitle className="text-foreground">Billing Configuration</CardTitle>
                <CardDescription className="text-muted-foreground">
                  Configure plan tiers and pricing
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="p-6 rounded-lg bg-orange-500/10 border border-orange-500/20 text-center">
                  <CreditCard className="w-12 h-12 text-orange-400 mx-auto mb-4" />
                  <h3 className="text-lg font-medium text-foreground mb-2">
                    Billing Configuration Coming Soon
                  </h3>
                  <p className="text-muted-foreground">
                    Plan tier management, pricing configuration, and invoice templates will be available in a future update.
                  </p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </AdminLayout>
  );
}
