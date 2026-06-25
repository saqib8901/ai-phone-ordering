import { useState, useEffect, useCallback } from 'react';
import { tenants, calls, activity, Tenant, CallStats, Call, ActivityLogEntry } from '@/lib/api';

export interface PlatformUser {
  id: number;
  email: string;
  role: 'admin' | 'user';
  tenantId: number | null;
  tenantName: string | null;
  createdAt: number;
}

interface UseDataResult<T> {
  data: T | null;
  loading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

// Hook for fetching all tenants
export function useTenants(): UseDataResult<Tenant[]> {
  const [data, setData] = useState<Tenant[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const tenantList = await tenants.list();
      setData(tenantList);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch tenants'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

// Hook for fetching a single tenant
export function useTenant(id: string): UseDataResult<Tenant> {
  const [data, setData] = useState<Tenant | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchData = useCallback(async () => {
    if (!id) return;
    
    try {
      setLoading(true);
      setError(null);
      const tenant = await tenants.get(id);
      setData(tenant);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch tenant'));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

// Hook for admin platform stats (aggregated from API data)
export interface AdminPlatformStats {
  totalTenants: number;
  activeTenants: number;
  totalCalls: number;
  completedCalls: number;
  failedCalls: number;
  escalatedCalls: number;
  totalRevenue: number;
  successRate: number;
  avgConfidence: number;
  systemHealth: 'healthy' | 'degraded' | 'down';
}

export function useAdminPlatformStats(): UseDataResult<AdminPlatformStats> {
  const [data, setData] = useState<AdminPlatformStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Fetch tenants and call stats in parallel
      const [tenantList, callStats] = await Promise.all([
        tenants.list(),
        calls.stats(),
      ]);

      const stats: AdminPlatformStats = {
        totalTenants: tenantList.length,
        activeTenants: tenantList.length, // All fetched tenants are considered active
        totalCalls: callStats.totalCalls || 0,
        completedCalls: callStats.completedCalls || 0,
        failedCalls: callStats.failedCalls || 0,
        escalatedCalls: callStats.escalatedCalls || 0,
        totalRevenue: callStats.totalRevenue || 0,
        successRate: callStats.successRate || 0,
        avgConfidence: callStats.averageConfidence || 0,
        systemHealth: 'healthy',
      };

      setData(stats);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch platform stats'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

// Hook for all calls (for admin view)
export function useAllCalls(): UseDataResult<Call[]> {
  const [data, setData] = useState<Call[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const allCalls = await calls.list();
      setData(allCalls);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch calls'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

// Hook for tenant-specific calls (for admin tenant detail view)
// Uses the /api/tenants/:id/calls endpoint for admin to view specific tenant's calls
export function useTenantCalls(tenantId: string): UseDataResult<Call[]> {
  const [data, setData] = useState<Call[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchData = useCallback(async () => {
    if (!tenantId) return;
    
    try {
      setLoading(true);
      setError(null);
      // Admin uses tenant-specific endpoint to view a specific tenant's calls
      const tenantCalls = await calls.getByTenantId(tenantId);
      setData(tenantCalls);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch tenant calls'));
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

// Hook for fetching activity logs (admin only)
export function useActivityLogs(tenantId?: string): UseDataResult<ActivityLogEntry[]> {
  const [data, setData] = useState<ActivityLogEntry[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const logs = await activity.list(tenantId);
      setData(logs);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch activity logs'));
    } finally {
      setLoading(false);
    }
  }, [tenantId]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

// Hook for fetching all platform users (admin only)
export function useAdminUsers(): UseDataResult<PlatformUser[]> {
  const [data, setData] = useState<PlatformUser[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('auth_token');
      const response = await fetch(
        'https://ai-phone-ordering-tv3y.onrender.com/api/admin/users',
        { headers: { ...(token && { Authorization: `Bearer ${token}` }) } }
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      setData(data.users || []);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch users'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

// Hook for completed calls analytics
export function useCompletedCallsAnalytics(): UseDataResult<{
  calls: Call[];
  totalCompleted: number;
  totalRevenue: number;
  avgConfidence: number;
  callsByDay: { date: string; count: number; revenue: number }[];
}> {
  const [data, setData] = useState<{
    calls: Call[];
    totalCompleted: number;
    totalRevenue: number;
    avgConfidence: number;
    callsByDay: { date: string; count: number; revenue: number }[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      
      const allCalls = await calls.list('completed');
      
      // Group by day
      const callsByDayMap = new Map<string, { count: number; revenue: number }>();
      let totalRevenue = 0;
      let totalConfidence = 0;
      
      allCalls.forEach((call) => {
        const date = new Date(call.created_at).toISOString().split('T')[0];
        const existing = callsByDayMap.get(date) || { count: 0, revenue: 0 };
        const orderRevenue = call.extracted_order?.total || 0;
        
        callsByDayMap.set(date, {
          count: existing.count + 1,
          revenue: existing.revenue + orderRevenue,
        });
        
        totalRevenue += orderRevenue;
        totalConfidence += call.confidence || 0;
      });

      // Convert map to sorted array
      const callsByDay = Array.from(callsByDayMap.entries())
        .map(([date, data]) => ({ date, ...data }))
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(-30); // Last 30 days

      setData({
        calls: allCalls,
        totalCompleted: allCalls.length,
        totalRevenue,
        avgConfidence: allCalls.length > 0 ? totalConfidence / allCalls.length : 0,
        callsByDay,
      });
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch completed calls analytics'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}
