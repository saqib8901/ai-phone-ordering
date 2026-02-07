// src/services/websocket.js
const WebSocket = require('ws');

/**
 * WebSocket Service for real-time dashboard updates
 */

class WebSocketService {
  constructor() {
    this.wss = null;
    this.clients = new Set();
  }

  /**
   * Initialize WebSocket server
   * @param {http.Server} server - HTTP server instance
   */
  initialize(server) {
    const LOVABLE_FRONTEND_URL = process.env.LOVABLE_FRONTEND_URL || 'https://your-app.lovable.dev';

    // Create WebSocket server WITHOUT attaching to HTTP server
    // We'll handle upgrades manually to avoid conflicts with other WS servers
    this.wss = new WebSocket.Server({ noServer: true });

    // Allowed origins for WebSocket connections
    const allowedOrigins = [
      LOVABLE_FRONTEND_URL,
      'http://localhost:5173',
      'http://localhost:3000',
      'http://127.0.0.1:5173',
      'http://127.0.0.1:3000'
    ];

    // Manually handle upgrade requests for /ws path
    server.on('upgrade', (request, socket, head) => {
      const pathname = request.url;

      if (pathname === '/ws') {
        const origin = request.headers.origin;

        // Check if origin is allowed
        const isAllowed = allowedOrigins.some(allowed => origin === allowed || origin?.includes(allowed));
        const isLovable = origin?.includes('lovableproject.com') || origin?.includes('lovable.dev') || origin?.includes('lovable.app');

        if (isAllowed || isLovable) {
          this.wss.handleUpgrade(request, socket, head, (ws) => {
            this.wss.emit('connection', ws, request);
          });
        } else {
          console.warn(`[WebSocket] Blocked origin: ${origin}`);
          socket.destroy();
        }
      }
      // Let other paths pass through to other WebSocket servers (like /media-stream)
    });

    this.wss.on('connection', (ws, req) => {
      console.log(`[WebSocket] New client connected from ${req.headers.origin || 'unknown'}`);
      this.clients.add(ws);

      ws.on('close', () => {
        console.log('[WebSocket] Client disconnected');
        this.clients.delete(ws);
      });

      ws.on('error', (error) => {
        console.error('[WebSocket] Error:', error);
        this.clients.delete(ws);
      });

      // Send initial connection confirmation
      this.sendToClient(ws, {
        type: 'connected',
        message: 'Connected to live dashboard'
      });
    });

    console.log('[WebSocket] Server initialized');
  }

  /**
   * Send message to a specific client
   * @param {WebSocket} ws - WebSocket client
   * @param {Object} data - Data to send
   */
  sendToClient(ws, data) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(data));
    }
  }

  /**
   * Broadcast message to all connected clients
   * @param {Object} data - Data to broadcast
   */
  broadcast(data) {
    const message = JSON.stringify(data);
    this.clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(message);
      }
    });
  }

  /**
   * Broadcast call start event
   * @param {Object} call - Call data
   */
  broadcastCallStart(call) {
    this.broadcast({
      type: 'call_started',
      data: {
        callSid: call.callSid,
        customerPhone: call.customerPhone,
        timestamp: Date.now()
      }
    });
  }

  /**
   * Broadcast call update event
   * @param {Object} call - Call data
   */
  broadcastCallUpdate(call) {
    this.broadcast({
      type: 'call_updated',
      data: {
        callSid: call.callSid,
        messageCount: call.transcript?.length || 0,
        confusionCount: call.confusionCount,
        clarificationCount: call.clarificationCount,
        timestamp: Date.now()
      }
    });
  }

  /**
   * Broadcast call end event
   * @param {string} callSid - Call SID
   * @param {string} finalStatus - Final status
   * @param {Object} order - Extracted order
   */
  broadcastCallEnd(callSid, finalStatus, order) {
    this.broadcast({
      type: 'call_ended',
      data: {
        callSid,
        finalStatus,
        order,
        timestamp: Date.now()
      }
    });
  }

  /**
   * Broadcast new order event
   * @param {Object} order - Order data
   */
  broadcastNewOrder(order) {
    this.broadcast({
      type: 'new_order',
      data: order
    });
  }

  /**
   * Broadcast escalation event
   * @param {string} callSid - Call SID
   * @param {string} reason - Escalation reason
   */
  broadcastEscalation(callSid, reason) {
    this.broadcast({
      type: 'call_escalated',
      data: {
        callSid,
        reason,
        timestamp: Date.now()
      }
    });
  }

  /**
   * NEW: Broadcast phone number request created
   * @param {Object} request - Phone request data
   */
  broadcastPhoneRequest(request) {
    this.broadcast({
      type: 'phone_request_created',
      data: {
        ...request,
        timestamp: Date.now()
      }
    });
  }

  /**
   * NEW: Broadcast phone number request approved
   * @param {Object} data - Approval data
   */
  broadcastPhoneRequestApproved(data) {
    this.broadcast({
      type: 'phone_request_approved',
      data: {
        ...data,
        timestamp: Date.now()
      }
    });
  }

  /**
   * NEW: Broadcast test call completed
   * @param {Object} call - Test call data
   */
  broadcastTestCallCompleted(call) {
    this.broadcast({
      type: 'test_call_completed',
      data: {
        ...call,
        timestamp: Date.now()
      }
    });
  }

  /**
   * Get number of connected clients
   * @returns {number} Number of clients
   */
  getClientCount() {
    return this.clients.size;
  }
}

// Singleton instance
const wsService = new WebSocketService();

module.exports = wsService;
