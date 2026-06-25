import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Building2,
  User,
  Bot,
  Link as LinkIcon,
  CreditCard,
  Save,
  X,
  Plus,
  Trash2,
  Check,
} from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import AdminLayout from '@/components/layouts/AdminLayout';
import { useTenant } from '@/hooks/useAdminData';

const businessTypeLabels: Record<string, string> = {
  restaurant: 'Restaurant',
  barbershop: 'Barbershop',
  salon: 'Salon',
  hvac: 'HVAC',
  plumber: 'Plumber',
  'auto-repair': 'Auto Repair',
  cleaning: 'Cleaning',
  dental: 'Dental',
  other: 'Other',
};

const planLabels: Record<string, string> = {
  free: 'Free',
  starter: 'Starter',
  pro: 'Pro',
  enterprise: 'Enterprise',
};
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

const tabs = [
  { id: 'business', label: 'Business Info', icon: Building2 },
  { id: 'admin', label: 'Admin User', icon: User },
  { id: 'ai', label: 'AI Configuration', icon: Bot },
  { id: 'integrations', label: 'Integrations', icon: LinkIcon },
  { id: 'billing', label: 'Billing', icon: CreditCard },
];

const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const languages = [
  { value: 'en', label: 'English' },
  { value: 'es', label: 'Spanish' },
  { value: 'zh', label: 'Chinese' },
  { value: 'fr', label: 'French' },
  { value: 'de', label: 'German' },
];

const hospitalityStyles = [
  { value: 'cheerful', label: 'Cheerful' },
  { value: 'calm', label: 'Calm' },
  { value: 'upscale', label: 'Upscale' },
  { value: 'professional', label: 'Professional' },
];

