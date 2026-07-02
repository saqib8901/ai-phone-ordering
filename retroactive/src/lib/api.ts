// API Client for AI Phone Ordering Backend
// Backend URL: https://ai-phone-ordering-tv3y.onrender.com

const API_BASE_URL = 'https://ai-phone-ordering-tv3y.onrender.com';

// Types
export interface User {
  id: string;
  email: string;
  name: string;
  role: 'user' | 'admin';
  tenant?: Tenant;
  tenantId?: string;
  businessName?: string;
  businessType?: string;
}

// Tenant Settings types (defined early for Tenant interface)
export interface TenantSettingsData {
  business_hours?: string;
  language?: string;
  escalation_phone?: string;
  enable_auto_escalation?: number;
  crm_provider?: string;
  crm_api_key?: string;
  crm_location_id?: string;
  crm_endpoint?: string | null;
  crm_sync_enabled?: number;
  crm_sync_contacts?: number;
  crm_sync_calls?: number;
  crm_sync_appointments?: number;
  settings_json?: string;
  n8n_webhook_enabled?: number;
  n8n_webhook_url?: string;
  // Twilio settings
  use_custom_twilio?: number;
  twilio_account_sid?: string;
  twilio_auth_token?: string;
}

function stripBearerPrefix(value: string): string {
  const trimmed = value.trim();
  return trimmed.toLowerCase().startsWith('bearer ') ? trimmed.slice(7).trim() : trimmed;
}

export interface Tenant {
  id: string;
  name?: string;
  businessName?: string;
  phone?: string;
  phoneNumber?: string;
  email?: string;
  businessType?: string;
  address?: string;
  status?: 'pending' | 'active' | 'suspended';
  twilioPhoneNumber?: string;
  agentTemplate?: string;
  agentTemplateKey?: string;
  customPrompt?: string;
  isLive?: boolean;
  testCallsCompleted?: number;
  settings?: TenantSettingsData;
  createdAt?: number | string;
  updatedAt?: number | string;
}

export interface PhoneRequest {
  id: string;
  tenantId: string;
  tenantName?: string;
  tenantEmail?: string;
  businessName?: string;
  businessType?: string;
  email?: string;
  notes?: string;
  status: 'pending' | 'approved' | 'rejected';
  phoneNumber?: string;
  assignedPhone?: string;
  adminNotes?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface AgentTemplate {
  key: string;
  name: string;
  icon: string;
  description: string;
  exampleInteraction: string;
}

export interface TestCall {
  id: string;
  tenantId: string;
  phoneNumber: string;
  duration: number;
  confidenceScore: number;
  status: 'completed' | 'failed' | 'in-progress';
  transcript?: string;
  createdAt: string;
}

export interface AdminNotification {
  id: string;
  type: 'phone_request' | 'tenant_signup' | 'test_call' | 'go_live' | 'escalation';
  title: string;
  message: string;
  resourceId?: string;
  resourceType?: string;
  isRead: boolean;
  createdAt: string;
}

export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  category: 'main' | 'appetizer' | 'dessert' | 'beverage' | 'side';
  is_available: boolean;
  image_url?: string;
  created_at?: string;
}

export interface CreateMenuItem {
  name: string;
  description: string;
  price: number;
  category: string;
  is_available: boolean;
}

export interface Call {
  id: string;
  callSid: string;
  customerPhone: string;
  customerName?: string;
  status: 'completed' | 'failed' | 'escalated' | 'in-progress';
  confidence?: number;
  duration?: number;
  transcript?: string;
  extracted_order?: ExtractedOrder;
  created_at: string;
  updated_at?: string;
  tenant_id?: number;
  recordingUrl?: string | null;
  recordingSid?: string | null;
  // Additional fields from backend
  sttConfidence?: number;
  clarificationCount?: number;
  confusionCount?: number;
  escalated?: boolean;
  escalationReason?: string | null;
}

// Raw call data from backend API (camelCase format after normalization)
interface RawCall {
  callSid: string;
  customerPhone: string;
  tenantId?: number;
  durationSeconds?: number;
  transcript?: string;
  extractedOrder?: {
    items: { name: string; quantity: number; price: number }[];
    deliveryMethod?: 'pickup' | 'delivery';
    deliveryAddress?: string;
    customerPhone?: string;
  } | null;
  validationErrors?: string[];
  confidenceScore?: number;
  finalStatus: 'completed' | 'failed' | 'escalated' | 'in-progress';
  sttConfidence?: number;
  clarificationCount?: number;
  confusionCount?: number;
  stateHistory?: { fromState: string; toState: string; timestamp: number }[];
  escalated?: boolean;
  escalationReason?: string | null;
  createdAt: number;
  updatedAt?: number;
  recordingUrl?: string | null;
  recordingSid?: string | null;
}

