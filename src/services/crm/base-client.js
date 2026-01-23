// src/services/crm/base-client.js
// Base class for all CRM client implementations

class BaseCRMClient {
  constructor(config) {
    this.config = config;
    this.provider = config.provider;
    this.apiKey = config.apiKey;
    this.locationId = config.locationId;
    this.endpoint = config.endpoint;
  }

  /**
   * Sync contact/patient to CRM
   * Must be implemented by subclasses
   * @param {Object} data - Contact data
   * @param {string} data.name - Full name
   * @param {string} data.phone - Phone number (E.164 format)
   * @param {string} data.email - Email address (optional)
   * @param {Object} data.metadata - Additional metadata
   * @returns {Promise<{contactId: string, created: boolean}>}
   */
  async syncContact({ name, phone, email, metadata }) {
    throw new Error('syncContact() must be implemented by subclass');
  }

  /**
   * Sync call log/transcript to CRM
   * Must be implemented by subclasses
   * @param {Object} data - Call log data
   * @param {string} data.callSid - Twilio call SID
   * @param {Object} data.contact - Contact object from syncContact()
   * @param {string} data.transcript - Call transcript
   * @param {number} data.duration - Call duration in seconds
   * @param {string} data.outcome - Call outcome status
   * @param {Object} data.metadata - Additional metadata
   * @returns {Promise<{noteId: string}>}
   */
  async syncCallLog({ callSid, contact, transcript, duration, outcome, metadata }) {
    throw new Error('syncCallLog() must be implemented by subclass');
  }

  /**
   * Sync appointment/booking to CRM
   * Must be implemented by subclasses
   * @param {Object} data - Appointment data
   * @param {Object} data.contact - Contact object from syncContact()
   * @param {Object} data.appointmentData - Appointment details
   * @param {string} data.callSid - Twilio call SID
   * @returns {Promise<{appointmentId: string}>}
   */
  async syncAppointment({ contact, appointmentData, callSid }) {
    throw new Error('syncAppointment() must be implemented by subclass');
  }

  /**
   * Check if CRM client is properly configured
   * @returns {boolean}
   */
  isConfigured() {
    return !!(this.apiKey && this.locationId);
  }

  /**
   * Log CRM sync operation
   * @param {string} type - Operation type (Contact, CallLog, Appointment)
   * @param {boolean} success - Whether sync succeeded
   * @param {Object} details - Additional details
   */
  logSync(type, success, details = {}) {
    const status = success ? '✓' : '✗';
    const detailsStr = Object.keys(details).length > 0 ? JSON.stringify(details) : '';
    console.log(`[CRM:${this.provider}] ${type} sync ${status}`, detailsStr);
  }

  /**
   * Format error for logging
   * @param {Error} error - Error object
   * @returns {string}
   */
  formatError(error) {
    return error.response?.data?.message || error.message || 'Unknown error';
  }
}

module.exports = BaseCRMClient;
