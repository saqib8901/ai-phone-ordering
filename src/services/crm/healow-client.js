// src/services/crm/healow-client.js
// Healow CRM/EHR integration

const BaseCRMClient = require('./base-client');
const axios = require('axios');

class HealowClient extends BaseCRMClient {
  constructor(config) {
    super(config);
    this.baseURL = config.endpoint || 'https://api.healow.com/v1';
    this.axios = axios.create({
      baseURL: this.baseURL,
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        'X-Practice-ID': this.locationId
      },
      timeout: 10000 // 10 second timeout
    });
  }

  /**
   * Sync patient to Healow
   * Searches for existing patient by phone, creates if not found
   */
  async syncContact({ name, phone, email, metadata }) {
    try {
      // First, search for existing patient by phone
      const searchResponse = await this.axios.get('/patients/search', {
        params: { phone }
      });

      let patientId;
      let action;

      if (searchResponse.data.patients && searchResponse.data.patients.length > 0) {
        // Patient exists - use existing record
        patientId = searchResponse.data.patients[0].id;
        action = 'found_existing';
        this.logSync('Contact', true, { patientId, action, phone });
      } else {
        // Create new patient
        const nameParts = (name || 'Unknown Caller').split(' ');
        const firstName = nameParts[0] || 'Unknown';
        const lastName = nameParts.slice(1).join(' ') || 'Caller';

        const createResponse = await this.axios.post('/patients', {
          firstName,
          lastName,
          phoneNumber: phone,
          email: email || undefined,
          source: metadata.source || 'ai_phone_agent',
          dateOfBirth: null, // Will be collected later
          gender: null // Will be collected later
        });

        patientId = createResponse.data.patient.id;
        action = 'created_new';
        this.logSync('Contact', true, { patientId, action, firstName, lastName });
      }

      return {
        patientId,
        created: action === 'created_new'
      };
    } catch (error) {
      const errorMsg = this.formatError(error);
      this.logSync('Contact', false, { error: errorMsg, phone });
      throw new Error(`Healow patient sync failed: ${errorMsg}`);
    }
  }

  /**
   * Sync call log to Healow
   * Adds encounter note to patient chart
   */
  async syncCallLog({ callSid, contact, transcript, duration, outcome, metadata }) {
    try {
      const noteContent = this._formatEncounterNote({
        callSid,
        duration,
        outcome,
        transcript,
        metadata
      });

      // Healow API: Add encounter note to patient chart
      const response = await this.axios.post(`/patients/${contact.patientId}/notes`, {
        noteType: 'phone_call',
        noteDate: new Date().toISOString(),
        content: noteContent,
        duration: duration,
        outcome: outcome,
        metadata: {
          callSid,
          agentTemplate: metadata.agentTemplate,
          source: 'ai_phone_agent'
        }
      });

      const noteId = response.data.id;
      this.logSync('CallLog', true, { noteId, callSid, patientId: contact.patientId });

      return { noteId };
    } catch (error) {
      const errorMsg = this.formatError(error);
      this.logSync('CallLog', false, { error: errorMsg, callSid });
      throw new Error(`Healow call log sync failed: ${errorMsg}`);
    }
  }

  /**
   * Sync appointment to Healow
   * Creates appointment request in Healow system
   */
  async syncAppointment({ contact, appointmentData, callSid }) {
    try {
      // Parse appointment data
      const serviceType = appointmentData.serviceType || appointmentData.reasonForVisit || 'General Consultation';
      const requestedDate = appointmentData.preferredDate || this._getDefaultDate();
      const requestedTime = appointmentData.preferredTime || '09:00';

      // Healow uses separate date and time fields
      const appointmentRequest = {
        patientId: contact.patientId,
        appointmentType: serviceType,
        reasonForVisit: appointmentData.reasonForVisit || serviceType,
        requestedDate: requestedDate,
        requestedTime: requestedTime,
        status: 'requested', // Status: requested, confirmed, completed, cancelled
        notes: this._formatAppointmentNotes(appointmentData, callSid),
        priority: appointmentData.isEmergency ? 'urgent' : 'normal',
        provider: appointmentData.preferredProvider || null
      };

      // Healow API: Create appointment
      const response = await this.axios.post('/appointments', appointmentRequest);

      const appointmentId = response.data.id;
      this.logSync('Appointment', true, {
        appointmentId,
        serviceType,
        requestedDate,
        patientId: contact.patientId
      });

      return { appointmentId };
    } catch (error) {
      const errorMsg = this.formatError(error);
      this.logSync('Appointment', false, { error: errorMsg, callSid });
      throw new Error(`Healow appointment sync failed: ${errorMsg}`);
    }
  }

  /**
   * Format encounter note for Healow patient chart
   * @private
   */
  _formatEncounterNote({ callSid, duration, outcome, transcript, metadata }) {
    const lines = [
      '=== AI PHONE CALL LOG ===',
      '',
      `Date/Time: ${new Date().toLocaleString()}`,
      `Call ID: ${callSid}`,
      `Duration: ${Math.floor(duration / 60)}m ${duration % 60}s`,
      `Outcome: ${outcome}`,
      ''
    ];

    if (metadata.agentTemplate) {
      lines.push(`Agent Type: ${metadata.agentTemplate}`);
    }

    if (metadata.escalated) {
      lines.push(`Escalated to Human: Yes`);
    }

    lines.push('', '--- CALL TRANSCRIPT ---', '');

    // Add transcript
    const transcriptText = transcript || 'Transcript not available';
    lines.push(transcriptText);

    lines.push('', '--- END OF CALL LOG ---');

    return lines.join('\n');
  }

  /**
   * Format appointment notes for Healow
   * @private
   */
  _formatAppointmentNotes(appointmentData, callSid) {
    const notes = [];

    notes.push('Appointment booked via AI Phone Agent');
    notes.push(`Call SID: ${callSid}`);
    notes.push('');

    if (appointmentData.patientName) {
      notes.push(`Patient Name: ${appointmentData.patientName}`);
    }

    if (appointmentData.patientPhone) {
      notes.push(`Contact Phone: ${appointmentData.patientPhone}`);
    }

    if (appointmentData.symptoms) {
      notes.push(`Symptoms: ${appointmentData.symptoms}`);
    }

    if (appointmentData.isNewPatient) {
      notes.push('⚠️ New Patient - First Visit');
    }

    if (appointmentData.isEmergency) {
      notes.push('🚨 EMERGENCY APPOINTMENT - Requires immediate attention');
    }

    if (appointmentData.insurance) {
      notes.push(`Insurance: ${appointmentData.insurance}`);
    }

    return notes.join('\n');
  }

  /**
   * Get default date for appointment (tomorrow)
   * @private
   */
  _getDefaultDate() {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return tomorrow.toISOString().split('T')[0]; // YYYY-MM-DD format
  }
}

module.exports = HealowClient;
