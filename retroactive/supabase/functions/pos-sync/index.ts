import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY')!;
const openaiApiKey = Deno.env.get('OPENAI_API_KEY');

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    // ========== AUTHENTICATION CHECK ==========
    const authHeader = req.headers.get('Authorization');
    if (!authHeader?.startsWith('Bearer ')) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized: Missing or invalid authorization header' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Create a client with the user's JWT to validate their identity
    const userSupabase = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } }
    });

    // Validate the JWT and get user info
    const { data: { user }, error: userError } = await userSupabase.auth.getUser();
    
    if (userError || !user) {
      console.error('JWT validation failed:', userError);
      return new Response(
        JSON.stringify({ error: 'Unauthorized: Invalid token' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const userId = user.id;
    if (!userId) {
      return new Response(
        JSON.stringify({ error: 'Unauthorized: User ID not found in token' }),
        { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // Parse request body
    const { action, integrationId, tenantId } = await req.json();

    console.log(`POS Sync action: ${action}, integrationId: ${integrationId}, tenantId: ${tenantId}, userId: ${userId}`);

    // ========== AUTHORIZATION CHECK ==========
    // Verify the authenticated user owns the specified tenant (business)
    // Use service client for this check since we need to verify across tables
    const serviceSupabase = createClient(supabaseUrl, supabaseServiceKey);
    
    const { data: business, error: businessError } = await serviceSupabase
      .from('businesses')
      .select('id')
      .eq('id', tenantId)
      .eq('user_id', userId)
      .single();

    if (businessError || !business) {
      console.error('Tenant authorization failed:', businessError);
      return new Response(
        JSON.stringify({ error: 'Forbidden: You do not have access to this tenant' }),
        { status: 403, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    // ========== AUTHORIZED - PROCEED WITH ACTIONS ==========
    // Now use service client for database operations (bypasses RLS for server-side ops)
    const supabase = serviceSupabase;

    switch (action) {
      case 'sync_orders': {
        // Validate integrationId belongs to this tenant
        const { data: integration, error: intError } = await supabase
          .from('pos_integrations')
          .select('*')
          .eq('id', integrationId)
          .eq('tenant_id', tenantId)  // Ensure integration belongs to this tenant
          .single();

        if (intError || !integration) {
          return new Response(
            JSON.stringify({ error: 'Integration not found or access denied' }),
            { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
          );
        }

        // Create sync job
        const { data: syncJob, error: syncError } = await supabase
          .from('pos_sync_jobs')
          .insert({
            integration_id: integrationId,
            job_type: 'orders',
            status: 'running',
            started_at: new Date().toISOString(),
          })
          .select()
          .single();

        if (syncError) throw syncError;

        // Simulate fetching orders from POS (in real implementation, call actual POS API)
        const mockOrders = generateMockOrders(integration.provider, tenantId, integrationId);

        // Insert orders
        let recordsProcessed = 0;
        let recordsFailed = 0;

        for (const order of mockOrders) {
          const { error: orderError } = await supabase
            .from('pos_orders')
            .upsert(order, { onConflict: 'external_order_id' });

          if (orderError) {
            recordsFailed++;
            console.error('Order insert error:', orderError);
          } else {
            recordsProcessed++;
          }
        }

        // Update sync job
        await supabase
          .from('pos_sync_jobs')
          .update({
            status: recordsFailed > 0 ? 'completed_with_errors' : 'completed',
            completed_at: new Date().toISOString(),
            records_processed: recordsProcessed,
            records_failed: recordsFailed,
          })
          .eq('id', syncJob.id);

        // Update integration last sync
        await supabase
          .from('pos_integrations')
          .update({ last_sync_at: new Date().toISOString() })
          .eq('id', integrationId);

        // Log audit with user info
        await supabase.from('pos_audit_log').insert({
          tenant_id: tenantId,
          integration_id: integrationId,
          action: 'sync_orders',
          details: { 
            records_processed: recordsProcessed, 
            records_failed: recordsFailed,
            triggered_by: userId
          },
        });

        return new Response(JSON.stringify({
          success: true,
          syncJobId: syncJob.id,
          recordsProcessed,
          recordsFailed,
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      case 'generate_insights': {
        if (!openaiApiKey) {
          throw new Error('OpenAI API key not configured');
        }

        // If integrationId provided, verify it belongs to this tenant
        if (integrationId) {
          const { data: integration, error: intError } = await supabase
            .from('pos_integrations')
            .select('id')
            .eq('id', integrationId)
            .eq('tenant_id', tenantId)
            .single();

          if (intError || !integration) {
            return new Response(
              JSON.stringify({ error: 'Integration not found or access denied' }),
              { status: 404, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
            );
          }
        }

        // Get recent orders for analysis (only for this tenant)
        const { data: orders, error: ordersError } = await supabase
          .from('pos_orders')
          .select('*')
          .eq('tenant_id', tenantId)
          .order('order_date', { ascending: false })
          .limit(100);

        if (ordersError) throw ordersError;

        // Prepare data for AI analysis
        const orderSummary = {
          totalOrders: orders?.length || 0,
          totalRevenue: orders?.reduce((sum, o) => sum + (o.total_amount || 0), 0) || 0,
          averageOrderValue: orders?.length ? (orders.reduce((sum, o) => sum + (o.total_amount || 0), 0) / orders.length) : 0,
          topItems: getTopItems(orders || []),
          ordersByStatus: groupBy(orders || [], 'status'),
          ordersBySource: groupBy(orders || [], 'source'),
        };

        // Generate AI insights
        const response = await fetch('https://api.openai.com/v1/chat/completions', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${openaiApiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            messages: [
              {
                role: 'system',
                content: 'You are a business analytics expert. Analyze the provided order data and generate actionable insights. Be concise and focus on key trends, opportunities, and recommendations.'
              },
              {
                role: 'user',
                content: `Analyze this order data and provide 3-5 key insights:\n${JSON.stringify(orderSummary, null, 2)}`
              }
            ],
            max_tokens: 500,
          }),
        });

        const aiData = await response.json();
        const insightContent = aiData.choices?.[0]?.message?.content || 'Unable to generate insights';

        // Save insight
        const { data: insight, error: insightError } = await supabase
          .from('pos_insights')
          .insert({
            tenant_id: tenantId,
            integration_id: integrationId,
            insight_type: 'ai_analysis',
            title: 'AI-Generated Order Analysis',
            content: insightContent,
            data: orderSummary,
          })
          .select()
          .single();

        if (insightError) throw insightError;

        // Log audit
        await supabase.from('pos_audit_log').insert({
          tenant_id: tenantId,
          integration_id: integrationId,
          action: 'generate_insights',
          details: { triggered_by: userId },
        });

        return new Response(JSON.stringify({
          success: true,
          insight,
        }), {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      default:
        throw new Error(`Unknown action: ${action}`);
    }
  } catch (error) {
    console.error('POS Sync error:', error);
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    return new Response(JSON.stringify({ error: errorMessage }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});

function generateMockOrders(provider: string, tenantId: string, integrationId: string) {
  const statuses = ['pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled'];
  const sources = ['pos', 'online', 'phone', 'walk_in'];
  const items = [
    { name: 'Burger', price: 12.99 },
    { name: 'Pizza', price: 15.99 },
    { name: 'Salad', price: 9.99 },
    { name: 'Pasta', price: 14.99 },
    { name: 'Coffee', price: 4.99 },
    { name: 'Dessert', price: 7.99 },
  ];

  const orders = [];
  const numOrders = Math.floor(Math.random() * 10) + 5;

  for (let i = 0; i < numOrders; i++) {
    const orderItems = [];
    const numItems = Math.floor(Math.random() * 4) + 1;
    
    for (let j = 0; j < numItems; j++) {
      const item = items[Math.floor(Math.random() * items.length)];
      const quantity = Math.floor(Math.random() * 3) + 1;
      orderItems.push({
        name: item.name,
        quantity,
        unit_price: item.price,
        total: item.price * quantity,
      });
    }

    const subtotal = orderItems.reduce((sum, item) => sum + item.total, 0);
    const tax = subtotal * 0.08;
    const total = subtotal + tax;

    orders.push({
      tenant_id: tenantId,
      integration_id: integrationId,
      external_order_id: `${provider.toUpperCase()}-${Date.now()}-${i}`,
      order_number: `ORD-${String(Math.floor(Math.random() * 10000)).padStart(5, '0')}`,
      status: statuses[Math.floor(Math.random() * statuses.length)],
      source: sources[Math.floor(Math.random() * sources.length)],
      customer_name: `Customer ${i + 1}`,
      customer_email: `customer${i + 1}@example.com`,
      customer_phone: `+1${String(Math.floor(Math.random() * 9000000000) + 1000000000)}`,
      items: orderItems,
      subtotal_amount: subtotal,
      tax_amount: tax,
      total_amount: total,
      order_date: new Date(Date.now() - Math.random() * 7 * 24 * 60 * 60 * 1000).toISOString(),
      raw_data: { provider, synced_at: new Date().toISOString() },
    });
  }

  return orders;
}

function getTopItems(orders: any[]) {
  const itemCounts: Record<string, number> = {};
  orders.forEach(order => {
    (order.items || []).forEach((item: any) => {
      itemCounts[item.name] = (itemCounts[item.name] || 0) + (item.quantity || 1);
    });
  });
  return Object.entries(itemCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({ name, count }));
}

function groupBy(arr: any[], key: string) {
  return arr.reduce((acc, item) => {
    const k = item[key] || 'unknown';
    acc[k] = (acc[k] || 0) + 1;
    return acc;
  }, {});
}
