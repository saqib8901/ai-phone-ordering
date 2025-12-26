# Lovable.dev Frontend Integration Guide

This guide will help you connect your Lovable.dev frontend to the AI phone ordering backend.

---

## 🎯 Overview

The backend is now configured with:
- ✅ JWT authentication
- ✅ CORS enabled for Lovable.dev
- ✅ WebSocket support for real-time updates
- ✅ Protected API endpoints

**Backend URL:** `https://ai-phone-ordering-tv3y.onrender.com`

---

## 📋 Prerequisites

1. Your Lovable.dev project is set up
2. You have access to the backend environment variables (Render dashboard)
3. You know your Lovable.dev URL (e.g., `https://your-app.lovable.dev`)

---

## ⚙️ Step 1: Configure Backend Environment Variables

Go to your Render dashboard and add these environment variables:

```bash
# JWT Authentication
JWT_SECRET=0b6649111874638e4bff1569ceb1878ae6db4b378b352032827b9d3d313963fd
JWT_EXPIRES_IN=24h

# CORS - Replace with your actual Lovable.dev URL
LOVABLE_FRONTEND_URL=https://your-app.lovable.dev
```

**IMPORTANT:** Replace `https://your-app.lovable.dev` with your actual Lovable.dev URL!

After adding these, Render will automatically redeploy your backend.

---

## 🎨 Step 2: Add Frontend Code to Lovable.dev

### 2.1 Create API Client (`src/lib/api.ts`)

```typescript
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000';

class APIClient {
  private token: string | null = null;

  setToken(token: string) {
    this.token = token;
    localStorage.setItem('auth_token', token);
  }

  getToken(): string | null {
    if (!this.token) {
      this.token = localStorage.getItem('auth_token');
    }
    return this.token;
  }

  clearToken() {
    this.token = null;
    localStorage.removeItem('auth_token');
  }

  async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const token = this.getToken();

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
    });

    if (!response.ok) {
      if (response.status === 401) {
        // Token expired - redirect to login
        this.clearToken();
        window.location.href = '/login';
      }
      const error = await response.json().catch(() => ({ error: 'Unknown error' }));
      throw new Error(error.error || `API Error: ${response.statusText}`);
    }

    return response.json();
  }

  // Auth
  async login(email: string, password: string) {
    const data = await this.request<{ success: boolean; token: string; user: any }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    this.setToken(data.token);
    return data;
  }

  async logout() {
    this.clearToken();
  }

  async verifyToken() {
    return this.request('/api/auth/verify');
  }

  // Calls
  async getCalls(filters?: { status?: string; lowConfidence?: number }) {
    const params = new URLSearchParams(filters as any);
    return this.request(`/api/calls?${params}`);
  }

  async getCall(callSid: string) {
    return this.request(`/api/calls/${callSid}`);
  }

  async getActiveCalls() {
    return this.request('/api/calls/active');
  }

  async getCallStats() {
    return this.request('/api/calls/stats/summary');
  }

  async getFailedCalls() {
    return this.request('/api/calls/failed');
  }

  async getEscalatedCalls() {
    return this.request('/api/calls/escalated');
  }

  // Metrics
  async getMetrics() {
    return this.request('/metrics');
  }

  // Customers
  async getCustomers() {
    return this.request('/admin/customers');
  }

  async getCustomer(phone: string) {
    return this.request(`/admin/customers/${encodeURIComponent(phone)}`);
  }

  // Tenants
  async getTenants() {
    return this.request('/api/tenants');
  }

  async getTenant(tenantId: number) {
    return this.request(`/api/tenants/${tenantId}`);
  }

  async getTenantStats(tenantId: number) {
    return this.request(`/api/tenants/${tenantId}/stats`);
  }

  // Training
  async getTrainingExamples() {
    return this.request('/api/training/examples');
  }

  async getRecentCalls(limit = 10, minConfidence = 0.7) {
    return this.request(`/api/training/recent-calls?limit=${limit}&minConfidence=${minConfidence}`);
  }

  async rateCall(data: {
    callSid: string;
    qualityScore: number;
    scenario: string;
    whyGood: string;
    exportAsExample?: boolean;
  }) {
    return this.request('/api/training/rate-call', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }
}

export const api = new APIClient();
```

