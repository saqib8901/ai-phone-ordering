import { useBusiness } from '@/contexts/BusinessContext';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { AlertTriangle, MapPin, Clock, Camera, User, Home, Calendar } from 'lucide-react';

interface IndustryFieldsProps {
  values: Record<string, any>;
  onChange: (key: string, value: any) => void;
  mode?: 'booking' | 'service';
}

// Restaurant Fields
export function RestaurantFields({ values, onChange }: IndustryFieldsProps) {
  return (
    <div className="space-y-4 p-4 bg-muted/50 rounded-lg border border-dashed">
      <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <Badge variant="outline" className="text-xs">Restaurant</Badge>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Table/Order #</Label>
          <Input placeholder="Table 5 or #1234" value={values.tableNumber || ''} onChange={(e) => onChange('tableNumber', e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label>Tip Amount</Label>
          <Input type="number" step="0.01" placeholder="0.00" value={values.tipAmount || ''} onChange={(e) => onChange('tipAmount', e.target.value)} />
        </div>
      </div>
      <div className="space-y-2">
        <Label className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5" />Delivery Address</Label>
        <Textarea placeholder="Enter delivery address..." value={values.deliveryAddress || ''} onChange={(e) => onChange('deliveryAddress', e.target.value)} rows={2} />
      </div>
      <div className="space-y-2">
        <Label>Special Instructions</Label>
        <Textarea placeholder="Allergies, preferences, cooking instructions..." value={values.specialInstructions || ''} onChange={(e) => onChange('specialInstructions', e.target.value)} rows={2} />
      </div>
    </div>
  );
}

// Beauty Fields (Barbershop, Salon, Pet Groomer)
export function BeautyFields({ values, onChange }: IndustryFieldsProps) {
  const { terminology } = useBusiness();
  
  return (
    <div className="space-y-4 p-4 bg-muted/50 rounded-lg border border-dashed">
      <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <Badge variant="outline" className="text-xs">Beauty & Grooming</Badge>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label className="flex items-center gap-2"><User className="w-3.5 h-3.5" />{terminology.worker} Assignment</Label>
          <Select value={values.assignedWorker || ''} onValueChange={(v) => onChange('assignedWorker', v)}>
            <SelectTrigger><SelectValue placeholder={`Select ${terminology.worker.toLowerCase()}...`} /></SelectTrigger>
            <SelectContent>
              <SelectItem value="john">John</SelectItem>
              <SelectItem value="sarah">Sarah</SelectItem>
              <SelectItem value="mike">Mike</SelectItem>
              <SelectItem value="any">Any Available</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label className="flex items-center gap-2"><Clock className="w-3.5 h-3.5" />Duration</Label>
          <Select value={values.duration || ''} onValueChange={(v) => onChange('duration', v)}>
            <SelectTrigger><SelectValue placeholder="Select duration..." /></SelectTrigger>
            <SelectContent>
              {[15, 30, 45, 60, 75, 90, 120].map(m => (
                <SelectItem key={m} value={m.toString()}>{m < 60 ? `${m} min` : `${m/60}h${m%60 ? ` ${m%60}m` : ''}`}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="flex items-center justify-between">
        <div className="space-y-0.5">
          <Label className="flex items-center gap-2"><User className="w-3.5 h-3.5" />Preferred {terminology.worker}</Label>
          <p className="text-xs text-muted-foreground">Remember for future bookings</p>
        </div>
        <Switch checked={values.isPreferred || false} onCheckedChange={(v) => onChange('isPreferred', v)} />
      </div>
      <div className="space-y-2">
        <Label className="flex items-center gap-2"><Camera className="w-3.5 h-3.5" />Before/After Photos</Label>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" size="sm" className="h-20 border-dashed">
            <div className="text-center"><Camera className="w-5 h-5 mx-auto mb-1 text-muted-foreground" /><span className="text-xs">Before</span></div>
          </Button>
          <Button variant="outline" size="sm" className="h-20 border-dashed">
            <div className="text-center"><Camera className="w-5 h-5 mx-auto mb-1 text-muted-foreground" /><span className="text-xs">After</span></div>
          </Button>
        </div>
      </div>
    </div>
  );
}

// Field Service Fields (HVAC, Plumber, Auto Repair)
export function FieldServiceFields({ values, onChange }: IndustryFieldsProps) {
  const { terminology } = useBusiness();
  
  return (
    <div className="space-y-4 p-4 bg-muted/50 rounded-lg border border-dashed">
      <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <Badge variant="outline" className="text-xs">Field Service</Badge>
      </div>
      <div className="flex items-center justify-between p-3 bg-warning/10 rounded-lg border border-warning/20">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-warning" />
          <div><p className="text-sm font-medium">Emergency Call</p><p className="text-xs text-muted-foreground">Priority dispatch</p></div>
        </div>
        <Switch checked={values.isEmergency || false} onCheckedChange={(v) => onChange('isEmergency', v)} />
      </div>
      <div className="space-y-2">
        <Label className="flex items-center gap-2"><MapPin className="w-3.5 h-3.5" />Service Address</Label>
        <Textarea placeholder="Enter service location..." value={values.serviceAddress || ''} onChange={(e) => onChange('serviceAddress', e.target.value)} rows={2} />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label className="flex items-center gap-2"><User className="w-3.5 h-3.5" />{terminology.worker}</Label>
          <Select value={values.assignedTech || ''} onValueChange={(v) => onChange('assignedTech', v)}>
            <SelectTrigger><SelectValue placeholder="Assign..." /></SelectTrigger>
            <SelectContent>
              <SelectItem value="tech1">Mike Johnson</SelectItem>
              <SelectItem value="tech2">Dave Smith</SelectItem>
              <SelectItem value="tech3">Bob Wilson</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label className="flex items-center gap-2"><Clock className="w-3.5 h-3.5" />Est. Completion</Label>
          <Input type="datetime-local" value={values.estimatedCompletion || ''} onChange={(e) => onChange('estimatedCompletion', e.target.value)} />
        </div>
      </div>
      <div className="space-y-2">
        <Label>Parts/Materials Cost</Label>
        <Input type="number" step="0.01" placeholder="0.00" value={values.partsCost || ''} onChange={(e) => onChange('partsCost', e.target.value)} />
      </div>
      <div className="space-y-2">
        <Label className="flex items-center gap-2"><Camera className="w-3.5 h-3.5" />Before/After Photos</Label>
        <div className="grid grid-cols-2 gap-2">
          <Button variant="outline" size="sm" className="h-20 border-dashed">
            <div className="text-center"><Camera className="w-5 h-5 mx-auto mb-1 text-muted-foreground" /><span className="text-xs">Before</span></div>
          </Button>
          <Button variant="outline" size="sm" className="h-20 border-dashed">
            <div className="text-center"><Camera className="w-5 h-5 mx-auto mb-1 text-muted-foreground" /><span className="text-xs">After</span></div>
          </Button>
        </div>
      </div>
    </div>
  );
}

// Cleaning Service Fields
export function CleaningFields({ values, onChange }: IndustryFieldsProps) {
  return (
    <div className="space-y-4 p-4 bg-muted/50 rounded-lg border border-dashed">
      <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        <Badge variant="outline" className="text-xs">Cleaning Service</Badge>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label className="flex items-center gap-2"><Home className="w-3.5 h-3.5" />Property Size</Label>
          <Select value={values.propertySize || ''} onValueChange={(v) => onChange('propertySize', v)}>
            <SelectTrigger><SelectValue placeholder="Select size..." /></SelectTrigger>
            <SelectContent>
              <SelectItem value="studio">Studio/1BR</SelectItem>
              <SelectItem value="small">2-3 Bedrooms</SelectItem>
              <SelectItem value="medium">4-5 Bedrooms</SelectItem>
              <SelectItem value="large">6+ Bedrooms</SelectItem>
              <SelectItem value="commercial">Commercial</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label className="flex items-center gap-2"><Calendar className="w-3.5 h-3.5" />Frequency</Label>
          <Select value={values.frequency || ''} onValueChange={(v) => onChange('frequency', v)}>
            <SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger>
            <SelectContent>
              <SelectItem value="once">One-time</SelectItem>
              <SelectItem value="weekly">Weekly</SelectItem>
              <SelectItem value="biweekly">Bi-weekly</SelectItem>
              <SelectItem value="monthly">Monthly</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Bedrooms</Label>
          <Input type="number" min="0" placeholder="0" value={values.bedrooms || ''} onChange={(e) => onChange('bedrooms', e.target.value)} />
        </div>
        <div className="space-y-2">
          <Label>Bathrooms</Label>
          <Input type="number" min="0" step="0.5" placeholder="0" value={values.bathrooms || ''} onChange={(e) => onChange('bathrooms', e.target.value)} />
        </div>
      </div>
      <div className="space-y-2">
        <Label>Special Requests</Label>
        <Textarea placeholder="Deep clean fridge, organize closets, etc..." value={values.specialRequests || ''} onChange={(e) => onChange('specialRequests', e.target.value)} rows={2} />
      </div>
    </div>
  );
}

// Main wrapper component
export function IndustrySpecificFields(props: IndustryFieldsProps) {
  const { businessCategory } = useBusiness();
  
  switch (businessCategory) {
    case 'restaurant':
      return <RestaurantFields {...props} />;
    case 'beauty':
      return <BeautyFields {...props} />;
    case 'field_service':
      return <FieldServiceFields {...props} />;
    case 'cleaning':
      return <CleaningFields {...props} />;
    default:
      return null;
  }
}