export default function TenantForm() {
  const navigate = useNavigate();
  const { id } = useParams();
  const isEditing = !!id;

  // Find existing tenant if editing
  const { data: existingTenant } = useTenant(isEditing ? id! : '');

  const [activeTab, setActiveTab] = useState('business');
  const [isLoading, setIsLoading] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    // Business Info
    businessName: existingTenant?.businessName || '',
    businessType: existingTenant?.businessType || 'restaurant',
    phone: existingTenant?.phone || '',
    email: existingTenant?.email || '',
    address: existingTenant?.address || '',
    operatingHours: days.map((day) => ({
      day,
      isOpen: day !== 'Sunday',
      open: '09:00',
      close: '21:00',
    })),

    // Admin User
    adminEmail: existingTenant?.adminEmail || '',
    adminPassword: '',
    adminName: existingTenant?.adminName || '',
    secondaryEmails: [] as string[],

    // AI Configuration
    language: 'en',
    hospitalityStyle: 'professional',
    confidenceThreshold: 80,
    autoEscalationThreshold: 3,
    escalationPhone: '',

    // Integrations
    twilioPhoneNumber: '',
    openaiApiKey: '',
    elevenLabsApiKey: '',
    stripeEnabled: false,
    webhookUrl: '',

    // Billing
    plan: existingTenant?.plan || 'starter',
    monthlyCallLimit: 1000,
    overageRate: 0.05,
    billingEmail: '',
  });

  const updateFormData = (key: string, value: any) => {
    setFormData((prev) => ({ ...prev, [key]: value }));
  };

  const handleSubmit = async () => {
    setIsLoading(true);

    // Simulate API call
    await new Promise((r) => setTimeout(r, 1500));

    toast.success(isEditing ? 'Tenant updated successfully' : 'Tenant created successfully');
    navigate('/admin/tenants');
  };

  const renderTabContent = () => {
    switch (activeTab) {
      case 'business':
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label className="text-foreground">Business Name *</Label>
                <Input
                  value={formData.businessName}
                  onChange={(e) => updateFormData('businessName', e.target.value)}
                  placeholder="Enter business name"
                  className="bg-secondary border-border text-foreground"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-foreground">Business Type *</Label>
                <Select
                  value={formData.businessType}
                  onValueChange={(v) => updateFormData('businessType', v)}
                >
                  <SelectTrigger className="bg-secondary border-border text-foreground">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-card border-border">
                    {Object.entries(businessTypeLabels).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-foreground">Phone Number *</Label>
                <Input
                  value={formData.phone}
                  onChange={(e) => updateFormData('phone', e.target.value)}
                  placeholder="+1 (555) 000-0000"
                  className="bg-secondary border-border text-foreground"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-foreground">Email</Label>
                <Input
                  type="email"
                  value={formData.email}
                  onChange={(e) => updateFormData('email', e.target.value)}
                  placeholder="contact@business.com"
                  className="bg-secondary border-border text-foreground"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-foreground">Address</Label>
              <Textarea
                value={formData.address}
                onChange={(e) => updateFormData('address', e.target.value)}
                placeholder="Enter full business address"
                className="bg-secondary border-border text-foreground"
              />
            </div>

            {/* Operating Hours */}
            <div className="space-y-4">
              <Label className="text-foreground">Operating Hours</Label>
              <div className="space-y-3">
                {formData.operatingHours.map((schedule, idx) => (
                  <div
                    key={schedule.day}
                    className="flex items-center gap-4 p-3 rounded-lg bg-secondary"
                  >
                    <div className="w-28">
                      <span className="text-sm text-foreground">
                        {schedule.day}
                      </span>
                    </div>
                    <Switch
                      checked={schedule.isOpen}
                      onCheckedChange={(checked) => {
                        const updated = [...formData.operatingHours];
                        updated[idx].isOpen = checked;
                        updateFormData('operatingHours', updated);
                      }}
                    />
                    {schedule.isOpen && (
                      <>
                        <Input
                          type="time"
                          value={schedule.open}
                          onChange={(e) => {
                            const updated = [...formData.operatingHours];
                            updated[idx].open = e.target.value;
                            updateFormData('operatingHours', updated);
                          }}
                          className="w-32 bg-card border-border text-foreground"
                        />
                        <span className="text-muted-foreground">to</span>
                        <Input
                          type="time"
                          value={schedule.close}
                          onChange={(e) => {
                            const updated = [...formData.operatingHours];
                            updated[idx].close = e.target.value;
                            updateFormData('operatingHours', updated);
                          }}
                          className="w-32 bg-card border-border text-foreground"
                        />
                      </>
                    )}
                    {!schedule.isOpen && (
                      <span className="text-sm text-muted-foreground">
                        Closed
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        );

      case 'admin':
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label className="text-foreground">Admin Name *</Label>
                <Input
                  value={formData.adminName}
                  onChange={(e) => updateFormData('adminName', e.target.value)}
                  placeholder="Full name"
                  className="bg-secondary border-border text-foreground"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-foreground">Admin Email *</Label>
                <Input
                  type="email"
                  value={formData.adminEmail}
                  onChange={(e) => updateFormData('adminEmail', e.target.value)}
                  placeholder="admin@business.com"
                  className="bg-secondary border-border text-foreground"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-foreground">
                  Password {isEditing ? '(leave blank to keep current)' : '*'}
                </Label>
                <Input
                  type="password"
                  value={formData.adminPassword}
                  onChange={(e) => updateFormData('adminPassword', e.target.value)}
                  placeholder="••••••••"
                  className="bg-secondary border-border text-foreground"
                />
              </div>
            </div>

            {/* Secondary Emails */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <Label className="text-foreground">Secondary Admin Emails</Label>
                <Button
                  size="sm"
                  variant="outline"
                  className="border-border text-foreground"
                  onClick={() =>
                    updateFormData('secondaryEmails', [...formData.secondaryEmails, ''])
                  }
                >
                  <Plus className="w-4 h-4 mr-1" />
                  Add Email
                </Button>
              </div>
              {formData.secondaryEmails.map((email, idx) => (
                <div key={idx} className="flex items-center gap-2">
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => {
                      const updated = [...formData.secondaryEmails];
                      updated[idx] = e.target.value;
                      updateFormData('secondaryEmails', updated);
                    }}
                    placeholder="email@business.com"
                    className="bg-secondary border-border text-foreground"
                  />
                  <Button
                    size="icon"
                    variant="ghost"
                    className="text-red-400 hover:bg-red-500/10"
                    onClick={() => {
                      const updated = formData.secondaryEmails.filter((_, i) => i !== idx);
                      updateFormData('secondaryEmails', updated);
                    }}
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        );

      case 'ai':
        return (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label className="text-foreground">Language</Label>
                <Select
                  value={formData.language}
                  onValueChange={(v) => updateFormData('language', v)}
                >
                  <SelectTrigger className="bg-secondary border-border text-foreground">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-card border-border">
                    {languages.map((lang) => (
                      <SelectItem key={lang.value} value={lang.value}>
                        {lang.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-foreground">Hospitality Style</Label>
                <Select
                  value={formData.hospitalityStyle}
                  onValueChange={(v) => updateFormData('hospitalityStyle', v)}
                >
                  <SelectTrigger className="bg-secondary border-border text-foreground">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-card border-border">
                    {hospitalityStyles.map((style) => (
                      <SelectItem key={style.value} value={style.value}>
                        {style.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-4">
              <Label className="text-foreground">
                Confidence Threshold: {formData.confidenceThreshold}%
              </Label>
              <Slider
                value={[formData.confidenceThreshold]}
                onValueChange={([v]) => updateFormData('confidenceThreshold', v)}
                max={100}
                step={5}
                className="w-full"
              />
              <p className="text-sm text-muted-foreground">
                Calls below this confidence level will be escalated to a human
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label className="text-foreground">
                  Auto-Escalation Threshold
                </Label>
                <Input
                  type="number"
                  value={formData.autoEscalationThreshold}
                  onChange={(e) =>
                    updateFormData('autoEscalationThreshold', parseInt(e.target.value))
                  }
                  min={1}
                  max={10}
                  className="bg-secondary border-border text-foreground"
                />
                <p className="text-sm text-muted-foreground">
                  Number of confusion instances before escalation
                </p>
              </div>
              <div className="space-y-2">
                <Label className="text-foreground">Escalation Phone Number</Label>
                <Input
                  value={formData.escalationPhone}
                  onChange={(e) => updateFormData('escalationPhone', e.target.value)}
                  placeholder="+1 (555) 000-0000"
                  className="bg-secondary border-border text-foreground"
                />
              </div>
            </div>
          </div>
        );

      case 'integrations':
        return (
          <div className="space-y-6">
            <div className="space-y-2">
              <Label className="text-foreground">Twilio Phone Number</Label>
              <Input
                value={formData.twilioPhoneNumber}
                onChange={(e) => updateFormData('twilioPhoneNumber', e.target.value)}
                placeholder="+1 (555) 000-0000"
                className="bg-secondary border-border text-foreground"
              />
              <p className="text-sm text-muted-foreground">
                Assign a Twilio phone number for this tenant
              </p>
            </div>

            <div className="space-y-2">
              <Label className="text-foreground">
                OpenAI API Key (Optional Override)
              </Label>
              <Input
                type="password"
                value={formData.openaiApiKey}
                onChange={(e) => updateFormData('openaiApiKey', e.target.value)}
                placeholder="sk-..."
                className="bg-secondary border-border text-foreground"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-foreground">
                ElevenLabs API Key (Optional Override)
              </Label>
              <Input
                type="password"
                value={formData.elevenLabsApiKey}
                onChange={(e) => updateFormData('elevenLabsApiKey', e.target.value)}
                placeholder="xi-..."
                className="bg-secondary border-border text-foreground"
              />
            </div>

            <div className="flex items-center justify-between p-4 rounded-lg bg-secondary">
              <div>
                <p className="font-medium text-foreground">
                  Stripe/Square Integration
                </p>
                <p className="text-sm text-muted-foreground">
                  Enable payment processing for this tenant
                </p>
              </div>
              <Switch
                checked={formData.stripeEnabled}
                onCheckedChange={(v) => updateFormData('stripeEnabled', v)}
              />
            </div>

            <div className="space-y-2">
              <Label className="text-foreground">Webhook URL</Label>
              <Input
                value={formData.webhookUrl}
                onChange={(e) => updateFormData('webhookUrl', e.target.value)}
                placeholder="https://..."
                className="bg-secondary border-border text-foreground"
              />
            </div>
          </div>
        );

      case 'billing':
        return (
          <div className="space-y-6">
            <div className="p-4 rounded-lg bg-orange-500/10 border border-orange-500/20">
              <p className="text-sm text-orange-300">
                Billing features are for display only. Full billing integration coming soon.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <Label className="text-foreground">Plan Tier</Label>
                <Select value={formData.plan} onValueChange={(v) => updateFormData('plan', v)}>
                  <SelectTrigger className="bg-secondary border-border text-foreground">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-card border-border">
                    {Object.entries(planLabels).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-foreground">Monthly Call Limit</Label>
                <Input
                  type="number"
                  value={formData.monthlyCallLimit}
                  onChange={(e) => updateFormData('monthlyCallLimit', parseInt(e.target.value))}
                  className="bg-secondary border-border text-foreground"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-foreground">Overage Rate ($/call)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={formData.overageRate}
                  onChange={(e) => updateFormData('overageRate', parseFloat(e.target.value))}
                  className="bg-secondary border-border text-foreground"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-foreground">Billing Email</Label>
                <Input
                  type="email"
                  value={formData.billingEmail}
                  onChange={(e) => updateFormData('billingEmail', e.target.value)}
                  placeholder="billing@business.com"
                  className="bg-secondary border-border text-foreground"
                />
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-foreground">
              {isEditing ? 'Edit Tenant' : 'Create New Tenant'}
            </h1>
            <p className="text-muted-foreground">
              {isEditing
                ? `Editing ${existingTenant?.businessName}`
                : 'Set up a new business on the platform'}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              onClick={() => navigate('/admin/tenants')}
              className="border-border text-foreground"
            >
              <X className="w-4 h-4 mr-2" />
              Cancel
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={isLoading}
              className="bg-primary hover:bg-primary/90"
            >
              {isLoading ? (
                <span className="flex items-center gap-2">
                  <motion.span
                    animate={{ rotate: 360 }}
                    transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}
                  >
                    ⏳
                  </motion.span>
                  Saving...
                </span>
              ) : (
                <>
                  <Save className="w-4 h-4 mr-2" />
                  {isEditing ? 'Update Tenant' : 'Create Tenant'}
                </>
              )}
            </Button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-6">
          {/* Tabs Navigation */}
          <Card className="lg:w-64 bg-card border-border">
            <CardContent className="p-2">
              <nav className="space-y-1">
                {tabs.map((tab) => (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={cn(
                      'w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors',
                      activeTab === tab.id
                        ? 'bg-primary text-white'
                        : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                    )}
                  >
                    <tab.icon className="w-5 h-5" />
                    {tab.label}
                  </button>
                ))}
              </nav>
            </CardContent>
          </Card>

          {/* Form Content */}
          <Card className="flex-1 bg-card border-border">
            <CardHeader>
              <CardTitle className="text-foreground">
                {tabs.find((t) => t.id === activeTab)?.label}
              </CardTitle>
              <CardDescription className="text-muted-foreground">
                Configure the {tabs.find((t) => t.id === activeTab)?.label.toLowerCase()} settings
              </CardDescription>
            </CardHeader>
            <CardContent>
              <AnimatePresence mode="wait">
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.2 }}
                >
                  {renderTabContent()}
                </motion.div>
              </AnimatePresence>
            </CardContent>
          </Card>
        </div>
      </div>
    </AdminLayout>
  );
}