### 2.2 Create WebSocket Client (`src/lib/websocket.ts`)

```typescript
const WS_URL = import.meta.env.VITE_WS_URL || 'ws://localhost:3000';

type WebSocketEvent = {
  type: 'connected' | 'call_started' | 'call_updated' | 'call_ended' | 'new_order' | 'call_escalated';
  data?: any;
  message?: string;
};

type EventCallback = (data: any) => void;

class WebSocketClient {
  private ws: WebSocket | null = null;
  private listeners: Map<string, Set<EventCallback>> = new Map();
  private reconnectInterval = 5000;
  private reconnectTimer: number | null = null;
  private isConnected = false;

  connect() {
    if (this.ws?.readyState === WebSocket.OPEN) {
      return;
    }

    const wsUrl = `${WS_URL}/ws`;
    this.ws = new WebSocket(wsUrl);

    this.ws.onopen = () => {
      console.log('[WebSocket] Connected');
      this.isConnected = true;
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
    };

    this.ws.onmessage = (event) => {
      try {
        const message: WebSocketEvent = JSON.parse(event.data);
        console.log('[WebSocket] Message received:', message);
        this.emit(message.type, message.data || message);
      } catch (err) {
        console.error('[WebSocket] Parse error:', err);
      }
    };

    this.ws.onclose = () => {
      console.log('[WebSocket] Disconnected, reconnecting...');
      this.isConnected = false;
      this.reconnectTimer = window.setTimeout(() => {
        this.connect();
      }, this.reconnectInterval);
    };

    this.ws.onerror = (error) => {
      console.error('[WebSocket] Error:', error);
    };
  }

  disconnect() {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
    this.isConnected = false;
  }

  on(event: string, callback: EventCallback) {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(callback);
  }

  off(event: string, callback: EventCallback) {
    this.listeners.get(event)?.delete(callback);
  }

  private emit(event: string, data: any) {
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      callbacks.forEach(callback => callback(data));
    }
  }

  getConnectionStatus() {
    return this.isConnected;
  }
}

export const ws = new WebSocketClient();
```

### 2.3 Create React Hooks (`src/hooks/useCallData.ts`)

```typescript
import { useState, useEffect } from 'react';
import { api } from '../lib/api';
import { ws } from '../lib/websocket';

export function useActiveCalls() {
  const [calls, setCalls] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Initial fetch
    api
      .getActiveCalls()
      .then((data) => {
        setCalls(data.calls || []);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });

    // WebSocket updates
    const handleCallStart = (data: any) => {
      setCalls((prev) => [...prev, data]);
    };

    const handleCallEnd = (data: any) => {
      setCalls((prev) => prev.filter((c) => c.callSid !== data.callSid));
    };

    ws.on('call_started', handleCallStart);
    ws.on('call_ended', handleCallEnd);

    return () => {
      ws.off('call_started', handleCallStart);
      ws.off('call_ended', handleCallEnd);
    };
  }, []);

  return { calls, loading, error };
}

export function useCallStats() {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getCallStats()
      .then((data) => {
        setStats(data.stats);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });

    // Refresh every 30 seconds
    const interval = setInterval(() => {
      api.getCallStats().then((data) => setStats(data.stats));
    }, 30000);

    return () => clearInterval(interval);
  }, []);

  return { stats, loading, error };
}

export function useMetrics() {
  const [metrics, setMetrics] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getMetrics()
      .then((data) => {
        setMetrics(data);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });

    // Refresh every 10 seconds for live dashboard
    const interval = setInterval(() => {
      api.getMetrics().then(setMetrics);
    }, 10000);

    return () => clearInterval(interval);
  }, []);

  return { metrics, loading, error };
}

export function useCallHistory(filters?: { status?: string }) {
  const [calls, setCalls] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getCalls(filters)
      .then((data) => {
        setCalls(data.calls || []);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, [filters?.status]);

  return { calls, loading, error, refetch: () => api.getCalls(filters).then((data) => setCalls(data.calls)) };
}

export function useCustomers() {
  const [customers, setCustomers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getCustomers()
      .then((data) => {
        setCustomers(data.customers || []);
        setLoading(false);
      })
      .catch((err) => {
        setError(err.message);
        setLoading(false);
      });
  }, []);

  return { customers, loading, error };
}
```

