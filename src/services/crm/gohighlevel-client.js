// src/services/crm/gohighlevel-client.js
// GoHighLevel CRM integration

const BaseCRMClient = require('./base-client');
const axios = require('axios');

class GoHighLevelClient extends BaseCRMClient {
  constructor(config) {
    super(config);
    this.baseURL = config.endpoint || 'https://rest.gohighlevel.com/v1';
    this.axios = axios.create({
      baseURL: this.baseURL,
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json'
      },
      timeout: 10000 // 10 second timeout
    });
  }

  /**
   * Sync contact to GoHighLevel
   * Creates or updates contact in location
   */
  async syncContact({ name, phone, email, metadata }) {
    try {
      // GoHighLevel API: Create or update contact
      const response = await this.axios.post('/contacts/', {
        locationId: this.locationId,
        name: name || 'Unknown Caller',
        phone: phone,
        email: email || undefined,
        source: metadata.source || 'ai_phone_agent',
        customFields: {
          agent_type: metadata.agentTemplate,
          last_call_sid: metadata.callSid
        },
        tags: ['ai_phone_call']
      });

      const contactId = response.data.contact?.id || response.data.id;
      this.logSync('Contact', true, { contactId, name, phone });

      return {
        contactId,
        created: true
      };
    } catch (error) {
      const errorMsg = this.formatError(error);
      this.logSync('Contact', false, { error: errorMsg, phone });
      throw new Error(`GoHighLevel contact sync failed: ${errorMsg}`);
    }
  }

  /**
   * Sync call log to GoHighLevel
   * Adds note to contact with call transcript
   */
  async syncCallLog({ callSid, contact, transcript, duration, outcome, metadata }) {
    try {
      const noteBody = this._formatCallNote({
        callSid,
        duration,
        outcome,
        transcript,
        metadata
      });

      // GoHighLevel API: Add note to contact
      const response = await this.axios.post(`/contacts/${contact.contactId}/notes`, {
        body: noteBody,
        userId: this.locationId // Associate with location
      });

      const noteId = response.data.id;
      this.logSync('CallLog', true, { noteId, callSid });

      return { noteId };
    } catch (error) {
      const errorMsg = this.formatError(error);
      this.logSync('CallLog', false, { error: errorMsg, callSid });
      throw new Error(`GoHighLevel call log sync failed: ${errorMsg}`);
    }
  }

  /**
   * Sync appointment to GoHighLevel
   * Creates calendar appointment for contact
   */
  async syncAppointment({ contact, appointmentData, callSid }) {
    try {
      // Parse appointment data
      const serviceType = appointmentData.serviceType || appointmentData.reasonForVisit || 'Consultation';
      const preferredDate = appointmentData.preferredDate || appointmentData.preferredDateTime;
      const preferredTime = appointmentData.preferredTime || '09:00';

      // Combine date and time
      let startTime;
      if (appointmentData.preferredDateTime) {
        startTime = new Date(appointmentData.preferredDateTime).toISO String();
      } else if (preferredDate && preferredTime) {
        startTime = new Date(`${preferredDate}T${preferredTime}`).toISOString();
      } else {
        // Default to tomorrow at 9 AM
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        tomorrow.setHours(9, 0, 0, 0);
        startTime = tomorrow.toISOString();
      }

      // GoHighLevel API: Create appointment
      const response = await this.axios.post('/appointments/', {
        locationId: this.locationId,
        contactId: contact.contactId,
        title: serviceType,
        startTime: startTime,
        endTime: new Date(new Date(startTime).getTime() + 60 * 60 * 1000).toISOString(), // 1 hour duration
        status: 'confirmed',
        notes: `Booked via AI phone agent\n\nCall SID: ${callSid}\nPatient: ${appointmentData.patientName || 'Unknown'}\nPhone: ${appointmentData.patientPhone || 'N/A'}`
      });

      const appointmentId = response.data.id;
      this.logSync('Appointment', true, { appointmentId, serviceType, startTime });

      return { appointmentId };
    } catch (error) {
      const errorMsg = this.formatError(error);
      this.logSync('Appointment', false, { error: errorMsg, callSid });
      throw new Error(`GoHighLevel appointment sync failed: ${errorMsg}`);
    }
  }

  /**
   * Format call note for GoHighLevel
   * @private
   */
  _formatCallNote({ callSid, duration, outcome, transcript, metadata }) {
    const lines = [
      '📞 AI Phone Call Log',
      '═══════════════════════',
      '',
      `Call SID: ${callSid}`,
      `Duration: ${Math.floor(duration / 60)}m ${duration % 60}s`,
      `Outcome: ${outcome}`,
      ''
    ];

    if (metadata.agentTemplate) {
      lines.push(`Agent Type: ${metadata.agentTemplate}`);
    }

    if (metadata.confidenceScore) {
      lines.push(`Confidence: ${(metadata.confidenceScore * 100).toFixed(1)}%`);
    }

    if (metadata.escalated) {
      lines.push(`⚠️ Escalated: Yes`);
    }

    lines.push('', '─── Transcript ───', '');

    // Add transcript (limit to 2000 chars for note body)
    const transcriptText = transcript || 'No transcript available';
    if (transcriptText.length > 2000) {
      lines.push(transcriptText.substring(0, 2000) + '\n... (truncated)');
    } else {
      lines.push(transcriptText);
    }

    return lines.join('\n');
  }
}

module.exports = GoHighLevelClient;
