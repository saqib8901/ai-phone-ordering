// WebSocket Client for Real-time Updates
const WS_URL = 'wss://ai-phone-ordering-tv3y.onrender.com';

export interface CallStartedEvent {
  callSid: string;
  customerPhone: string;
  timestamp: string | number;
}

export interface CallUpdatedEvent {
  callSid: string;
  messageCount: number;
  confusionCount: number;
  timestamp: string | number;
}

export interface CallEndedEvent {
  callSid: string;
  finalStatus: 'completed' | 'failed' | 'escalated';
  order?: {
    items: { name: string; quantity: number; price: number }[];
    total: number;
    delivery_method: 'pickup' | 'delivery';
  };
  timestamp: string | number;
}

export interface NewOrderEvent {
  orderId: string;
  callSid: string;
  customerPhone: string;
  items: { name: string; quantity: number; price: number }[];
  total: number;
  timestamp: string | number;
}

export interface CallEscalatedEvent {
  callSid: string;
  reason: string;
  timestamp: string | number;
}

export type WebSocketEventType =
  | 'call_started'
  | 'call_updated'
  | 'call_ended'
  | 'new_order'
  | 'call_escalated'
  | 'new_notification'
  | 'phone_request_approved'
  | 'test_call_completed'
  | 'connected'
  | 'disconnected'
  | 'error';

export type WebSocketEventData =
  | CallStartedEvent
  | CallUpdatedEvent
  | CallEndedEvent
  | NewOrderEvent
  | CallEscalatedEvent
  | { message: string }
  | Error;

type EventListener = (data: WebSocketEventData) => void;

class WebSocketClient {
  private socket: WebSocket | null = null;
  private listeners: Map<WebSocketEventType, Set<EventListener>> = new Map();
  private reconnectInterval: number = 10000; // 10 seconds between retries
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private isConnecting: boolean = false;
  private shouldReconnect: boolean = true;
  private maxRetries: number = 5;
  private retryCount: number = 0;
  private wsEnabled: boolean = true;

  connect(): void {
    // Skip WebSocket connection - not required for main functionality
    // The app works fully with HTTP API calls
    if (!this.wsEnabled) {
      return;
    }

    if (this.socket?.readyState === WebSocket.OPEN || this.isConnecting) {
      return;
    }

    if (this.retryCount >= this.maxRetries) {
      console.log('[WebSocket] Max retries reached, giving up');
      return;
    }

    this.isConnecting = true;
    this.shouldReconnect = true;

    try {
      const token = localStorage.getItem('auth_token');
      const wsUrl = token
        ? `${WS_URL}/ws?token=${token}`
        : `${WS_URL}/ws`;

      this.socket = new WebSocket(wsUrl);

      this.socket.onopen = () => {
        this.isConnecting = false;
        this.retryCount = 0;
        console.log('[WebSocket] Connected');
        this.emit('connected', { message: 'Connected to server' });
      };

      this.socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          const eventType = message.type as WebSocketEventType;
          const eventData = message.data;

          if (eventType) {
            this.emit(eventType, eventData);
          }
        } catch (error) {
          console.error('[WebSocket] Failed to parse message:', error);
        }
      };

      this.socket.onclose = () => {
        this.isConnecting = false;
        console.log('[WebSocket] Disconnected');
        this.emit('disconnected', { message: 'Disconnected from server' });
        this.scheduleReconnect();
      };

      this.socket.onerror = () => {
        this.isConnecting = false;
        this.retryCount++;
        // Only log once, not on every retry
        if (this.retryCount === 1) {
          console.log('[WebSocket] Connection not available - using HTTP polling');
        }
        this.emit('error', new Error('WebSocket connection error'));
      };
    } catch (error) {
      this.isConnecting = false;
      this.retryCount++;
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (!this.shouldReconnect || !this.wsEnabled) return;
    if (this.retryCount >= this.maxRetries) return;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }

    this.reconnectTimer = setTimeout(() => {
      this.connect();
    }, this.reconnectInterval);
  }

  disconnect(): void {
    this.shouldReconnect = false;

    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
  }

  on(event: WebSocketEventType, listener: EventListener): () => void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    this.listeners.get(event)!.add(listener);

    // Return unsubscribe function
    return () => {
      this.listeners.get(event)?.delete(listener);
    };
  }

  off(event: WebSocketEventType, listener: EventListener): void {
    this.listeners.get(event)?.delete(listener);
  }

  private emit(event: WebSocketEventType, data: WebSocketEventData): void {
    this.listeners.get(event)?.forEach((listener) => {
      try {
        listener(data);
      } catch (error) {
        console.error(`[WebSocket] Error in listener for ${event}:`, error);
      }
    });
  }

  send(data: object): void {
    if (this.socket?.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(data));
    } else {
      console.warn('[WebSocket] Cannot send - not connected');
    }
  }

  isConnected(): boolean {
    return this.socket?.readyState === WebSocket.OPEN;
  }
}

// Singleton instance
export const wsClient = new WebSocketClient();
