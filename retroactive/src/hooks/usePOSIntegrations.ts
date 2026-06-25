import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { toast } from 'sonner';

export type POSProvider = 'square' | 'clover' | 'toast' | 'lightspeed' | 'shopify' | 'custom';

export interface POSIntegration {
  id: string;
  tenant_id: string;
  provider: POSProvider;
  name: string;
  api_key_encrypted?: string;
  api_secret_encrypted?: string;
  webhook_url?: string;
  settings?: Record<string, unknown>;
  is_active: boolean;
  last_sync_at?: string;
  created_at: string;
  updated_at: string;
}

export interface POSOrder {
  id: string;
  tenant_id: string;
  integration_id: string;
  external_order_id: string;
  order_number?: string;
  status: string;
  source?: string;
  customer_name?: string;
  customer_email?: string;
  customer_phone?: string;
  items?: unknown[];
  subtotal_amount?: number;
  tax_amount?: number;
  discount_amount?: number;
  total_amount: number;
  currency: string;
  payment_method?: string;
  payment_status?: string;
  order_date: string;
  notes?: string;
  raw_data?: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface POSInsight {
  id: string;
  tenant_id: string;
  integration_id?: string;
  insight_type: string;
  title: string;
  content: string;
  data?: Record<string, unknown>;
  created_at: string;
}

export interface POSSyncJob {
  id: string;
  integration_id: string;
  job_type: string;
  status: string;
  started_at?: string;
  completed_at?: string;
  records_processed: number;
  records_failed: number;
  error_message?: string;
  created_at: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const fromTable = (table: string) => (supabase as any).from(table);

export function usePOSIntegrations(tenantId?: string) {
  return useQuery({
    queryKey: ['pos-integrations', tenantId],
    queryFn: async () => {
      let query = fromTable('pos_integrations')
        .select('*')
        .order('created_at', { ascending: false });

      if (tenantId) {
        query = query.eq('tenant_id', tenantId);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data || []) as POSIntegration[];
    },
    enabled: !!tenantId,
  });
}

export function usePOSOrders(tenantId?: string, integrationId?: string) {
  return useQuery({
    queryKey: ['pos-orders', tenantId, integrationId],
    queryFn: async () => {
      let query = fromTable('pos_orders')
        .select('*')
        .order('order_date', { ascending: false })
        .limit(100);

      if (tenantId) {
        query = query.eq('tenant_id', tenantId);
      }
      if (integrationId) {
        query = query.eq('integration_id', integrationId);
      }

      const { data, error } = await query;
      if (error) throw error;
      return (data || []) as POSOrder[];
    },
    enabled: !!tenantId,
  });
}

export function usePOSInsights(tenantId?: string) {
  return useQuery({
    queryKey: ['pos-insights', tenantId],
    queryFn: async () => {
      const { data, error } = await fromTable('pos_insights')
        .select('*')
        .eq('tenant_id', tenantId!)
        .order('created_at', { ascending: false })
        .limit(10);

      if (error) throw error;
      return (data || []) as POSInsight[];
    },
    enabled: !!tenantId,
  });
}

export function usePOSSyncJobs(integrationId?: string) {
  return useQuery({
    queryKey: ['pos-sync-jobs', integrationId],
    queryFn: async () => {
      const { data, error } = await fromTable('pos_sync_jobs')
        .select('*')
        .eq('integration_id', integrationId!)
        .order('created_at', { ascending: false })
        .limit(20);

      if (error) throw error;
      return (data || []) as POSSyncJob[];
    },
    enabled: !!integrationId,
  });
}

export function useCreatePOSIntegration() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (integration: Partial<POSIntegration>) => {
      const { data, error } = await fromTable('pos_integrations')
        .insert(integration)
        .select()
        .single();

      if (error) throw error;
      return data as POSIntegration;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pos-integrations'] });
      toast.success('Integration created successfully');
    },
    onError: (error: Error) => {
      toast.error(`Failed to create integration: ${error.message}`);
    },
  });
}

export function useUpdatePOSIntegration() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, ...updates }: Partial<POSIntegration> & { id: string }) => {
      const { data, error } = await fromTable('pos_integrations')
        .update(updates)
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data as POSIntegration;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pos-integrations'] });
      toast.success('Integration updated successfully');
    },
    onError: (error: Error) => {
      toast.error(`Failed to update integration: ${error.message}`);
    },
  });
}

export function useDeletePOSIntegration() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await fromTable('pos_integrations')
        .delete()
        .eq('id', id);

      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pos-integrations'] });
      toast.success('Integration deleted successfully');
    },
    onError: (error: Error) => {
      toast.error(`Failed to delete integration: ${error.message}`);
    },
  });
}

export function useSyncPOSOrders() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ integrationId, tenantId }: { integrationId: string; tenantId: string }) => {
      const { data, error } = await supabase.functions.invoke('pos-sync', {
        body: { action: 'sync_orders', integrationId, tenantId },
      });

      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['pos-orders'] });
      queryClient.invalidateQueries({ queryKey: ['pos-sync-jobs'] });
      queryClient.invalidateQueries({ queryKey: ['pos-integrations'] });
      toast.success(`Synced ${data.recordsProcessed} orders successfully`);
    },
    onError: (error: Error) => {
      toast.error(`Sync failed: ${error.message}`);
    },
  });
}

export function useGeneratePOSInsights() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ integrationId, tenantId }: { integrationId?: string; tenantId: string }) => {
      const { data, error } = await supabase.functions.invoke('pos-sync', {
        body: { action: 'generate_insights', integrationId, tenantId },
      });

      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['pos-insights'] });
      toast.success('AI insights generated successfully');
    },
    onError: (error: Error) => {
      toast.error(`Failed to generate insights: ${error.message}`);
    },
  });
}
