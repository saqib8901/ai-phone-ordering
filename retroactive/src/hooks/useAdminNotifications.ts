import { useState, useEffect, useCallback } from 'react';
import { adminNotifications, AdminNotification } from '@/lib/api';
import { wsClient } from '@/lib/websocket';

export function useAdminNotifications(limit = 10) {
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  const fetchNotifications = useCallback(async () => {
    try {
      const [notifData, countData] = await Promise.all([
        adminNotifications.list(limit),
        adminNotifications.getUnreadCount(),
      ]);
      setNotifications(notifData);
      setUnreadCount(countData);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to fetch notifications'));
    } finally {
      setLoading(false);
    }
  }, [limit]);

  const markAsRead = async (id: string) => {
    try {
      await adminNotifications.markAsRead(id);
      setNotifications(prev =>
        prev.map(n => (n.id === id ? { ...n, isRead: true } : n))
      );
      setUnreadCount(prev => Math.max(0, prev - 1));
    } catch (err) {
      console.error('Failed to mark notification as read:', err);
    }
  };

  const markAllAsRead = async () => {
    try {
      await adminNotifications.markAllAsRead();
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
      setUnreadCount(0);
    } catch (err) {
      console.error('Failed to mark all notifications as read:', err);
    }
  };

  useEffect(() => {
    fetchNotifications();

    // Listen for real-time notification events
    const handleNewNotification = (data: any) => {
      if (data.notification) {
        setNotifications(prev => [data.notification, ...prev.slice(0, limit - 1)]);
        setUnreadCount(prev => prev + 1);
      }
    };

    // Subscribe to WebSocket events
    const unsubscribe = wsClient.on('new_notification', handleNewNotification);

    // Poll every 30 seconds as fallback
    const interval = setInterval(fetchNotifications, 30000);

    return () => {
      unsubscribe();
      clearInterval(interval);
    };
  }, [fetchNotifications, limit]);

  return {
    notifications,
    unreadCount,
    loading,
    error,
    markAsRead,
    markAllAsRead,
    refetch: fetchNotifications,
  };
}
