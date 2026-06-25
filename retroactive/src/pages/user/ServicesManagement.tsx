import { useState, useEffect, useCallback } from 'react';
import { Plus, Search, Edit2, Trash2, Package, Loader2 } from 'lucide-react';
import { AppLayout } from '@/components/AppLayout';
import { EmptyState } from '@/components/EmptyState';
import { useBusiness } from '@/contexts/BusinessContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Switch } from '@/components/ui/switch';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { toast } from 'sonner';
import { menu, MenuItem } from '@/lib/api';
import { cn } from '@/lib/utils';

const serviceCategories = [
  { id: 'all', label: 'All' },
  { id: 'main', label: 'Main' },
  { id: 'appetizer', label: 'Appetizers' },
  { id: 'dessert', label: 'Desserts' },
  { id: 'beverage', label: 'Beverages' },
  { id: 'side', label: 'Sides' },
  { id: 'haircut', label: 'Haircuts' },
  { id: 'color', label: 'Color' },
  { id: 'treatment', label: 'Treatment' },
  { id: 'styling', label: 'Styling' },
  { id: 'repair', label: 'Repair' },
  { id: 'installation', label: 'Installation' },
  { id: 'maintenance', label: 'Maintenance' },
];

export default function ServicesManagement() {
  const { terminology, isServiceBusiness } = useBusiness();
  const [services, setServices] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingService, setEditingService] = useState<MenuItem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({ name: '', description: '', price: '', category: '', is_available: true });

  const fetchServices = useCallback(async () => {
    try {
      setLoading(true);
      const items = await menu.list();
      setServices(items);
    } catch (error: any) {
      toast.error(error.message || 'Failed to load menu items');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchServices();
  }, [fetchServices]);

  const filteredServices = services.filter((s) => {
    const matchesSearch = s.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesCategory = selectedCategory === 'all' || s.category === selectedCategory;
    return matchesSearch && matchesCategory;
  });

  const formatCurrency = (value: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value);

  const handleOpenModal = (service?: MenuItem) => {
    if (service) {
      setEditingService(service);
      setFormData({ name: service.name, description: service.description, price: service.price.toString(), category: service.category, is_available: service.is_available });
    } else {
      setEditingService(null);
      setFormData({ name: '', description: '', price: '', category: '', is_available: true });
    }
    setIsModalOpen(true);
  };

  const handleSubmit = async () => {
    if (!formData.name || !formData.price || !formData.category) { toast.error('Please fill required fields'); return; }
    setSubmitting(true);
    try {
      if (editingService) {
        await menu.update(editingService.id, {
          name: formData.name,
          description: formData.description,
          price: parseFloat(formData.price),
          category: formData.category as MenuItem['category'],
          is_available: formData.is_available,
        });
        toast.success(`${terminology.service} updated`);
      } else {
        await menu.create({
          name: formData.name,
          description: formData.description,
          price: parseFloat(formData.price),
          category: formData.category,
          is_available: formData.is_available,
        });
        toast.success(`${terminology.service} created`);
      }
      setIsModalOpen(false);
      await fetchServices();
    } catch (error: any) {
      toast.error(error.message || `Failed to ${editingService ? 'update' : 'create'} ${terminology.service.toLowerCase()}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggle = async (s: MenuItem) => {
    const newAvailable = !s.is_available;
    try {
      await menu.update(s.id, { is_available: newAvailable });
      toast.success(`${s.name} is now ${newAvailable ? 'available' : 'unavailable'}`);
      await fetchServices();
    } catch (error: any) {
      toast.error(error.message || 'Failed to update availability');
    }
  };

  const handleDelete = async (s: MenuItem) => {
    try {
      await menu.delete(s.id);
      toast.success('Deleted');
      await fetchServices();
    } catch (error: any) {
      toast.error(error.message || 'Failed to delete');
    }
  };

  if (loading) {
    return (
      <AppLayout>
        <div className="flex items-center justify-center h-64">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      </AppLayout>
    );
  }

  return (
    <AppLayout>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div><h1 className="text-2xl lg:text-3xl font-bold">{terminology.services}</h1><p className="text-muted-foreground mt-1">Manage your {terminology.services.toLowerCase()}</p></div>
          <Button className="gradient-primary" onClick={() => handleOpenModal()}><Plus className="w-4 h-4 mr-2" />Add {terminology.service}</Button>
        </div>
        <div className="flex flex-col sm:flex-row gap-4">
          <div className="relative flex-1 max-w-md"><Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" /><Input placeholder={`Search...`} value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} className="pl-10" /></div>
          <div className="flex gap-2 flex-wrap">{serviceCategories.filter(c => c.id === 'all' || services.some(s => s.category === c.id)).map((c) => (<Button key={c.id} variant={selectedCategory === c.id ? 'default' : 'outline'} size="sm" onClick={() => setSelectedCategory(c.id)} className={cn(selectedCategory === c.id && 'gradient-primary')}>{c.label}</Button>))}</div>
        </div>
        {filteredServices.length === 0 ? <EmptyState icon={<Package className="w-8 h-8 text-muted-foreground" />} title={`No ${terminology.services.toLowerCase()} found`} action={!searchQuery && <Button onClick={() => handleOpenModal()}><Plus className="w-4 h-4 mr-2" />Add {terminology.service}</Button>} /> : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredServices.map((s) => (
              <Card key={s.id} className={cn('h-full hover:shadow-lg transition-shadow', !s.is_available && 'opacity-60')}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between mb-3"><Badge variant="secondary">{s.category}</Badge><Switch checked={s.is_available} onCheckedChange={() => handleToggle(s)} /></div>
                  <h3 className="font-semibold text-lg mb-1">{s.name}</h3><p className="text-sm text-muted-foreground mb-3 line-clamp-2">{s.description}</p>
                  <div className="flex items-center justify-between mb-4"><span className="text-xl font-bold font-mono text-primary">{formatCurrency(s.price)}</span></div>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" className="flex-1" onClick={() => handleOpenModal(s)}><Edit2 className="w-3.5 h-3.5 mr-1" />Edit</Button>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="outline" size="sm" className="text-destructive"><Trash2 className="w-3.5 h-3.5" /></Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Delete {s.name}?</AlertDialogTitle>
                          <AlertDialogDescription>This action cannot be undone. This will permanently delete this {terminology.service.toLowerCase()}.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancel</AlertDialogCancel>
                          <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => handleDelete(s)}>Delete</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
      <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
        <DialogContent><DialogHeader><DialogTitle>{editingService ? 'Edit' : 'Add'} {terminology.service}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2"><Label>Name *</Label><Input value={formData.name} onChange={(e) => setFormData({ ...formData, name: e.target.value })} /></div>
            <div className="space-y-2"><Label>Description</Label><Textarea value={formData.description} onChange={(e) => setFormData({ ...formData, description: e.target.value })} rows={2} /></div>
            <div className="grid grid-cols-2 gap-4"><div className="space-y-2"><Label>Price *</Label><Input type="number" value={formData.price} onChange={(e) => setFormData({ ...formData, price: e.target.value })} /></div><div className="space-y-2"><Label>Category *</Label><Select value={formData.category} onValueChange={(v) => setFormData({ ...formData, category: v })}><SelectTrigger><SelectValue placeholder="Select..." /></SelectTrigger><SelectContent>{serviceCategories.filter(c => c.id !== 'all').map((c) => (<SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>))}</SelectContent></Select></div></div>
          </div>
          <DialogFooter><Button variant="outline" onClick={() => setIsModalOpen(false)}>Cancel</Button><Button className="gradient-primary" onClick={handleSubmit} disabled={submitting}>{submitting && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}{editingService ? 'Save' : 'Add'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}
