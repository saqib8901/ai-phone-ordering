import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { 
  Calculator, 
  Utensils, 
  Building, 
  Scissors, 
  Loader2,
  Save,
  Eye,
  EyeOff,
  Webhook
} from 'lucide-react';
import { toast } from 'sonner';
import { tenantSettings } from '@/lib/api';

function stripBearerPrefix(value: string): string {
  const trimmed = value.trim();
  return trimmed.toLowerCase().startsWith('bearer ') ? trimmed.slice(7).trim() : trimmed;
}

// Tooth icon component since lucide doesn't have one
const ToothIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
    <path d="M12 2C9 2 7 4 7 7c0 2-1 4-2 6s-1 5 1 7c1 1 2 2 3 2s2-1 3-4c1 3 2 4 3 4s2-1 3-2c2-2 2-5 1-7s-2-4-2-6c0-3-2-5-5-5z"/>
  </svg>
);

const AGENT_TEMPLATES = [
  { key: 'cpa', name: 'CPA Firm Receptionist', icon: Calculator, description: 'Books tax consultations, handles inquiries' },
  { key: 'restaurant', name: 'Restaurant Receptionist', icon: Utensils, description: 'Takes orders, handles delivery' },
  { key: 'dental', name: 'Dental Receptionist', icon: ToothIcon, description: 'Books appointments, handles emergencies' },
  { key: 'salon', name: 'Salon Receptionist', icon: Scissors, description: 'Schedules haircuts, spa treatments' },
  { key: 'general', name: 'General Business', icon: Building, description: 'Handles inquiries, transfers calls' }
];

const DAYS = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

interface TenantSettingsPanelProps {
  tenantId: string;
  tenant: {
    id: string;
    agentTemplateKey?: string;
    settings?: any;
  };
  onUpdate?: () => void;
}

interface BusinessHours {
  [key: string]: { open: string; close: string } | 'closed';
}

