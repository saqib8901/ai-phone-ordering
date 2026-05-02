// src/services/call-logger.js
const db = require('../lib/database');

/**
 * Call Logger Service
 * Handles comprehensive call logging for observability and analytics
 */

class CallLogger {
  constructor() {
    this.activeCalls = new Map(); // In-memory cache of active calls
    this.wsService = null; // WebSocket service (lazy loaded to avoid circular dependency)
  }

  /**
   * Get WebSocket service (lazy load)
   */
  getWsService() {
    if (!this.wsService) {
      try {
        this.wsService = require('./websocket');
      } catch (err) {
        // WebSocket not available yet
      }
    }
    return this.wsService;
  }

  /**
   * Start tracking a new call
   * @param {string} callSid - Twilio call SID
   * @param {string} customerPhone - Customer phone number
   * @param {number} tenantId - Tenant ID (defaults to 1 for backwards compatibility)
   */
  startCall(callSid, customerPhone, tenantId = 1) {
    const callData = {
      callSid,
      customerPhone,
      tenantId,  // Track which tenant this call belongs to
      startTime: Date.now(),
      transcript: [],
      stateHistory: [],
      clarificationCount: 0,
      confusionCount: 0,
      sttConfidences: [],
      validationErrors: []
    };

    this.activeCalls.set(callSid, callData);

    // Create initial database record with tenant_id
    db.saveCallLog({
      callSid,
      customerPhone,
      finalStatus: 'in_progress',
      tenant_id: tenantId  // Save tenant_id to database
    });

    // Broadcast call start via WebSocket
    const ws = this.getWsService();
    if (ws) {
      ws.broadcastCallStart(callData);
    }

    console.log(`[CallLogger] Started tracking call ${callSid} from ${customerPhone} (Tenant: ${tenantId})`);
  }

  /**
   * Log a message exchange
   * @param {string} callSid - Call SID
   * @param {string} role - 'user' or 'assistant'
   * @param {string} content - Message content
   * @param {number} sttConfidence - STT confidence (0-1), optional
   */
  logMessage(callSid, role, content, sttConfidence = 1.0) {
    const call = this.activeCalls.get(callSid);
    if (!call) {
      console.warn(`[CallLogger] Call ${callSid} not found in active calls`);
      return;
    }

    call.transcript.push({
      role,
      content,
      timestamp: Date.now(),
      sttConfidence: role === 'user' ? sttConfidence : undefined
    });

    if (role === 'user' && sttConfidence < 1.0) {
      call.sttConfidences.push(sttConfidence);
    }

    // Broadcast call update
    const ws = this.getWsService();
    if (ws && call.transcript.length % 2 === 0) { // Broadcast every 2 messages to reduce traffic
      ws.broadcastCallUpdate(call);
    }
  }

  /**
   * Log a state transition
   * @param {string} callSid - Call SID
   * @param {string} fromState - Previous state
   * @param {string} toState - New state
   * @param {string} reason - Reason for transition
   */
  logStateTransition(callSid, fromState, toState, reason = '') {
    const call = this.activeCalls.get(callSid);
    if (!call) return;

    call.stateHistory.push({
      fromState,
      toState,
      reason,
      timestamp: Date.now()
    });

    console.log(`[CallLogger] ${callSid}: ${fromState} → ${toState} (${reason})`);
  }

  /**
   * Increment clarification count
   * @param {string} callSid - Call SID
   */
  incrementClarification(callSid) {
    const call = this.activeCalls.get(callSid);
    if (!call) return;

    call.clarificationCount++;
    console.log(`[CallLogger] ${callSid}: Clarification count = ${call.clarificationCount}`);
  }

  /**
   * Increment confusion count
   * @param {string} callSid - Call SID
   */
  incrementConfusion(callSid) {
    const call = this.activeCalls.get(callSid);
    if (!call) return;

    call.confusionCount++;
    console.log(`[CallLogger] ${callSid}: Confusion count = ${call.confusionCount}`);
  }

  /**
   * Log validation errors
   * @param {string} callSid - Call SID
   * @param {Array<string>} errors - Validation errors
   */
  logValidationErrors(callSid, errors) {
    const call = this.activeCalls.get(callSid);
    if (!call) return;

    call.validationErrors.push(...errors);
  }

  /**
   * Calculate overall confidence score
   * @param {Object} call - Call data
   * @returns {number} Confidence score (0-1)
   */
  calculateConfidenceScore(call) {
    let score = 1.0;

    // Factor 1: STT confidence (average of all user messages)
    if (call.sttConfidences.length > 0) {
      const avgSTT = call.sttConfidences.reduce((a, b) => a + b, 0) / call.sttConfidences.length;
      score *= avgSTT;
    }

    // Factor 2: Clarification penalty (each clarification reduces confidence by 10%)
    const clarificationPenalty = Math.min(call.clarificationCount * 0.1, 0.5);
    score *= (1 - clarificationPenalty);

    // Factor 3: Confusion penalty (each confusion reduces confidence by 15%)
    const confusionPenalty = Math.min(call.confusionCount * 0.15, 0.6);
    score *= (1 - confusionPenalty);

    // Factor 4: Validation error penalty (each error reduces by 20%)
    const validationPenalty = Math.min(call.validationErrors.length * 0.2, 0.6);
    score *= (1 - validationPenalty);

    return Math.max(score, 0);
  }

