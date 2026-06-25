import { useState, useEffect, useCallback, useRef } from 'react';
import { calls, metrics, customers, Call, CallStats, Metrics, Customer } from '@/lib/api';
import { wsClient, CallStartedEvent, CallUpdatedEvent, CallEndedEvent, CallEscalatedEvent, NewOrderEvent } from '@/lib/websocket';
import { toast } from 'sonner';

// Convert WebSocket timestamp (could be number or string) to ISO string
function toISO(ts: string | number | undefined): string {
  if (!ts) return new Date().toISOString();
  if (typeof ts === 'string') return ts;
  if (ts < 10000000000) return new Date(ts * 1000).toISOString();
  return new Date(ts).toISOString();
}

interface UseDataResult<T> {
  data: T | null;
  loading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
}

// Hook for active calls with WebSocket updates
export function useActiveCalls(): UseDataResult<Call[]> {
  const [data, setData] = useState<Call[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const activeCalls = await calls.getActive();
      setData(activeCalls);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch active calls'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();

    // Connect WebSocket and listen for updates
    wsClient.connect();

    const unsubStart = wsClient.on('call_started', (event) => {
      const e = event as CallStartedEvent;
      setData((prev) => [
        ...(prev || []),
        {
          id: e.callSid,
          callSid: e.callSid,
          customerPhone: e.customerPhone,
          status: 'in-progress' as const,
          created_at: toISO(e.timestamp),
        },
      ]);
    });

    const unsubUpdate = wsClient.on('call_updated', (event) => {
      const e = event as CallUpdatedEvent;
      setData((prev) =>
        prev?.map((call) =>
          call.callSid === e.callSid
            ? { ...call, updated_at: toISO(e.timestamp) }
            : call
        ) || null
      );
    });

    const unsubEnd = wsClient.on('call_ended', (event) => {
      const e = event as CallEndedEvent;
      setData((prev) => prev?.filter((call) => call.callSid !== e.callSid) || null);
    });

    return () => {
      unsubStart();
      unsubUpdate();
      unsubEnd();
    };
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

// Hook for call statistics with auto-refresh
export function useCallStats(refreshInterval = 30000): UseDataResult<CallStats> {
  const [data, setData] = useState<CallStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setError(null);
      const stats = await calls.stats();
      setData(stats);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch call stats'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();

    const interval = setInterval(fetchData, refreshInterval);
    return () => clearInterval(interval);
  }, [fetchData, refreshInterval]);

  return { data, loading, error, refetch: fetchData };
}

// Hook for system metrics with auto-refresh
export function useMetrics(refreshInterval = 10000): UseDataResult<Metrics> {
  const [data, setData] = useState<Metrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setError(null);
      const metricsData = await metrics.get();
      setData(metricsData);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch metrics'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();

    const interval = setInterval(fetchData, refreshInterval);
    return () => clearInterval(interval);
  }, [fetchData, refreshInterval]);

  return { data, loading, error, refetch: fetchData };
}

// Hook for call history with filters and real-time updates
interface CallHistoryFilters {
  status?: 'all' | 'completed' | 'failed' | 'escalated' | 'in-progress';
  page?: number;
  limit?: number;
}