export function TenantSettingsPanel({ tenantId, tenant, onUpdate }: TenantSettingsPanelProps) {
  // Agent Template state
  const [selectedTemplate, setSelectedTemplate] = useState(tenant.agentTemplateKey || 'general');
  const [savingTemplate, setSavingTemplate] = useState(false);

  // Business Hours state
  const [hours, setHours] = useState<BusinessHours>({});
  const [savingHours, setSavingHours] = useState(false);
  const [loadingSettings, setLoadingSettings] = useState(true);

  // GoHighLevel state
  const [ghlEnabled, setGhlEnabled] = useState(false);
  const [ghlApiKey, setGhlApiKey] = useState('');
  const [ghlLocationId, setGhlLocationId] = useState('');
  const [ghlCalendarId, setGhlCalendarId] = useState('');
  const [showGhlApiKey, setShowGhlApiKey] = useState(false);
  const [savingGhl, setSavingGhl] = useState(false);

  // N8N Webhook state
  const [n8nEnabled, setN8nEnabled] = useState(false);
  const [n8nWebhookUrl, setN8nWebhookUrl] = useState('');
  const [savingN8n, setSavingN8n] = useState(false);

  // Load settings on mount
  useEffect(() => {
    loadTenantSettings();
  }, [tenantId]);

  const loadTenantSettings = async () => {
    setLoadingSettings(true);
    try {
      const settings = await tenantSettings.get(tenantId);
      if (settings) {
        // Parse business hours
        if (settings.business_hours) {
          try {
            const parsed = typeof settings.business_hours === 'string' 
              ? JSON.parse(settings.business_hours) 
              : settings.business_hours;
            setHours(parsed);
          } catch {
            setHours({});
          }
        }

        // GoHighLevel settings
        setGhlEnabled(settings.crm_sync_enabled === 1);
        setGhlApiKey(settings.crm_api_key || '');
        setGhlLocationId(settings.crm_location_id || '');
        
        // Parse settings_json for calendar ID
        if (settings.settings_json) {
          try {
            const parsed = typeof settings.settings_json === 'string' 
              ? JSON.parse(settings.settings_json) 
              : settings.settings_json;
            setGhlCalendarId(parsed.ghl_calendar_id || '');
          } catch {
            // Ignore parse errors
          }
        }

        // N8N settings
        setN8nEnabled(settings.n8n_webhook_enabled === 1);
        setN8nWebhookUrl(settings.n8n_webhook_url || '');
      }
    } catch (error) {
      console.error('Failed to load tenant settings:', error);
    } finally {
      setLoadingSettings(false);
    }
  };

  // Save Agent Template
  const handleSaveTemplate = async () => {
    setSavingTemplate(true);
    try {
      await tenantSettings.updateAgentTemplate(tenantId, selectedTemplate);
      toast.success('Agent template updated successfully');
      onUpdate?.();
    } catch (error: any) {
      toast.error(error.message || 'Failed to update agent template');
    } finally {
      setSavingTemplate(false);
    }
  };

  // Business Hours helpers
  const updateDay = (day: string, field: 'open' | 'close', value: string) => {
    setHours(prev => ({
      ...prev,
      [day]: typeof prev[day] === 'object' ? { ...prev[day] as { open: string; close: string }, [field]: value } : { open: '09:00', close: '17:00', [field]: value }
    }));
  };

  const toggleDay = (day: string, isOpen: boolean) => {
    setHours(prev => ({
      ...prev,
      [day]: isOpen ? { open: '09:00', close: '17:00' } : 'closed'
    }));
  };

  const handleSaveHours = async () => {
    setSavingHours(true);
    try {
      await tenantSettings.update(tenantId, { business_hours: JSON.stringify(hours) });
      toast.success('Business hours updated successfully');
      onUpdate?.();
    } catch (error: any) {
      toast.error(error.message || 'Failed to update business hours');
    } finally {
      setSavingHours(false);
    }
  };

  // Save GoHighLevel settings
  const handleSaveGhl = async () => {
    setSavingGhl(true);
    try {
      await tenantSettings.update(tenantId, {
        crm_provider: 'gohighlevel',
        crm_sync_enabled: ghlEnabled ? 1 : 0,
        crm_api_key: stripBearerPrefix(ghlApiKey),
        crm_location_id: ghlLocationId,
        settings_json: JSON.stringify({
          ghl_calendar_id: ghlCalendarId,
          appointment_duration_minutes: 15
        })
      });
      toast.success('GoHighLevel settings saved successfully');
      onUpdate?.();
    } catch (error: any) {
      toast.error(error.message || 'Failed to save GoHighLevel settings');
    } finally {
      setSavingGhl(false);
    }
  };

  // Save N8N settings
  const handleSaveN8n = async () => {
    setSavingN8n(true);
    try {
      await tenantSettings.update(tenantId, {
        n8n_webhook_enabled: n8nEnabled ? 1 : 0,
        n8n_webhook_url: n8nWebhookUrl
      });
      toast.success('N8N webhook settings saved successfully');
      onUpdate?.();
    } catch (error: any) {
      toast.error(error.message || 'Failed to save N8N webhook settings');
    } finally {
      setSavingN8n(false);
    }
  };

  if (loadingSettings) {
    return (
      <div className="space-y-6">
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-48 w-full" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Agent Template Selector */}
      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-foreground">AI Agent Type</CardTitle>
          <CardDescription className="text-muted-foreground">
            Select the AI agent template for this tenant
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label className="text-foreground">Agent Template</Label>
            <Select value={selectedTemplate} onValueChange={setSelectedTemplate}>
              <SelectTrigger className="bg-secondary border-border text-foreground">
                <SelectValue placeholder="Select agent type" />
              </SelectTrigger>
              <SelectContent className="bg-card border-border">
                {AGENT_TEMPLATES.map(template => (
                  <SelectItem 
                    key={template.key} 
                    value={template.key}
                    className="text-foreground focus:bg-secondary focus:text-foreground"
                  >
                    <div className="flex items-center gap-3">
                      <template.icon className="w-5 h-5 text-primary" />
                      <div>
                        <p className="font-medium">{template.name}</p>
                        <p className="text-xs text-muted-foreground">{template.description}</p>
                      </div>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button 
            onClick={handleSaveTemplate} 
            disabled={savingTemplate}
            className="bg-primary hover:bg-primary/90"
          >
            {savingTemplate ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" />
                Save Agent Type
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Business Hours Editor */}
      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-foreground">Business Hours</CardTitle>
          <CardDescription className="text-muted-foreground">
            Configure when the business is open
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {DAYS.map(day => {
            const dayData = hours[day];
            const isOpen = dayData && dayData !== 'closed';
            const openTime = isOpen && typeof dayData === 'object' ? dayData.open : '09:00';
            const closeTime = isOpen && typeof dayData === 'object' ? dayData.close : '17:00';

            return (
              <div key={day} className="flex items-center gap-4 p-3 rounded-lg bg-secondary">
                <span className="w-24 capitalize font-medium text-foreground">{day}</span>
                <Switch
                  checked={isOpen}
                  onCheckedChange={(checked) => toggleDay(day, checked)}
                />
                {isOpen ? (
                  <div className="flex items-center gap-2">
                    <Input
                      type="time"
                      value={openTime}
                      onChange={(e) => updateDay(day, 'open', e.target.value)}
                      className="w-32 bg-card border-border text-foreground"
                    />
                    <span className="text-muted-foreground">to</span>
                    <Input
                      type="time"
                      value={closeTime}
                      onChange={(e) => updateDay(day, 'close', e.target.value)}
                      className="w-32 bg-card border-border text-foreground"
                    />
                  </div>
                ) : (
                  <span className="text-muted-foreground italic">Closed</span>
                )}
              </div>
            );
          })}
          <Button 
            onClick={handleSaveHours} 
            disabled={savingHours}
            className="bg-primary hover:bg-primary/90"
          >
            {savingHours ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <Save className="w-4 h-4 mr-2" />
                Save Business Hours
              </>
            )}
          </Button>
        </CardContent>
      </Card>

      {/* GoHighLevel Integration */}
      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-foreground">GoHighLevel Integration</CardTitle>
          <CardDescription className="text-muted-foreground">
            Connect to GoHighLevel CRM for appointment booking and contact sync
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-3 rounded-lg bg-secondary">
            <div>
              <p className="font-medium text-foreground">Enable GoHighLevel</p>
              <p className="text-sm text-muted-foreground">
                Sync appointments and contacts with GHL
              </p>
            </div>
            <Switch checked={ghlEnabled} onCheckedChange={setGhlEnabled} />
          </div>

          {ghlEnabled && (
            <>
              <div className="space-y-2">
                <Label className="text-foreground">API Key</Label>
                <div className="relative">
                  <Input
                    type={showGhlApiKey ? 'text' : 'password'}
                    value={ghlApiKey}
                    onChange={(e) => setGhlApiKey(e.target.value)}
                    placeholder="Bearer ghl_..."
                    className="pr-10 bg-secondary border-border text-foreground"
                  />
                  <button
                    type="button"
                    onClick={() => setShowGhlApiKey(!showGhlApiKey)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showGhlApiKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <p className="text-xs text-muted-foreground">
                  Found in GHL Settings → API → API Keys
                </p>
              </div>

              <div className="space-y-2">
                <Label className="text-foreground">Location ID</Label>
                <Input
                  value={ghlLocationId}
                  onChange={(e) => setGhlLocationId(e.target.value)}
                  placeholder="loc_xxx or location ID"
                  className="bg-secondary border-border text-foreground"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-foreground">Calendar ID</Label>
                <Input
                  value={ghlCalendarId}
                  onChange={(e) => setGhlCalendarId(e.target.value)}
                  placeholder="cal_xxx"
                  className="bg-secondary border-border text-foreground"
                />
                <p className="text-xs text-muted-foreground">
                  Found in GHL Calendars → Calendar Settings → Calendar ID
                </p>
              </div>

              <Button 
                onClick={handleSaveGhl} 
                disabled={savingGhl}
                className="bg-primary hover:bg-primary/90"
              >
                {savingGhl ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4 mr-2" />
                    Save GoHighLevel Settings
                  </>
                )}
              </Button>
            </>
          )}
        </CardContent>
      </Card>

      {/* N8N Webhook Settings */}
      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-foreground">
            <Webhook className="w-5 h-5" />
            N8N Webhook Notifications
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            Send appointment bookings and call notifications to N8N workflows
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-3 rounded-lg bg-secondary">
            <div>
              <p className="font-medium text-foreground">Enable N8N Webhooks</p>
              <p className="text-sm text-muted-foreground">
                Send notifications to your N8N instance
              </p>
            </div>
            <Switch checked={n8nEnabled} onCheckedChange={setN8nEnabled} />
          </div>

          {n8nEnabled && (
            <>
              <div className="space-y-2">
                <Label className="text-foreground">Webhook URL</Label>
                <Input
                  type="url"
                  value={n8nWebhookUrl}
                  onChange={(e) => setN8nWebhookUrl(e.target.value)}
                  placeholder="https://your-n8n.com/webhook/..."
                  className="bg-secondary border-border text-foreground"
                />
                <p className="text-xs text-muted-foreground">
                  Receives appointment bookings and message notifications
                </p>
              </div>

              <Button 
                onClick={handleSaveN8n} 
                disabled={savingN8n}
                className="bg-primary hover:bg-primary/90"
              >
                {savingN8n ? (
                  <>
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4 mr-2" />
                    Save Webhook Settings
                  </>
                )}
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