// Convert timestamp to ISO string, handling both seconds and milliseconds
function toISOTimestamp(ts: number | string | undefined): string {
  if (!ts) return new Date().toISOString();
  if (typeof ts === 'string') return ts;
  // Unix seconds are < 10 billion; milliseconds are >= 10 billion for dates after ~2001
  if (ts < 10000000000) {
    return new Date(ts * 1000).toISOString();
  }
  return new Date(ts).toISOString();
}

// Normalize raw call data from backend — handles both snake_case (raw SQLite rows
// from multi-tenant queries) and camelCase (from parseCallLog in database.js)
function normalizeRawCall(raw: any): RawCall {
  // Parse JSON string fields that SQLite returns as text
  let extractedOrder = raw.extractedOrder || raw.extracted_order || null;
  if (typeof extractedOrder === 'string') {
    try { extractedOrder = JSON.parse(extractedOrder); } catch { extractedOrder = null; }
  }

  let validationErrors = raw.validationErrors || raw.validation_errors || [];
  if (typeof validationErrors === 'string') {
    try { validationErrors = JSON.parse(validationErrors); } catch { validationErrors = []; }
  }

  let stateHistory = raw.stateHistory || raw.state_history || [];
  if (typeof stateHistory === 'string') {
    try { stateHistory = JSON.parse(stateHistory); } catch { stateHistory = []; }
  }

  return {
    callSid: raw.callSid || raw.call_sid,
    customerPhone: raw.customerPhone || raw.customer_phone,
    tenantId: raw.tenantId ?? raw.tenant_id,
    durationSeconds: raw.durationSeconds ?? raw.duration_seconds,
    transcript: raw.transcript,
    extractedOrder,
    validationErrors,
    confidenceScore: raw.confidenceScore ?? raw.confidence_score,
    finalStatus: raw.finalStatus || raw.final_status || 'completed',
    sttConfidence: raw.sttConfidence ?? raw.stt_confidence,
    clarificationCount: raw.clarificationCount ?? raw.clarification_count,
    confusionCount: raw.confusionCount ?? raw.confusion_count,
    stateHistory,
    escalated: raw.escalated != null ? Boolean(raw.escalated) : undefined,
    escalationReason: raw.escalationReason || raw.escalation_reason || null,
    createdAt: raw.createdAt || raw.created_at,
    updatedAt: raw.updatedAt || raw.updated_at,
    recordingUrl: raw.recordingUrl || raw.recording_url || null,
    recordingSid: raw.recordingSid || raw.recording_sid || null,
  };
}

// Transform backend call format to frontend format
function transformCall(raw: RawCall): Call {
  return {
    id: raw.callSid,
    callSid: raw.callSid,
    customerPhone: raw.customerPhone,
    tenant_id: raw.tenantId,
    status: raw.finalStatus,
    confidence: raw.confidenceScore,
    duration: raw.durationSeconds,
    transcript: raw.transcript,
    extracted_order: raw.extractedOrder ? {
      items: (raw.extractedOrder.items || []).map(item => ({
        name: item.name,
        quantity: item.quantity,
        price: item.price / 100, // Convert cents to dollars
      })),
      total: (raw.extractedOrder.items || []).reduce((sum, item) => sum + (item.price * item.quantity), 0) / 100,
      delivery_method: raw.extractedOrder.deliveryMethod || 'pickup',
      customer_address: raw.extractedOrder.deliveryAddress,
    } : undefined,
    created_at: toISOTimestamp(raw.createdAt),
    updated_at: raw.updatedAt ? toISOTimestamp(raw.updatedAt) : undefined,
    sttConfidence: raw.sttConfidence,
    clarificationCount: raw.clarificationCount,
    confusionCount: raw.confusionCount,
    escalated: raw.escalated,
    escalationReason: raw.escalationReason,
    recordingUrl: raw.recordingUrl,
    recordingSid: raw.recordingSid,
  };
}

export interface ExtractedOrder {
  items: OrderItem[];
  total: number;
  delivery_method: 'pickup' | 'delivery';
  customer_name?: string;
  customer_address?: string;
  special_instructions?: string;
}

export interface OrderItem {
  name: string;
  quantity: number;
  price: number;
  modifications?: string[];
}

export interface CallStats {
  totalCalls: number;
  completedCalls: number;
  failedCalls: number;
  escalatedCalls: number;
  averageConfidence: number;
  totalRevenue: number;
  averageOrderValue: number;
  successRate: number;
  callsByDay?: { date: string; count: number }[];
  revenueByDay?: { date: string; amount: number }[];
}