export function useCallHistory(filters: CallHistoryFilters = {}): UseDataResult<Call[]> & {
  totalPages: number;
} {
  const [data, setData] = useState<Call[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const [totalPages, setTotalPages] = useState(1);
  const allCallsRef = useRef<Call[]>([]);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const status = filters.status === 'all' ? undefined : filters.status;
      
      // Backend automatically filters by tenant via JWT authentication
      const allCalls = await calls.list(status);
      
      allCallsRef.current = allCalls;
      
      // Client-side pagination
      const page = filters.page || 1;
      const limit = filters.limit || 20;
      const start = (page - 1) * limit;
      const paginatedCalls = allCalls.slice(start, start + limit);
      
      setData(paginatedCalls);
      setTotalPages(Math.ceil(allCalls.length / limit));
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch call history'));
    } finally {
      setLoading(false);
    }
  }, [filters.status, filters.page, filters.limit]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Subscribe to WebSocket events for real-time updates
  useEffect(() => {
    wsClient.connect();

    const handleCallStarted = (event: unknown) => {
      const e = event as CallStartedEvent;
      toast.info('📞 New call started', {
        description: `Customer: ${e.customerPhone}`,
      });
      
      // Only add to list if we're on "all" or "in-progress" filter
      if (filters.status === 'all' || filters.status === 'in-progress' || !filters.status) {
        const newCall: Call = {
          id: e.callSid,
          callSid: e.callSid,
          customerPhone: e.customerPhone,
          status: 'in-progress',
          created_at: toISO(e.timestamp),
        };
        
        setData((prev) => {
          if (!prev) return [newCall];
          // Add to beginning of list
          const updated = [newCall, ...prev];
          // Respect pagination limit
          const limit = filters.limit || 20;
          return updated.slice(0, limit);
        });
      }
    };

    const handleCallEnded = (event: unknown) => {
      const e = event as CallEndedEvent;
      
      // Show appropriate toast based on status
      if (e.finalStatus === 'completed' && e.order) {
        toast.success('✅ Call completed with order', {
          description: `Total: $${(e.order.total / 100).toFixed(2)} - ${e.order.items.length} item(s)`,
        });
      } else if (e.finalStatus === 'completed') {
        toast.success('✅ Call completed');
      } else if (e.finalStatus === 'failed') {
        toast.error('❌ Call failed', {
          description: `Call ${e.callSid} ended unsuccessfully`,
        });
      }

      // Update call status in list
      setData((prev) => {
        if (!prev) return prev;
        return prev.map((call) =>
          call.callSid === e.callSid
            ? { ...call, status: e.finalStatus, extracted_order: e.order ? {
                items: e.order.items.map(i => ({ ...i, price: i.price / 100 })),
                total: e.order.total / 100,
                delivery_method: e.order.delivery_method,
              } : undefined }
            : call
        );
      });
      
      // Refetch to get complete data
      setTimeout(() => fetchData(), 1000);
    };

    const handleCallEscalated = (event: unknown) => {
      const e = event as CallEscalatedEvent;
      toast.warning('⚠️ Call escalated to human', {
        description: e.reason || 'Customer requested assistance',
      });

      setData((prev) => {
        if (!prev) return prev;
        return prev.map((call) =>
          call.callSid === e.callSid
            ? { ...call, status: 'escalated' as const }
            : call
        );
      });
    };

    const handleNewOrder = (event: unknown) => {
      const e = event as NewOrderEvent;
      toast.success('🎉 New order received!', {
        description: `$${(e.total / 100).toFixed(2)} from ${e.customerPhone}`,
      });
    };

    const handleCallUpdated = (event: unknown) => {
      const e = event as CallUpdatedEvent;
      setData((prev) => {
        if (!prev) return prev;
        return prev.map((call) =>
          call.callSid === e.callSid
            ? { ...call, updated_at: toISO(e.timestamp) }
            : call
        );
      });
    };

    const unsubStart = wsClient.on('call_started', handleCallStarted);
    const unsubEnd = wsClient.on('call_ended', handleCallEnded);
    const unsubEscalated = wsClient.on('call_escalated', handleCallEscalated);
    const unsubNewOrder = wsClient.on('new_order', handleNewOrder);
    const unsubUpdated = wsClient.on('call_updated', handleCallUpdated);

    return () => {
      unsubStart();
      unsubEnd();
      unsubEscalated();
      unsubNewOrder();
      unsubUpdated();
    };
  }, [filters.status, filters.limit, fetchData]);

  return { data, loading, error, refetch: fetchData, totalPages };
}

// Hook for customers data
export function useCustomers(): UseDataResult<Customer[]> {
  const [data, setData] = useState<Customer[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const customerList = await customers.list();
      setData(customerList);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch customers'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}

// Hook for single customer details
export function useCustomerDetails(phone: string): UseDataResult<Customer> {
  const [data, setData] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchData = useCallback(async () => {
    if (!phone) return;
    
    try {
      setLoading(true);
      setError(null);
      const customer = await customers.getByPhone(phone);
      setData(customer);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch customer details'));
    } finally {
      setLoading(false);
    }
  }, [phone]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return { data, loading, error, refetch: fetchData };
}
