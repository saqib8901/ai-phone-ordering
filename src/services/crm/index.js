// src/services/crm/index.js
// CRM abstraction layer - main service and factory

const dbMulti = require('../../lib/database-multitenant');

class CRMService {
  constructor() {
    // Cache CRM clients per tenant to avoid recreating on every call
    this.clients = new Map();
  }

  /**
   * Get or create CRM client for a tenant
   * @param {number} tenantId - Tenant ID
   * @returns {BaseCRMClient|null} CRM client or null if not configured
   */
  getClient(tenantId) {
    // Check cache first
    if (this.clients.has(tenantId)) {
      return this.clients.get(tenantId);
    }

    // Get CRM config from database
    const crmConfig = dbMulti.getCrmConfig(tenantId);
    if (!crmConfig || !crmConfig.syncEnabled) {
      return null;
    }

    // Create appropriate client based on provider
    let client = null;
    try {
      switch (crmConfig.provider) {
        case 'gohighlevel':
          const GoHighLevelClient = require('./gohighlevel-client');
          client = new GoHighLevelClient(crmConfig);
          break;
        case 'healow':
          const HealowClient = require('./healow-client');
          client = new HealowClient(crmConfig);
          break;
        default:
          console.warn(`[CRM] Unknown provider: ${crmConfig.provider}`);
          return null;
      }

      // Validate client is configured
      if (!client.isConfigured()) {
        console.warn(`[CRM] Client for tenant ${tenantId} is not properly configured`);
        return null;
      }

      // Cache for future use
      this.clients.set(tenantId, client);
      console.log(`[CRM] Initialized ${crmConfig.provider} client for tenant ${tenantId}`);

      return client;
    } catch (error) {
      console.error(`[CRM] Error creating client for tenant ${tenantId}:`, error.message);
      return null;
    }
  }

  /**
   * Main entry point: Sync call data to CRM
   * @param {Object} data - Call data to sync
   * @param {string} data.callSid - Twilio call SID
   * @param {number} data.tenantId - Tenant ID
   * @param {string} data.customerPhone - Customer phone number
   * @param {string} data.customerName - Customer name (optional)
   * @param {Object} data.extractedOrder - Extracted order data (for restaurants)
   * @param {Object} data.appointmentData - Appointment data (for dental/salon)
   * @param {Array} data.transcript - Conversation messages
   * @param {number} data.duration - Call duration in seconds
   * @param {string} data.finalStatus - Call outcome status
   * @param {Object} data.session - Session object with metadata
   * @returns {Promise<{synced: boolean, results?: Object, reason?: string, error?: string}>}
   */
  async syncCall({
    callSid,
    tenantId,
    customerPhone,
    customerName,
    extractedOrder,
    appointmentData,
    transcript,
    duration,
    finalStatus,
    session
  }) {
    // Skip test calls
    if (session?.isTestCall) {
      console.log('[CRM] Skipping sync for test call');
      return { synced: false, reason: 'test_call' };
    }

    // Only sync calls that reached a meaningful conclusion
    const GHL_SYNC_STATUSES = [
      'appointment_booked',
      'appointment_requested',
      'emergency_appointment_requested',
      'message_left',
      'user_ended',
      'escalated'
    ];
    if (!GHL_SYNC_STATUSES.includes(finalStatus)) {
      console.log(`[CRM] Skipping GHL sync for status: ${finalStatus}`);
      return { synced: false, reason: 'status_not_synced' };
    }

    // Get CRM client
    const client = this.getClient(tenantId);
    if (!client) {
      return { synced: false, reason: 'crm_not_configured' };
    }

    // Get CRM config for sync preferences
    const crmConfig = dbMulti.getCrmConfig(tenantId);
    const results = {};

    try {
      // 1. Sync contact/patient (if enabled and we have phone number)
      // Check if contact was already created during booking (prevents duplicates)
      // CPA message flow creates its own contact too (session.cpaMessageFlow.ghlContactId)
      const existingContactId = appointmentData?.ghlContactId || session?.cpaMessageFlow?.ghlContactId;

      if (existingContactId) {
        // Reuse the contact created during booking - don't create a new one
        console.log(`[CRM] Using existing GHL contact from booking: ${existingContactId}`);
        results.contact = { contactId: existingContactId };
      } else if (crmConfig.syncContacts && customerPhone) {
        const contactData = {
          name: customerName || extractedOrder?.name || appointmentData?.patientName,
          phone: customerPhone,
          email: extractedOrder?.email || appointmentData?.patientEmail,
          metadata: {
            source: 'ai_phone_agent',
            agentTemplate: session?.tenant?.agent_template_key || 'unknown',
            callSid
          }
        };

        results.contact = await client.syncContact(contactData);
      }

      // 2. Sync call log/transcript (if enabled and we have contact)
      if (crmConfig.syncCalls && results.contact) {
        const callData = {
          callSid,
          contact: results.contact,
          transcript: this._formatTranscript(transcript),
          duration: duration || 0,
          outcome: finalStatus || 'unknown',
          metadata: {
            confidenceScore: session?.confidenceScore,
            escalated: session?.escalated,
            agentTemplate: session?.tenant?.agent_template_key
          }
        };

        results.callLog = await client.syncCallLog(callData);
      }

      // 3. Sync appointment (if enabled and appointment was booked)
      // Skip if already synced by cpa-flow-handler (prevents duplicate GHL appointments)
      // Skip if this was a message_left call - no appointment to book
      const isMessageCall = finalStatus === 'message_left';
      if (isMessageCall) {
        console.log(`[CRM] Skipping appointment sync - this was a message call, not appointment`);
      } else if (crmConfig.syncAppointments && appointmentData && results.contact && !appointmentData.ghlAppointmentSynced) {
        results.appointment = await client.syncAppointment({
          contact: results.contact,
          appointmentData,
          callSid,
          transcript: transcript || []
        });
      } else if (appointmentData?.ghlAppointmentSynced) {
        console.log(`[CRM] Skipping appointment sync - already synced during call`);
      }

      console.log(`[CRM] Successfully synced call ${callSid} for tenant ${tenantId}`);
      return { synced: true, results };
    } catch (error) {
      console.error(`[CRM] Sync failed for tenant ${tenantId}:`, error.message);
      return { synced: false, error: error.message };
    }
  }

  /**
   * Format transcript array into readable string
   * @param {Array} messages - Array of message objects
   * @returns {string} Formatted transcript
   */
  _formatTranscript(messages) {
    if (!messages || !Array.isArray(messages)) {
      return '';
    }

    return messages
      .map(m => {
        const role = m.role ? m.role.toUpperCase() : 'UNKNOWN';
        const content = m.content || '';
        return `[${role}]: ${content}`;
      })
      .join('\n');
  }

  /**
   * Clear cached client for a tenant (useful after config changes)
   * @param {number} tenantId - Tenant ID
   */
  clearClientCache(tenantId) {
    this.clients.delete(tenantId);
    console.log(`[CRM] Cleared cached client for tenant ${tenantId}`);
  }

  /**
   * Clear all cached clients
   */
  clearAllClients() {
    this.clients.clear();
    console.log('[CRM] Cleared all cached clients');
  }
}

// Export singleton instance
module.exports = new CRMService();