export interface Metrics {
  uptime: number;
  avgResponseTime: number;
  errorRate: number;
  activeConnections: number;
  cacheHitRate: number;
  totalRequests: number;
}

export interface Customer {
  phone: string;
  name?: string;
  totalOrders: number;
  lastOrderDate: string;
  lifetimeValue: number;
  orders?: ExtractedOrder[];
}

// Token management
const getToken = (): string | null => localStorage.getItem('auth_token');
const setToken = (token: string): void => localStorage.setItem('auth_token', token);
const clearToken = (): void => {
  localStorage.removeItem('auth_token');
  localStorage.removeItem('user');
};

// API request helper with JWT auth
async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
    ...(token && { Authorization: `Bearer ${token}` }),
    ...options.headers,
  };

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (response.status === 401) {
    clearToken();
    window.location.href = '/login';
    throw new Error('Session expired. Please log in again.');
  }

  // Handle non-JSON responses (e.g., HTML error pages)
  const contentType = response.headers.get('content-type');
  if (!contentType || !contentType.includes('application/json')) {
    if (!response.ok) {
      throw new Error(`Request failed with status ${response.status}. The server endpoint may not exist.`);
    }
    // For successful non-JSON responses, return empty object
    return {} as T;
  }

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || data.error || 'Request failed');
  }

  // Backend returns { success: true, ... } — pass through for caller-level unwrapping
  return data as T;
}

// Auth endpoints
export const auth = {
  login: async (email: string, password: string): Promise<{ token: string; user: User }> => {
    const response = await fetch(`${API_BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || data.error || 'Login failed');
    }

    const { token, user } = data;
    setToken(token);
    localStorage.setItem('user', JSON.stringify(user));

    return { token, user };
  },

  signup: async (signupData: {
    email: string;
    password: string;
    fullName: string;
    businessName: string;
    phoneNumber: string;
    businessType?: string;
  }): Promise<{ token: string; user: User; message: string }> => {
    const response = await fetch(`${API_BASE_URL}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(signupData),
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      if (response.status === 409) {
        throw new Error('An account with this email already exists.');
      }
      throw new Error(data.message || data.error || 'Signup failed');
    }

    const { token, user, message } = data;
    setToken(token);
    localStorage.setItem('user', JSON.stringify(user));

    return { token, user, message };
  },

  verify: async (): Promise<User> => {
    const data = await apiRequest<{ user: User }>('/api/auth/verify');
    return data.user;
  },

  logout: (): void => {
    clearToken();
  },
};

