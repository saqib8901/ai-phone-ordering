import { useState, useEffect } from 'react';
import { Bot, ChevronDown, ChevronUp, Loader2, Save, Calculator, UtensilsCrossed, Stethoscope, Scissors, Building2, type LucideIcon } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { toast } from 'sonner';
import { AgentTemplate, agentTemplates as agentTemplatesApi, tenants as tenantsApi } from '@/lib/api';

// Map template keys to Lucide icons
const TEMPLATE_ICONS: Record<string, LucideIcon> = {
  cpa: Calculator,
  restaurant: UtensilsCrossed,
  dental: Stethoscope,
  salon: Scissors,
  general: Building2,
};

function TemplateIcon({ templateKey, className }: { templateKey: string; className?: string }) {
  const Icon = TEMPLATE_ICONS[templateKey] || Bot;
  return <Icon className={className} />;
}

// Hardcoded fallback templates - always available
const FALLBACK_TEMPLATES: AgentTemplate[] = [
  {
    key: 'cpa',
    name: 'CPA Firm Receptionist',
    icon: 'cpa',
    description: 'Perfect for accounting and CPA firms. Books tax consultations, handles client inquiries, and manages appointment scheduling.',
    exampleInteraction: 'Hello! Thank you for calling Smith & Associates CPA. I can help you schedule a tax consultation, answer questions about our services, or connect you with your accountant. How may I assist you today?',
  },
  {
    key: 'restaurant',
    name: 'Restaurant Receptionist',
    icon: 'restaurant',
    description: 'Perfect for restaurants. Handles reservations, takeout orders, and menu inquiries.',
    exampleInteraction: 'Hi, thank you for calling Bella Italia! I can help you with reservations, takeout orders, or answer questions about our menu. How can I assist you today?',
  },
  {
    key: 'dental',
    name: 'Dental Receptionist',
    icon: 'dental',
    description: 'Ideal for dental offices. Books appointments, handles new patient inquiries, and manages schedule changes.',
    exampleInteraction: 'Hello! Thank you for calling Bright Smiles Dental. I can help you schedule an appointment, check your existing appointments, or answer questions about our services. How may I help you?',
  },
  {
    key: 'salon',
    name: 'Salon Booking Assistant',
    icon: 'salon',
    description: 'Great for salons and spas. Manages bookings, describes services, and handles appointment changes.',
    exampleInteraction: 'Hi there! Thanks for calling Luxe Salon & Spa. I can book appointments, tell you about our services, or help with any changes to existing bookings. What can I do for you today?',
  },
  {
    key: 'general',
    name: 'General Business',
    icon: 'general',
    description: 'Versatile option for any business type. Customizable for your specific needs.',
    exampleInteraction: 'Hello and thank you for calling! I can help you with scheduling, answer questions about our services, or connect you with the right person. How can I assist you?',
  },
];

interface AgentSelectionCardProps {
  tenantId: string;
  currentTemplate?: string;
  currentPrompt?: string;
  loading?: boolean;
  onSaved: () => void;
}