### 2.4 Add Environment Variables to Lovable.dev

In your Lovable.dev project, add these environment variables:

```bash
VITE_API_BASE_URL=https://ai-phone-ordering-tv3y.onrender.com
VITE_WS_URL=wss://ai-phone-ordering-tv3y.onrender.com
```

---

## 🔐 Step 3: Create Login Component

```tsx
import { useState } from 'react';
import { api } from '../lib/api';
import { useNavigate } from 'react-router-dom';

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      await api.login(email, password);
      navigate('/dashboard');
    } catch (err: any) {
      setError(err.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="max-w-md w-full space-y-8 p-8 bg-white rounded-lg shadow">
        <div>
          <h2 className="text-3xl font-bold text-center">AI Phone Ordering Dashboard</h2>
          <p className="mt-2 text-center text-gray-600">Sign in to your account</p>
        </div>
        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          {error && (
            <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded">
              {error}
            </div>
          )}
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
            />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700">
              Password
            </label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 block w-full px-3 py-2 border border-gray-300 rounded-md"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full flex justify-center py-2 px-4 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>
      </div>
    </div>
  );
}
```

---

## 📊 Step 4: Create Dashboard Components

### Live Calls Dashboard

```tsx
import { useActiveCalls } from '../hooks/useCallData';

export function LiveCallsDashboard() {
  const { calls, loading, error } = useActiveCalls();

  if (loading) return <div>Loading active calls...</div>;
  if (error) return <div className="text-red-600">Error: {error}</div>;

  return (
    <div className="space-y-4">
      <h2 className="text-2xl font-bold">Live Calls ({calls.length})</h2>
      <div className="grid gap-4">
        {calls.map((call) => (
          <div key={call.callSid} className="bg-white p-4 rounded-lg shadow">
            <div className="flex justify-between items-start">
              <div>
                <div className="font-semibold">{call.customerPhone}</div>
                <div className="text-sm text-gray-600">Duration: {call.duration}s</div>
              </div>
              <div className="text-right">
                <div className="text-sm">Messages: {call.messageCount}</div>
                <div className="text-sm">Confidence: {(call.currentConfidence * 100).toFixed(0)}%</div>
              </div>
            </div>
          </div>
        ))}
        {calls.length === 0 && (
          <div className="text-gray-500 text-center py-8">No active calls</div>
        )}
      </div>
    </div>
  );
}
```

### Call Statistics

```tsx
import { useCallStats } from '../hooks/useCallData';

export function CallStatistics() {
  const { stats, loading, error } = useCallStats();

  if (loading) return <div>Loading stats...</div>;
  if (error) return <div className="text-red-600">Error: {error}</div>;
  if (!stats) return null;

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <div className="bg-white p-6 rounded-lg shadow">
        <div className="text-gray-600 text-sm">Total Calls</div>
        <div className="text-3xl font-bold">{stats.totalCalls}</div>
      </div>
      <div className="bg-white p-6 rounded-lg shadow">
        <div className="text-gray-600 text-sm">Success Rate</div>
        <div className="text-3xl font-bold text-green-600">{stats.successRate}%</div>
      </div>
      <div className="bg-white p-6 rounded-lg shadow">
        <div className="text-gray-600 text-sm">Avg Confidence</div>
        <div className="text-3xl font-bold">{stats.avgConfidence}</div>
      </div>
      <div className="bg-white p-6 rounded-lg shadow">
        <div className="text-gray-600 text-sm">Completed</div>
        <div className="text-3xl font-bold">{stats.completedCalls}</div>
      </div>
      <div className="bg-white p-6 rounded-lg shadow">
        <div className="text-gray-600 text-sm">Failed</div>
        <div className="text-3xl font-bold text-red-600">{stats.failedCalls}</div>
      </div>
      <div className="bg-white p-6 rounded-lg shadow">
        <div className="text-gray-600 text-sm">Escalated</div>
        <div className="text-3xl font-bold text-orange-600">{stats.escalatedCalls}</div>
      </div>
    </div>
  );
}
```