  /**
   * End a call and save final log
   * @param {string} callSid - Call SID
   * @param {string} finalStatus - Final status (completed, failed, error, escalated)
   * @param {Object} extractedOrder - Final extracted order
   * @param {boolean} escalated - Whether call was escalated
   * @param {string} escalationReason - Reason for escalation
   */
  endCall(callSid, finalStatus, extractedOrder = null, escalated = false, escalationReason = null, session = null) {
    const call = this.activeCalls.get(callSid);
    if (!call) {
      console.warn(`[CallLogger] Cannot end call ${callSid} - not found in active calls`);
      return;
    }

    const durationSeconds = Math.floor((Date.now() - call.startTime) / 1000);
    const confidenceScore = this.calculateConfidenceScore(call);

    // Prefer session.messages (most complete) over callLogger's internal transcript
    // session.messages captures every turn; call.transcript may miss some CPA paths
    let transcriptText;
    if (session?.messages?.length) {
      transcriptText = session.messages
        .filter(msg => msg.role === 'user' || msg.role === 'assistant')
        .map(msg => `[${msg.role.toUpperCase()}]: ${msg.content}`)
        .join('\n');
    } else {
      transcriptText = call.transcript
        .map(msg => `[${msg.role.toUpperCase()}]: ${msg.content}`)
        .join('\n');
    }

    // Calculate average STT confidence
    const avgSTT = call.sttConfidences.length > 0
      ? call.sttConfidences.reduce((a, b) => a + b, 0) / call.sttConfidences.length
      : 1.0;

    // NEW: Get test call flag and agent template from session
    const isTestCall = session?.isTestCall ? 1 : 0;
    const agentTemplateUsed = session?.tenantSettings?.agent_template_key || null;

    // Update database with final data
    try {
      db.updateCallLog(callSid, {
        customerPhone: call.customerPhone,
        durationSeconds,
        transcript: transcriptText,
        extractedOrder,
        validationErrors: call.validationErrors,
        confidenceScore,
        finalStatus,
        sttConfidence: avgSTT,
        clarificationCount: call.clarificationCount,
        confusionCount: call.confusionCount,
        stateHistory: call.stateHistory,
        escalated,
        escalationReason,
        is_test_call: isTestCall,
        agent_template_used: agentTemplateUsed
      });
    } catch (dbErr) {
      console.error(`[CallLogger] DB update failed for ${callSid}:`, dbErr.message);
    }

    // NEW: Increment test call counter for tenant
    if (isTestCall && session?.tenantId) {
      const dbMulti = require('../lib/database-multitenant');
      dbMulti.incrementTestCallCount(session.tenantId);
      console.log(`[CallLogger] Incremented test call count for tenant ${session.tenantId}`);
    }

    console.log(`[CallLogger] Ended call ${callSid}: status=${finalStatus}, confidence=${confidenceScore.toFixed(2)}, duration=${durationSeconds}s, transcript_chars=${transcriptText?.length || 0}, session_msgs=${session?.messages?.length || 0}`);

    // Broadcast call end via WebSocket
    const ws = this.getWsService();
    if (ws) {
      ws.broadcastCallEnd(callSid, finalStatus, extractedOrder);
      if (escalated) {
        ws.broadcastEscalation(callSid, escalationReason);
      }
      if (finalStatus === 'completed' && extractedOrder) {
        ws.broadcastNewOrder(extractedOrder);
      }
    }

    // Sync to CRM (async, don't block call completion)
    const crmService = require('./crm');
    crmService.syncCall({
      callSid,
      tenantId: call.tenantId,
      customerPhone: extractedOrder?.phone || session?.appointmentFlow?.patientPhone,
      customerName: extractedOrder?.name || session?.appointmentFlow?.patientName,
      extractedOrder,
      appointmentData: session?.appointmentFlow,
      transcript: call.transcript,
      duration: durationSeconds,
      finalStatus,
      session
    }).catch(error => {
      console.error('[CallLogger] CRM sync error:', error.message);
      // Don't fail call completion if CRM sync fails
    });

    // Remove from active calls
    this.activeCalls.delete(callSid);
  }

  /**
   * Get active call data
   * @param {string} callSid - Call SID
   * @returns {Object|null} Active call data
   */
  getActiveCall(callSid) {
    return this.activeCalls.get(callSid) || null;
  }

  /**
   * Get all active calls
   * @returns {Array<Object>} List of active calls
   */
  getActiveCalls() {
    return Array.from(this.activeCalls.values());
  }

  /**
   * Check if confidence is below threshold
   * @param {string} callSid - Call SID
   * @param {number} threshold - Confidence threshold (default 0.5)
   * @returns {boolean} True if confidence is low
   */
  isLowConfidence(callSid, threshold = 0.5) {
    const call = this.activeCalls.get(callSid);
    if (!call) return false;

    const confidence = this.calculateConfidenceScore(call);
    return confidence < threshold;
  }

  /**
   * Get current confidence score for active call
   * @param {string} callSid - Call SID
   * @returns {number} Current confidence score
   */
  getCurrentConfidence(callSid) {
    const call = this.activeCalls.get(callSid);
    if (!call) return 1.0;

    return this.calculateConfidenceScore(call);
  }
}

// Singleton instance
const callLogger = new CallLogger();

module.exports = callLogger;