export function AgentSelectionCard({
  tenantId,
  currentTemplate,
  currentPrompt,
  loading,
  onSaved,
}: AgentSelectionCardProps) {
  // Use fallback templates immediately - no API needed for basic functionality
  const [templates, setTemplates] = useState<AgentTemplate[]>(FALLBACK_TEMPLATES);
  const [selectedTemplate, setSelectedTemplate] = useState(currentTemplate || 'restaurant');
  const [customPrompt, setCustomPrompt] = useState(currentPrompt || '');
  const [exampleOpen, setExampleOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    // Try to load from API, but we already have fallbacks
    loadTemplates();
  }, []);

  useEffect(() => {
    if (currentTemplate) setSelectedTemplate(currentTemplate);
    if (currentPrompt) setCustomPrompt(currentPrompt);
  }, [currentTemplate, currentPrompt]);

  const loadTemplates = async () => {
    try {
      const data = await agentTemplatesApi.list();
      if (data && data.length > 0) {
        // Merge API templates with fallback templates (keeping CPA and others not from API)
        const apiKeys = new Set(data.map(t => t.key));
        const missingFallbacks = FALLBACK_TEMPLATES.filter(t => !apiKeys.has(t.key));
        setTemplates([...missingFallbacks, ...data]);
      }
    } catch (error) {
      console.log('Using fallback templates');
      // Already using fallback templates, no action needed
    }
  };

  const selectedTemplateData = templates.find((t) => t.key === selectedTemplate);

  const handleSave = async () => {
    if (!selectedTemplate) {
      toast.error('Please select an agent type');
      return;
    }

    if (!tenantId || tenantId === 'undefined') {
      toast.error('Unable to save: missing account information. Please log in again.');
      return;
    }

    setIsSaving(true);
    try {
      const result = await tenantsApi.updateAgentTemplate(tenantId, selectedTemplate, customPrompt || undefined);
      if (result.success) {
        toast.success('Agent settings saved!');
        onSaved();
      } else {
        toast.error(result.message || 'Failed to save agent settings.');
      }
    } catch (error: any) {
      console.error('Save error:', error);
      toast.error(error.message || 'Failed to save agent settings. Please try again.');
    } finally {
      setIsSaving(false);
    }
  };

  if (loading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Bot className="w-5 h-5" />
            AI Agent Type
          </CardTitle>
        </CardHeader>
        <CardContent className="flex items-center justify-center py-8">
          <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Bot className="w-5 h-5" />
          AI Agent Type
        </CardTitle>
        <CardDescription>Choose the AI personality for your business</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2">
          <Label>Agent Template</Label>
          <Select value={selectedTemplate} onValueChange={setSelectedTemplate}>
            <SelectTrigger className="bg-background">
              <SelectValue placeholder="Select an agent type">
                {selectedTemplateData && (
                  <span className="flex items-center gap-2">
                    <TemplateIcon templateKey={selectedTemplateData.key} className="w-4 h-4" />
                    <span>{selectedTemplateData.name}</span>
                  </span>
                )}
              </SelectValue>
            </SelectTrigger>
            <SelectContent
              className="bg-background border border-border shadow-xl z-[9999]"
              position="popper"
              sideOffset={4}
            >
              {templates.map((template) => (
                <SelectItem
                  key={template.key}
                  value={template.key}
                  className="cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <TemplateIcon templateKey={template.key} className="w-4 h-4" />
                    <span>{template.name}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {selectedTemplateData && (
          <div className="space-y-3 p-4 bg-muted/50 rounded-lg border">
            <div className="flex items-center gap-2">
              <TemplateIcon templateKey={selectedTemplateData.key} className="w-5 h-5 text-primary" />
              <span className="font-medium">{selectedTemplateData.name}</span>
            </div>
            <p className="text-sm text-muted-foreground">
              {selectedTemplateData.description}
            </p>

            <Collapsible open={exampleOpen} onOpenChange={setExampleOpen}>
              <CollapsibleTrigger asChild>
                <Button variant="ghost" size="sm" className="w-full justify-between">
                  Example interaction
                  {exampleOpen ? (
                    <ChevronUp className="w-4 h-4" />
                  ) : (
                    <ChevronDown className="w-4 h-4" />
                  )}
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent className="pt-2">
                <div className="p-3 bg-background rounded-md border text-sm italic text-muted-foreground">
                  "{selectedTemplateData.exampleInteraction}"
                </div>
              </CollapsibleContent>
            </Collapsible>
          </div>
        )}

        <div className="space-y-2">
          <Label>Custom Instructions (optional)</Label>
          <Textarea
            placeholder="Add specific details about your business..."
            value={customPrompt}
            onChange={(e) => setCustomPrompt(e.target.value)}
            className="min-h-[80px] resize-none"
          />
        </div>

        <Button
          onClick={handleSave}
          disabled={isSaving || !selectedTemplate}
          className="w-full gradient-primary"
        >
          {isSaving ? (
            <>
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              Saving...
            </>
          ) : (
            <>
              <Save className="w-4 h-4 mr-2" />
              Save Agent Settings
            </>
          )}
        </Button>
      </CardContent>
    </Card>
  );
}