---

## 🚀 Step 5: Initialize WebSocket

Add this to your main app component or root layout:

```tsx
import { useEffect } from 'react';
import { ws } from './lib/websocket';

function App() {
  useEffect(() => {
    // Connect to WebSocket when app loads
    ws.connect();

    // Disconnect when app unmounts
    return () => {
      ws.disconnect();
    };
  }, []);

  return <div>{/* Your app routes */}</div>;
}
```

---

## ✅ Testing the Integration

### 1. Test Login

```typescript
// In your browser console:
import { api } from './lib/api';
const result = await api.login('admin@example.com', 'password');
console.log(result); // Should return { success: true, token: "...", user: {...} }
```

### 2. Test Protected Endpoint

```typescript
const calls = await api.getCalls();
console.log(calls); // Should return call data
```

### 3. Test WebSocket

```typescript
import { ws } from './lib/websocket';

ws.on('call_started', (data) => {
  console.log('New call started:', data);
});

ws.on('call_ended', (data) => {
  console.log('Call ended:', data);
});
```

---

## 🐛 Troubleshooting

### CORS Errors

If you see CORS errors, make sure:
1. `LOVABLE_FRONTEND_URL` in Render matches your exact Lovable.dev URL
2. You've redeployed the backend after adding the variable

### 401 Unauthorized Errors

If you get 401 errors:
1. Check that you're logged in: `api.getToken()` should return a token
2. Token might be expired (24h default) - log in again
3. Check browser console for error messages

### WebSocket Connection Failures

If WebSocket won't connect:
1. Check that `VITE_WS_URL` uses `wss://` (not `ws://`) for production
2. Verify the URL is correct: `wss://ai-phone-ordering-tv3y.onrender.com`
3. Check browser console for WebSocket errors

---

## 📚 Available API Endpoints

### Authentication
- `POST /api/auth/login` - Login
- `GET /api/auth/verify` - Verify token

### Calls
- `GET /api/calls` - All calls
- `GET /api/calls/active` - Active calls
- `GET /api/calls/failed` - Failed calls
- `GET /api/calls/escalated` - Escalated calls
- `GET /api/calls/:callSid` - Call details
- `GET /api/calls/stats/summary` - Call statistics

### Metrics
- `GET /metrics` - System metrics

### Customers
- `GET /admin/customers` - All customers
- `GET /admin/customers/:phone` - Customer details

### Tenants
- `GET /api/tenants` - All tenants
- `GET /api/tenants/:id` - Tenant details
- `GET /api/tenants/:id/stats` - Tenant stats

### Training
- `GET /api/training/examples` - Training examples
- `GET /api/training/recent-calls` - Recent high-quality calls
- `POST /api/training/rate-call` - Rate a call

---

## 🎉 Next Steps

1. Build your dashboard UI with the components above
2. Add charts using libraries like Recharts or Chart.js
3. Add filtering and search functionality
4. Export data to CSV for reporting
5. Add notifications for important events

---

## 💡 Tips

- Use React Query or SWR for better data fetching and caching
- Add loading skeletons for better UX
- Implement error boundaries for better error handling
- Add pagination for large datasets
- Use Tailwind CSS or shadcn/ui for consistent styling

---

## Need Help?

If you run into issues:
1. Check the browser console for errors
2. Check the Render logs for backend errors
3. Verify all environment variables are set correctly
4. Test API endpoints directly with curl or Postman first
