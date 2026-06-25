-- Create POS integration tables with proper RLS policies

-- 1. POS Integrations table (stores API credentials)
CREATE TABLE public.pos_integrations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  provider TEXT NOT NULL,
  name TEXT NOT NULL,
  api_key_encrypted TEXT,
  api_secret_encrypted TEXT,
  webhook_url TEXT,
  settings JSONB DEFAULT '{}'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT true,
  last_sync_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. POS Orders table (contains customer data)
CREATE TABLE public.pos_orders (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  integration_id UUID NOT NULL REFERENCES public.pos_integrations(id) ON DELETE CASCADE,
  external_order_id TEXT NOT NULL UNIQUE,
  order_number TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  source TEXT,
  customer_name TEXT,
  customer_email TEXT,
  customer_phone TEXT,
  items JSONB DEFAULT '[]'::jsonb,
  subtotal_amount DECIMAL(10,2),
  tax_amount DECIMAL(10,2),
  discount_amount DECIMAL(10,2),
  total_amount DECIMAL(10,2) NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD',
  payment_method TEXT,
  payment_status TEXT,
  order_date TIMESTAMPTZ NOT NULL DEFAULT now(),
  notes TEXT,
  raw_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. POS Insights table (AI-generated business intelligence)
CREATE TABLE public.pos_insights (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  integration_id UUID REFERENCES public.pos_integrations(id) ON DELETE SET NULL,
  insight_type TEXT NOT NULL,
  title TEXT NOT NULL,
  content TEXT NOT NULL,
  data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. POS Sync Jobs table (tracks sync status)
CREATE TABLE public.pos_sync_jobs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  integration_id UUID NOT NULL REFERENCES public.pos_integrations(id) ON DELETE CASCADE,
  job_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  records_processed INTEGER NOT NULL DEFAULT 0,
  records_failed INTEGER NOT NULL DEFAULT 0,
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. POS Audit Log table (security audit trail)
CREATE TABLE public.pos_audit_log (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  tenant_id UUID NOT NULL REFERENCES public.businesses(id) ON DELETE CASCADE,
  integration_id UUID REFERENCES public.pos_integrations(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable RLS on all tables
ALTER TABLE public.pos_integrations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_insights ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_sync_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pos_audit_log ENABLE ROW LEVEL SECURITY;

-- Create helper function to check tenant ownership (avoids recursion)
CREATE OR REPLACE FUNCTION public.user_owns_tenant(p_tenant_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.businesses
    WHERE id = p_tenant_id AND user_id = auth.uid()
  )
$$;

-- RLS Policies for pos_integrations
CREATE POLICY "Users can view own integrations"
  ON public.pos_integrations FOR SELECT
  USING (public.user_owns_tenant(tenant_id));

CREATE POLICY "Users can create own integrations"
  ON public.pos_integrations FOR INSERT
  WITH CHECK (public.user_owns_tenant(tenant_id));

CREATE POLICY "Users can update own integrations"
  ON public.pos_integrations FOR UPDATE
  USING (public.user_owns_tenant(tenant_id));

CREATE POLICY "Users can delete own integrations"
  ON public.pos_integrations FOR DELETE
  USING (public.user_owns_tenant(tenant_id));

-- RLS Policies for pos_orders
CREATE POLICY "Users can view own orders"
  ON public.pos_orders FOR SELECT
  USING (public.user_owns_tenant(tenant_id));

CREATE POLICY "Users can create own orders"
  ON public.pos_orders FOR INSERT
  WITH CHECK (public.user_owns_tenant(tenant_id));

CREATE POLICY "Users can update own orders"
  ON public.pos_orders FOR UPDATE
  USING (public.user_owns_tenant(tenant_id));

CREATE POLICY "Users can delete own orders"
  ON public.pos_orders FOR DELETE
  USING (public.user_owns_tenant(tenant_id));

-- RLS Policies for pos_insights
CREATE POLICY "Users can view own insights"
  ON public.pos_insights FOR SELECT
  USING (public.user_owns_tenant(tenant_id));

CREATE POLICY "Users can create own insights"
  ON public.pos_insights FOR INSERT
  WITH CHECK (public.user_owns_tenant(tenant_id));

CREATE POLICY "Users can delete own insights"
  ON public.pos_insights FOR DELETE
  USING (public.user_owns_tenant(tenant_id));

-- RLS Policies for pos_sync_jobs (through integration ownership)
CREATE POLICY "Users can view own sync jobs"
  ON public.pos_sync_jobs FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.pos_integrations pi
    WHERE pi.id = pos_sync_jobs.integration_id
    AND public.user_owns_tenant(pi.tenant_id)
  ));

-- RLS Policies for pos_audit_log
CREATE POLICY "Users can view own audit logs"
  ON public.pos_audit_log FOR SELECT
  USING (public.user_owns_tenant(tenant_id));

-- Create indexes for performance
CREATE INDEX idx_pos_integrations_tenant ON public.pos_integrations(tenant_id);
CREATE INDEX idx_pos_orders_tenant ON public.pos_orders(tenant_id);
CREATE INDEX idx_pos_orders_integration ON public.pos_orders(integration_id);
CREATE INDEX idx_pos_orders_date ON public.pos_orders(order_date DESC);
CREATE INDEX idx_pos_insights_tenant ON public.pos_insights(tenant_id);
CREATE INDEX idx_pos_sync_jobs_integration ON public.pos_sync_jobs(integration_id);
CREATE INDEX idx_pos_audit_log_tenant ON public.pos_audit_log(tenant_id);

-- Add updated_at triggers
CREATE TRIGGER update_pos_integrations_updated_at
  BEFORE UPDATE ON public.pos_integrations
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER update_pos_orders_updated_at
  BEFORE UPDATE ON public.pos_orders
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();