// Menu endpoints
export const menu = {
  list: async (): Promise<MenuItem[]> => {
    const response = await apiRequest<{ items: any[] }>('/api/menu');
    return response.items || [];
  },

  create: async (item: CreateMenuItem): Promise<MenuItem> => {
    const response = await apiRequest<{ item: any }>('/api/menu', {
      method: 'POST',
      body: JSON.stringify(item),
    });
    return response.item;
  },

  update: async (id: string, updates: Partial<MenuItem>): Promise<MenuItem> => {
    const response = await apiRequest<{ item: any }>(`/api/menu/${id}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
    return response.item;
  },

  delete: async (id: string): Promise<void> => {
    await apiRequest<void>(`/api/menu/${id}`, { method: 'DELETE' });
  },
};

// Calls endpoints
export const calls = {
  list: async (status?: string): Promise<Call[]> => {
    const query = status && status !== 'all' ? `?status=${status}` : '';
    const response = await apiRequest<{ calls: any[] } | any[]>(`/api/calls${query}`);
    const rawCalls = Array.isArray(response) ? response : (response as any).calls || [];
    return rawCalls.map(normalizeRawCall).map(transformCall);
  },

  // For admin to view a specific tenant's calls
  getByTenantId: async (tenantId: string): Promise<Call[]> => {
    const response = await apiRequest<{ calls: any[] } | any[]>(`/api/tenants/${tenantId}/calls`);
    const rawCalls = Array.isArray(response) ? response : (response as any).calls || [];
    return rawCalls.map(normalizeRawCall).map(transformCall);
  },

  getActive: async (): Promise<Call[]> => {
    const response = await apiRequest<{ calls: any[] } | any[]>('/api/calls/active');
    const rawCalls = Array.isArray(response) ? response : (response as any).calls || [];
    return rawCalls.map(normalizeRawCall).map(transformCall);
  },

  getFailed: async (): Promise<Call[]> => {
    const response = await apiRequest<{ calls: any[] } | any[]>('/api/calls/failed');
    const rawCalls = Array.isArray(response) ? response : (response as any).calls || [];
    return rawCalls.map(normalizeRawCall).map(transformCall);
  },

  getEscalated: async (): Promise<Call[]> => {
    const response = await apiRequest<{ calls: any[] } | any[]>('/api/calls/escalated');
    const rawCalls = Array.isArray(response) ? response : (response as any).calls || [];
    return rawCalls.map(normalizeRawCall).map(transformCall);
  },

  getById: async (callSid: string): Promise<Call> => {
    const response = await apiRequest<{ call: any } | any>(`/api/calls/${callSid}`);
    const rawCall = (response as any).call || response;
    return transformCall(normalizeRawCall(rawCall));
  },

  stats: async (): Promise<CallStats> => {
    const response = await apiRequest<{ stats: any } | any>('/api/calls/stats/summary');
    const raw = (response as any).stats || response;
    // Convert string values to numbers
    return {
      totalCalls: Number(raw.totalCalls) || 0,
      completedCalls: Number(raw.completedCalls) || 0,
      failedCalls: Number(raw.failedCalls) || 0,
      escalatedCalls: Number(raw.escalatedCalls) || 0,
      averageConfidence: parseFloat(raw.avgConfidence) || 0,
      totalRevenue: Number(raw.totalRevenue) || 0,
      averageOrderValue: Number(raw.averageOrderValue) || 0,
      successRate: parseFloat(raw.successRate) || 0,
      callsByDay: raw.callsByDay || [],
      revenueByDay: raw.revenueByDay || [],
    };
  },
};

// Metrics endpoints
export const metrics = {
  get: async (): Promise<Metrics> => {
    return apiRequest<Metrics>('/metrics');
  },
};

// Customers endpoints
export const customers = {
  list: async (): Promise<Customer[]> => {
    return apiRequest<Customer[]>('/admin/customers');
  },

  getByPhone: async (phone: string): Promise<Customer> => {
    return apiRequest<Customer>(`/admin/customers/${encodeURIComponent(phone)}`);
  },
};

// Activity Log types and endpoints
export interface ActivityLogEntry {
  id: number;
  tenant_id: number;
  user_id: number;
  action: string;
  resource_type: string;
  resource_id: string;
  details: string;
  ip_address: string;
  created_at: number;
  user_email?: string;
  user_name?: string;
  tenant_name?: string;
}

export const activity = {
  list: async (tenantId?: string): Promise<ActivityLogEntry[]> => {
    const query = tenantId ? `?tenantId=${tenantId}` : '';
    const response = await apiRequest<{ logs: ActivityLogEntry[] } | ActivityLogEntry[]>(`/admin/activity${query}`);
    const logs = Array.isArray(response) ? response : (response as any).logs || [];
    return logs;
  },
};

// Tenant endpoints
export const tenants = {
  get: async (id: string): Promise<Tenant> => {
    const response = await apiRequest<{ tenant: Tenant } | Tenant>(`/api/tenants/${id}`);
    return (response as any).tenant || response;
  },

  list: async (): Promise<Tenant[]> => {
    const response = await apiRequest<{ tenants: Tenant[] } | Tenant[]>('/api/tenants');
    // Handle both { tenants: [...] } and raw array response formats
    return Array.isArray(response) ? response : (response as any).tenants || [];
  },

  getStats: async (id: string): Promise<CallStats> => {
    const response = await apiRequest<{ stats: any } | any>(`/api/tenants/${id}/stats`);
    const raw = (response as any).stats || response;
    return {
      totalCalls: Number(raw.totalCalls) || 0,
      completedCalls: Number(raw.completedCalls) || 0,
      failedCalls: Number(raw.failedCalls) || 0,
      escalatedCalls: Number(raw.escalatedCalls) || 0,
      averageConfidence: parseFloat(raw.avgConfidence) || 0,
      totalRevenue: Number(raw.totalRevenue) || 0,
      averageOrderValue: Number(raw.averageOrderValue) || 0,
      successRate: parseFloat(raw.successRate) || 0,
    };
  },

  updatePhone: async (id: string, twilioPhoneNumber: string): Promise<{ message: string; twilioPhoneNumber: string }> => {
    const response = await apiRequest<{ message: string; twilioPhoneNumber: string }>(`/api/tenants/${id}/phone`, {
      method: 'PUT',
      body: JSON.stringify({ twilioPhoneNumber }),
    });
    return response;
  },

  approve: async (id: string): Promise<{ message: string; tenant: Tenant }> => {
    const response = await apiRequest<{ message: string; tenant: Tenant }>(`/api/tenants/${id}/approve`, {
      method: 'PUT',
    });
    return response;
  },

  updateStatus: async (id: string, status: 'active' | 'pending' | 'suspended'): Promise<{ message: string; tenant: Tenant }> => {
    const response = await apiRequest<{ message: string; tenant: Tenant }>(`/api/tenants/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status }),
    });
    return response;
  },

  // Unified settings endpoint - handles both agent template and all other settings
  updateSettings: async (id: string, settings: TenantSettingsData & { agentTemplateKey?: string; agentCustomPrompt?: string }): Promise<{ success: boolean; message: string }> => {
    const response = await apiRequest<{ success: boolean; message: string }>(`/api/tenants/${id}/settings`, {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
    return response;
  },

  // Convenience method for updating just the agent template
  updateAgentTemplate: async (id: string, templateKey: string, customPrompt?: string): Promise<{ success: boolean; message: string }> => {
    const payload: { agentTemplateKey: string; agentCustomPrompt?: string } = { agentTemplateKey: templateKey };
    if (customPrompt) {
      payload.agentCustomPrompt = customPrompt;
    }
    const response = await apiRequest<{ success: boolean; message: string }>(`/api/tenants/${id}/settings`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return response;
  },

  goLive: async (id: string): Promise<{ message: string; tenant: Tenant }> => {
    const response = await apiRequest<{ message: string; tenant: Tenant }>(`/api/tenants/${id}/go-live`, {
      method: 'POST',
    });
    return response;
  },

  delete: async (id: string): Promise<{ message: string }> => {
    const response = await apiRequest<{ message: string }>(`/api/tenants/${id}`, {
      method: 'DELETE',
    });
    return response;
  },
};

// Phone Requests endpoints
export const phoneRequests = {
  create: async (notes?: string, tenantId?: string): Promise<PhoneRequest> => {
    const response = await apiRequest<{ phoneRequest: PhoneRequest } | PhoneRequest>('/api/phone-requests', {
      method: 'POST',
      body: JSON.stringify({ notes: notes || 'Phone number request', tenantId }),
    });
    return (response as any).phoneRequest || response;
  },

  list: async (): Promise<PhoneRequest[]> => {
    const response = await apiRequest<any>('/api/phone-requests');
    console.log('Phone requests API response:', response);
    // Handle various response formats
    const rawRequests = response?.requests || response?.phoneRequests || (Array.isArray(response) ? response : []);
    
    // Transform backend format to frontend format
    return rawRequests.map((req: any) => ({
      id: String(req.id),
      tenantId: String(req.tenant_id || req.tenantId),
      tenantName: req.requester_name || req.tenantName,
      tenantEmail: req.requester_email || req.tenantEmail,
      businessName: req.business_name || req.businessName,
      businessType: req.business_type || req.businessType,
      notes: req.request_notes || req.notes,
      status: req.status,
      phoneNumber: req.phone_number || req.phoneNumber,
      assignedPhone: req.assigned_phone || req.assignedPhone,
      adminNotes: req.admin_notes || req.adminNotes,
      createdAt: req.created_at ? new Date(req.created_at).toISOString() : req.createdAt,
      updatedAt: req.updated_at ? new Date(req.updated_at).toISOString() : req.updatedAt,
    }));
  },

  getMyRequest: async (): Promise<PhoneRequest | null> => {
    try {
      const response = await apiRequest<any>('/api/phone-requests/me');
      const request = (response as any).phoneRequest || (response as any).request || response;
      if (request && request.id) {
        return {
          id: String(request.id),
          tenantId: String(request.tenant_id || request.tenantId),
          tenantName: request.requester_name || request.tenantName,
          tenantEmail: request.requester_email || request.tenantEmail,
          businessName: request.business_name || request.businessName,
          businessType: request.business_type || request.businessType,
          notes: request.request_notes || request.notes,
          status: request.status,
          phoneNumber: request.phone_number || request.phoneNumber,
          assignedPhone: request.assigned_phone || request.assignedPhone,
          adminNotes: request.admin_notes || request.adminNotes,
          createdAt: request.created_at ? new Date(request.created_at).toISOString() : request.createdAt,
          updatedAt: request.updated_at ? new Date(request.updated_at).toISOString() : request.updatedAt,
        };
      }
      return null;
    } catch (error: any) {
      // If /me endpoint fails, try to get from list (for rejected requests)
      try {
        const userStr = localStorage.getItem('user');
        if (userStr) {
          const user = JSON.parse(userStr);
          const userTenantId = user.tenantId || user.tenant?.id;
          if (userTenantId) {
            const allRequests = await phoneRequests.list();
            const myRequest = allRequests.find(r => String(r.tenantId) === String(userTenantId));
            return myRequest || null;
          }
        }
      } catch {
        // Ignore fallback errors
      }
      return null;
    }
  },

  approve: async (id: string, phoneNumber: string, adminNotes?: string): Promise<{ message: string; phoneRequest: PhoneRequest }> => {
    const response = await apiRequest<{ message: string; phoneRequest: PhoneRequest }>(`/api/phone-requests/${id}/approve`, {
      method: 'PUT',
      body: JSON.stringify({ phoneNumber, adminNotes }),
    });
    return response;
  },

  reject: async (id: string, adminNotes?: string): Promise<{ message: string; phoneRequest: PhoneRequest }> => {
    const response = await apiRequest<{ message: string; phoneRequest: PhoneRequest }>(`/api/phone-requests/${id}/reject`, {
      method: 'PUT',
      body: JSON.stringify({ adminNotes }),
    });
    return response;
  },
};

// Agent Templates endpoints
export const agentTemplates = {
  list: async (): Promise<AgentTemplate[]> => {
    try {
      const response = await apiRequest<{ templates: AgentTemplate[] } | AgentTemplate[]>('/api/agent-templates');
      const raw = Array.isArray(response) ? response : (response as any).templates || [];

      // The backend may return a different shape:
      // { key, displayName, iconName, description, exampleInteractions: [{ user, assistant }, ...] }
      // Normalize it to the UI's expected AgentTemplate shape.
      const iconFrom = (key: string, iconName?: string): string => {
        const byKey: Record<string, string> = {
          restaurant: '🍽️',
          dental: '🦷',
          salon: '✂️',
          general: '🏢',
        };

        const byIconName: Record<string, string> = {
          utensils: '🍽️',
          tooth: '🦷',
          scissors: '✂️',
          building: '🏢',
        };

        return byKey[key] || (iconName ? byIconName[iconName] : undefined) || '🤖';
      };

      return (raw as any[]).map((t) => {
        const key = String(t.key);
        const name = String(t.name ?? t.displayName ?? key);
        const description = String(t.description ?? '');

        // Backend uses `exampleInteractions` array; UI expects a single string.
        let exampleInteraction = '';
        if (typeof t.exampleInteraction === 'string') {
          exampleInteraction = t.exampleInteraction;
        } else if (Array.isArray(t.exampleInteractions) && t.exampleInteractions.length > 0) {
          const first = t.exampleInteractions[0];
          if (first?.user && first?.assistant) {
            exampleInteraction = `${first.user}\n${first.assistant}`;
          } else {
            exampleInteraction = String(first?.assistant ?? '');
          }
        }

        return {
          key,
          name,
          icon: String(t.icon ?? iconFrom(key, t.iconName)),
          description,
          exampleInteraction,
        } satisfies AgentTemplate;
      });
    } catch {
      // Return default templates if endpoint doesn't exist
      return [
        {
          key: 'restaurant',
          name: 'Restaurant Receptionist',
          icon: '🍽️',
          description: 'Perfect for restaurants. Handles reservations, takeout orders, and menu inquiries.',
          exampleInteraction: 'Hi, thank you for calling Bella Italia! I can help you with reservations, takeout orders, or answer questions about our menu. How can I assist you today?',
        },
        {
          key: 'dental',
          name: 'Dental Receptionist',
          icon: '🦷',
          description: 'Ideal for dental offices. Books appointments, handles new patient inquiries, and manages schedule changes.',
          exampleInteraction: 'Hello! Thank you for calling Bright Smiles Dental. I can help you schedule an appointment, check your existing appointments, or answer questions about our services. How may I help you?',
        },
        {
          key: 'salon',
          name: 'Salon Booking Assistant',
          icon: '✂️',
          description: 'Great for salons and spas. Manages bookings, describes services, and handles appointment changes.',
          exampleInteraction: 'Hi there! Thanks for calling Luxe Salon & Spa. I can book appointments, tell you about our services, or help with any changes to existing bookings. What can I do for you today?',
        },
        {
          key: 'general',
          name: 'General Business',
          icon: '🏢',
          description: 'Versatile option for any business type. Customizable for your specific needs.',
          exampleInteraction: 'Hello and thank you for calling! I can help you with scheduling, answer questions about our services, or connect you with the right person. How can I assist you?',
        },
      ];
    }
  },
};

// Test Calls endpoints
export const testCalls = {
  initiate: async (phoneNumber: string): Promise<{ message: string; callId: string }> => {
    const response = await apiRequest<{ message: string; callId: string }>('/api/test-calls/initiate', {
      method: 'POST',
      body: JSON.stringify({ phoneNumber }),
    });
    return response;
  },

  list: async (): Promise<TestCall[]> => {
    try {
      const response = await apiRequest<{ testCalls: TestCall[] } | TestCall[]>('/api/test-calls');
      return Array.isArray(response) ? response : (response as any).testCalls || [];
    } catch {
      return [];
    }
  },
};

// Admin Notifications endpoints
export const adminNotifications = {
  list: async (limit = 10, unreadOnly = false): Promise<AdminNotification[]> => {
    try {
      const params = new URLSearchParams();
      params.set('limit', String(limit));
      if (unreadOnly) params.set('unreadOnly', 'true');
      const response = await apiRequest<{ notifications: AdminNotification[] } | AdminNotification[]>(`/api/notifications?${params}`);
      return Array.isArray(response) ? response : (response as any).notifications || [];
    } catch {
      return [];
    }
  },

  getUnreadCount: async (): Promise<number> => {
    try {
      const response = await apiRequest<{ count: number }>('/api/notifications/unread-count');
      return response.count || 0;
    } catch {
      return 0;
    }
  },

  markAsRead: async (id: string): Promise<void> => {
    await apiRequest(`/api/notifications/${id}/mark-read`, { method: 'PUT' });
  },

  markAllAsRead: async (): Promise<void> => {
    await apiRequest('/api/notifications/mark-all-read', { method: 'PUT' });
  },
};

// Appointments endpoints
export interface Appointment {
  id: number;
  patientName: string;
  patientPhone: string;
  serviceType: string;
  preferredDate: string;
  preferredTime: string;
  isEmergency: boolean;
  isNewPatient: boolean;
  additionalNotes: string;
  status: 'pending' | 'confirmed' | 'cancelled';
  emailSent: boolean;
  createdAt: number;
}

export const appointments = {
  list: async (tenantId: string): Promise<Appointment[]> => {
    const response = await apiRequest<{ appointments: Appointment[] } | Appointment[]>(`/api/appointments/${tenantId}`);
    return Array.isArray(response) ? response : (response as any).appointments || [];
  },
};

// Account endpoints
export const account = {
  updateEmail: async (newEmail: string): Promise<{ message: string }> => {
    return apiRequest<{ message: string }>('/api/auth/update-email', {
      method: 'PUT',
      body: JSON.stringify({ newEmail }),
    });
  },

  updatePassword: async (currentPassword: string, newPassword: string): Promise<{ message: string }> => {
    return apiRequest<{ message: string }>('/api/auth/update-password', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },

  getMe: async (): Promise<User> => {
    const response = await apiRequest<{ user: User } | User>('/api/auth/me');
    return (response as any).user || response;
  },
};

// CRM Config types and endpoints
export interface CRMConfigData {
  provider: 'none' | 'gohighlevel' | 'healow';
  apiKey: string;
  locationId: string;
  endpoint: string | null;
  syncEnabled: boolean;
  syncContacts: boolean;
  syncCalls: boolean;
  syncAppointments: boolean;
}

export const crmConfig = {
  get: async (tenantId: string): Promise<CRMConfigData | null> => {
    try {
      const response = await apiRequest<{ success: boolean; settings: TenantSettingsData }>(`/api/tenants/${tenantId}/settings`);
      const settings = response.settings;
      if (!settings) return null;

      const provider = (settings.crm_provider || 'none') as CRMConfigData['provider'];
      return {
        provider,
        apiKey: settings.crm_api_key || '',
        locationId: settings.crm_location_id || '',
        endpoint: (settings.crm_endpoint ?? null) as string | null,
        syncEnabled: settings.crm_sync_enabled === 1,
        syncContacts: (settings.crm_sync_contacts ?? 1) === 1,
        syncCalls: (settings.crm_sync_calls ?? 1) === 1,
        syncAppointments: (settings.crm_sync_appointments ?? 1) === 1,
      };
    } catch {
      return null;
    }
  },

  update: async (tenantId: string, config: Partial<CRMConfigData>): Promise<{ message: string }> => {
    const provider = config.provider;
    const isNone = provider === 'none';

    const payload: Partial<TenantSettingsData> = {
      ...(provider !== undefined ? { crm_provider: provider } : {}),
      ...(config.apiKey !== undefined
        ? { crm_api_key: isNone ? '' : stripBearerPrefix(config.apiKey) }
        : {}),
      ...(config.locationId !== undefined ? { crm_location_id: isNone ? '' : config.locationId } : {}),
      ...(config.endpoint !== undefined ? { crm_endpoint: isNone ? null : (config.endpoint || null) } : {}),
      ...(config.syncEnabled !== undefined ? { crm_sync_enabled: config.syncEnabled ? 1 : 0 } : {}),
      ...(config.syncContacts !== undefined ? { crm_sync_contacts: config.syncContacts ? 1 : 0 } : {}),
      ...(config.syncCalls !== undefined ? { crm_sync_calls: config.syncCalls ? 1 : 0 } : {}),
      ...(config.syncAppointments !== undefined ? { crm_sync_appointments: config.syncAppointments ? 1 : 0 } : {}),
    };

    if (isNone) {
      payload.crm_sync_enabled = 0;
    }

    return apiRequest<{ message: string }>(`/api/tenants/${tenantId}/settings`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  test: async (tenantId: string): Promise<{ success: boolean; message?: string; error?: string }> => {
    return apiRequest<{ success: boolean; message?: string; error?: string }>(`/api/tenants/${tenantId}/crm-test`, {
      method: 'POST',
    });
  },
};

// Twilio Configuration endpoints
export interface TwilioCredentials {
  useCustomTwilio: boolean;
  twilioAccountSid?: string;
  twilioAuthToken?: string;
}

export interface AvailablePhoneNumber {
  phoneNumber: string;
  friendlyName: string;
  locality: string;
  region: string;
  capabilities: {
    voice: boolean;
    SMS: boolean;
    MMS: boolean;
  };
}

export interface SearchNumbersResult {
  success: boolean;
  numbers: AvailablePhoneNumber[];
  count: number;
}

export interface PurchaseNumberResult {
  success: boolean;
  message: string;
  phoneNumber: string;
  numberSid: string;
}

export const twilioConfig = {
  // Save Twilio credentials through unified settings endpoint
  saveCredentials: async (tenantId: string, credentials: TwilioCredentials): Promise<{ success: boolean; message: string }> => {
    const payload: Partial<TenantSettingsData> = {
      use_custom_twilio: credentials.useCustomTwilio ? 1 : 0,
      twilio_account_sid: credentials.useCustomTwilio ? credentials.twilioAccountSid : '',
      twilio_auth_token: credentials.useCustomTwilio ? credentials.twilioAuthToken : '',
    };

    return apiRequest<{ success: boolean; message: string }>(`/api/tenants/${tenantId}/settings`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  // Update phone number through tenants.updatePhone
  updatePhoneNumber: async (tenantId: string, twilioPhoneNumber: string): Promise<{ success: boolean; message: string }> => {
    const result = await tenants.updatePhone(tenantId, twilioPhoneNumber);
    return { success: true, message: result.message };
  },

  searchNumbers: async (tenantId: string, params: { country?: string; areaCode?: string }): Promise<SearchNumbersResult> => {
    const searchParams = new URLSearchParams();
    if (params.country) searchParams.append('country', params.country);
    if (params.areaCode) searchParams.append('areaCode', params.areaCode);
    
    return apiRequest<SearchNumbersResult>(`/api/tenants/${tenantId}/twilio-numbers?${searchParams.toString()}`);
  },

  purchaseNumber: async (tenantId: string, phoneNumber: string): Promise<PurchaseNumberResult> => {
    return apiRequest<PurchaseNumberResult>(`/api/tenants/${tenantId}/twilio-numbers/purchase`, {
      method: 'POST',
      body: JSON.stringify({ phoneNumber }),
    });
  },
};

// Tenant Settings endpoints

export const tenantSettings = {
  get: async (tenantId: string): Promise<TenantSettingsData | null> => {
    try {
      const response = await apiRequest<{ success: boolean; settings: TenantSettingsData }>(`/api/tenants/${tenantId}/settings`);
      return response.settings || null;
    } catch {
      return null;
    }
  },

  update: async (tenantId: string, settings: Partial<TenantSettingsData>): Promise<{ message: string }> => {
    return apiRequest<{ message: string }>(`/api/tenants/${tenantId}/settings`, {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
  },

  updateAgentTemplate: async (tenantId: string, templateKey: string): Promise<{ message: string }> => {
    return apiRequest<{ message: string }>(`/api/tenants/${tenantId}/settings`, {
      method: 'PUT',
      body: JSON.stringify({ agentTemplateKey: templateKey }),
    });
  },
};

// Export API URL for WebSocket connection
export const getWebSocketUrl = (): string => {
  return 'wss://ai-phone-ordering-tv3y.onrender.com';
};