// src/services/crm/gohighlevel-client.js
// GoHighLevel CRM integration

const BaseCRMClient = require('./base-client');
const axios = require('axios');

class GoHighLevelClient extends BaseCRMClient {
  constructor(config) {
    super(config);
    // Use v2 API for modern GHL integrations
    this.baseURL = config.endpoint || 'https://services.leadconnectorhq.com';
    this.axios = axios.create({
      baseURL: this.baseURL,
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
        'Version': '2021-07-28' // GHL API version header
      },
      timeout: 10000 // 10 second timeout
    });
  }

  /**
   * Sync contact to GoHighLevel
   * Creates or updates contact in location
   */
  async syncContact({ firstName, lastName, name, phone, email, metadata, customFields }) {
    try {
      // Parse name if not split
      const fullName = name || `${firstName || ''} ${lastName || ''}`.trim() || 'Unknown Caller';
      const nameParts = fullName.split(' ');
      const fName = firstName || nameParts[0] || 'Unknown';
      const lName = lastName || nameParts.slice(1).join(' ') || 'Caller';

      // GoHighLevel API v2: Create or update contact
      const contactData = {
        firstName: fName,
        lastName: lName,
        locationId: this.locationId,
        phone: phone,
        source: metadata?.source || 'ai_phone_agent',
        tags: ['ai_phone_call']
      };

      // Add email if provided
      if (email) {
        contactData.email = email;
      }

      // Add custom fields if provided (for intake questions)
      // GHL custom fields format: { customFields: [{ id: 'field_id', value: 'value' }] }
      // OR for custom field keys: { customFields: [{ key: 'field_key', field_value: 'value' }] }
      if (customFields && Object.keys(customFields).length > 0) {
        contactData.customFields = Object.entries(customFields).map(([key, value]) => ({
          key: key,
          field_value: String(value)
        }));
        console.log(`[GHL] Adding custom fields to contact:`, JSON.stringify(customFields));
      }

      const response = await this.axios.post('/contacts/', contactData);

      const contactId = response.data.contact?.id || response.data.id;
      this.logSync('Contact', true, { contactId, name: fullName, phone });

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
   * Check calendar availability for appointments
   * @param {string} startDate - Start date (ISO 8601)
   * @param {string} endDate - End date (ISO 8601)
   * @param {number} durationMinutes - Appointment duration (default 15)
   * @param {string} calendarId - Optional calendar ID (uses location default if not provided)
   * @returns {Promise<Array>} - Array of available time slots
   */
  async checkAvailability(startDate, endDate, durationMinutes = 15, calendarId = null) {
    try {
      console.log(`[GHL] Checking availability from ${startDate} to ${endDate} (${durationMinutes} min slots)`);

      if (!calendarId) {
        console.warn('[GHL] Calendar ID not provided - cannot check availability');
        return [];
      }

      // Convert dates to Unix timestamps (milliseconds) - GHL API requirement
      const startTimestamp = new Date(startDate).getTime();
      const endTimestamp = new Date(endDate).getTime();

      console.log(`[GHL] Using timestamps: start=${startTimestamp}, end=${endTimestamp}`);

      // GoHighLevel API v2: Get available slots for calendar
      const params = {
        startDate: startTimestamp,
        endDate: endTimestamp
      };

      const response = await this.axios.get(`/calendars/${calendarId}/free-slots`, { params });

      console.log(`[GHL] Raw API response:`, JSON.stringify(response.data).substring(0, 500));

      // Helper: Add timezone to slot if missing
      const normalizeSlotWithTimezone = (slot) => {
        // If slot is already an object with startTime containing timezone, return as-is
        if (slot && typeof slot === 'object' && slot.startTime) {
          if (slot.startTime.match(/[+-]\d{2}:\d{2}$/)) {
            return slot; // Already has timezone
          }
          // startTime exists but no timezone - add it
          const date = new Date(slot.startTime);
          if (!isNaN(date.getTime())) {
            const month = date.getMonth();
            const isDST = month >= 2 && month <= 10;
            const tzOffset = isDST ? '-04:00' : '-05:00';
            return {
              ...slot,
              startTime: slot.startTime.replace(/Z$/, '') + tzOffset
            };
          }
        }
        // If slot is a string (time like "10:00" or datetime), can't normalize without date context
        return slot;
      };

      // Handle various response formats from GHL API
      let slots = [];
      if (Array.isArray(response.data)) {
        slots = response.data.map(normalizeSlotWithTimezone);
      } else if (response.data && Array.isArray(response.data.slots)) {
        slots = response.data.slots.map(normalizeSlotWithTimezone);
      } else if (response.data && Array.isArray(response.data.availableSlots)) {
        slots = response.data.availableSlots.map(normalizeSlotWithTimezone);
      } else if (response.data && Array.isArray(response.data.freeSlots)) {
        slots = response.data.freeSlots.map(normalizeSlotWithTimezone);
      } else if (response.data && typeof response.data === 'object') {
        // Handle nested date format: {"2026-02-05": {"slots": [...]}, "2026-02-10": {"slots": [...]}}
        const dateKeys = Object.keys(response.data).filter(key => /^\d{4}-\d{2}-\d{2}$/.test(key));
        if (dateKeys.length > 0) {
          console.log(`[GHL] Parsing nested date format with ${dateKeys.length} dates`);
          dateKeys.sort(); // Sort dates chronologically
          for (const dateKey of dateKeys) {
            const dayData = response.data[dateKey];
            if (dayData && Array.isArray(dayData.slots)) {
              // Convert slot strings to objects with date info
              // Build full ISO datetime for startTime (e.g., "2026-02-05T15:00:00")
              const daySlots = dayData.slots.map(slotTime => {
                // Clean up slot time - extract just HH:MM from any format
                // Handles: "15:00", "15:00:00", "15:00:00-05:00", "2026-02-10T15:00:00-05:00", etc.
                let cleanTime = null;
                let tzOffset = null;

                // Check if it's a full datetime string (contains 'T')
                if (slotTime.includes('T')) {
                  // Extract time after the T: "2026-02-10T15:00:00-05:00" -> "15:00"
                  const afterT = slotTime.split('T')[1];
                  if (afterT) {
                    const timeMatch = afterT.match(/^(\d{2}:\d{2})/);
                    cleanTime = timeMatch ? timeMatch[1] : null;
                    // IMPORTANT: Extract timezone from GHL response (e.g., "-05:00")
                    // This is more accurate than calculating DST ourselves
                    const tzMatch = slotTime.match(/([+-]\d{2}:\d{2})$/);
                    tzOffset = tzMatch ? tzMatch[1] : null;
                  }
                }

                // If not a datetime, try to match time at start
                if (!cleanTime) {
                  const timeMatch = slotTime.match(/^(\d{2}:\d{2})/);
                  cleanTime = timeMatch ? timeMatch[1] : null;
                  // Also check for timezone at end of time string (e.g., "15:00:00-05:00")
                  const tzMatch = slotTime.match(/([+-]\d{2}:\d{2})$/);
                  tzOffset = tzMatch ? tzMatch[1] : null;
                }

                // Skip invalid slots
                if (!cleanTime) {
                  console.warn(`[GHL] Skipping invalid slot time: ${slotTime}`);
                  return null;
                }

                // If no timezone found in response, fall back to calculation
                // (But GHL always provides timezone, so this is just a safety net)
                if (!tzOffset) {
                  const slotDate = new Date(`${dateKey}T12:00:00`);
                  // Use actual DST check - DST starts 2nd Sunday of March, ends 1st Sunday of November
                  // For simplicity, default to EST (-05:00) which is safer (matches GHL in winter)
                  tzOffset = '-05:00';
                  console.log(`[GHL] No timezone in slot "${slotTime}", defaulting to ${tzOffset}`);
                }

                return {
                  date: dateKey,
                  time: cleanTime,  // Store clean HH:MM format
                  startTime: `${dateKey}T${cleanTime}:00${tzOffset}`  // Full ISO datetime WITH timezone from GHL
                };
              }).filter(slot => slot !== null);  // Remove invalid slots
              slots.push(...daySlots);
            }
          }
          console.log(`[GHL] Extracted ${slots.length} total slots from nested format`);
        } else {
          console.warn('[GHL] Object response but no date keys found');
          slots = [];
        }
      } else {
        console.warn('[GHL] Unexpected response format:', typeof response.data);
        slots = [];
      }

      if (durationMinutes && slots.length > 0) {
        slots = slots.filter(slot => {
          // If slot has duration field, check it
          if (slot.slotDuration !== undefined) {
            return slot.slotDuration === durationMinutes;
          }
          // Otherwise assume all slots are valid
          return true;
        });
      }

      console.log(`[GHL] Found ${slots.length} available slots`);

      return slots;

    } catch (error) {
      const errorMsg = this.formatError(error);
      console.error(`[GHL] Availability check failed:`, errorMsg);

      // Don't throw error - return empty array instead
      // This allows the conversation to continue even if calendar check fails
      return [];
    }
  }

  /**
   * Sync appointment to GoHighLevel
   * Creates calendar appointment for contact
   */
  async syncAppointment({ contact, appointmentData, callSid, transcript }) {
    try {
      // Validate calendarId first - required for GHL API
      const calendarId = appointmentData.calendarId || this.calendarId;
      if (!calendarId) {
        console.error('[GHL] Cannot book appointment - no calendarId configured');
        throw new Error('Calendar ID not configured');
      }

      // Parse appointment data
      const serviceType = appointmentData.serviceType || appointmentData.reasonForVisit || 'Consultation';
      const preferredDate = appointmentData.preferredDate;
      let preferredTime = appointmentData.preferredTime;

      console.log(`[GHL] Input values - preferredDate: "${preferredDate}", preferredTime: "${preferredTime}"`);

      // Clean up preferredTime if it's malformed (e.g., has duplicate date parts)
      if (preferredTime && typeof preferredTime === 'string') {
        // Check for malformed datetime like "2026-02-12T2026-02-12T11:00:00"
        const duplicateDateMatch = preferredTime.match(/(\d{4}-\d{2}-\d{2})T\d{4}-\d{2}-\d{2}T/);
        if (duplicateDateMatch) {
          // Extract just the time part after the second T
          const timeMatch = preferredTime.match(/T\d{4}-\d{2}-\d{2}T(\d{2}:\d{2})/);
          if (timeMatch) {
            preferredTime = `${duplicateDateMatch[1]}T${timeMatch[1]}:00`;
            console.log(`[GHL] Fixed malformed datetime: ${appointmentData.preferredTime} -> ${preferredTime}`);
          }
        }
      }

      // Helper: Format datetime with Eastern timezone offset
      // GHL calendar slots are in Eastern timezone
      const formatWithEasternOffset = (dateTimeStr) => {
        if (!dateTimeStr) return null;

        // If already has timezone offset, return as-is
        if (dateTimeStr.match(/[+-]\d{2}:\d{2}$/)) {
          return dateTimeStr;
        }

        // Parse the datetime (e.g., "2026-02-10T15:00:00")
        const date = new Date(dateTimeStr);

        // Check if date is valid
        if (isNaN(date.getTime())) {
          console.error(`[GHL] Invalid datetime string: ${dateTimeStr}`);
          return null;
        }

        const month = date.getMonth(); // 0-indexed
        // DST in US: March to November (roughly)
        const isDST = month >= 2 && month <= 10;
        const offset = isDST ? '-04:00' : '-05:00';

        // Format as ISO with explicit Eastern offset
        // Extract date and time parts from the input string
        const dateMatch = dateTimeStr.match(/(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
        if (dateMatch) {
          return `${dateMatch[1]}T${dateMatch[2]}:00${offset}`;
        }
        // Fallback: just append offset to input
        return `${dateTimeStr}${offset}`;
      };

      // Determine startTime - try multiple formats
      let startTime = null;

      // Option 1: preferredDateTime is already set
      if (appointmentData.preferredDateTime) {
        startTime = formatWithEasternOffset(appointmentData.preferredDateTime);
      }
      // Option 2: preferredTime is already a full ISO datetime (contains 'T')
      if (!startTime && preferredTime && preferredTime.includes('T')) {
        startTime = formatWithEasternOffset(preferredTime);
      }
      // Option 3: Combine date and time (e.g., "2026-02-05" + "15:00")
      if (!startTime && preferredDate && preferredTime) {
        // Clean the time - extract just HH:MM
        const timeMatch = preferredTime.match(/^(\d{2}:\d{2})/);
        const cleanTime = timeMatch ? timeMatch[1] : preferredTime.substring(0, 5);
        const combined = `${preferredDate}T${cleanTime}:00`;
        startTime = formatWithEasternOffset(combined);
      }

      // Fallback: tomorrow at 9 AM Eastern
      if (!startTime) {
        console.log('[GHL] No valid time provided, defaulting to tomorrow 9 AM Eastern');
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        const year = tomorrow.getFullYear();
        const month = String(tomorrow.getMonth() + 1).padStart(2, '0');
        const day = String(tomorrow.getDate()).padStart(2, '0');
        startTime = `${year}-${month}-${day}T09:00:00-05:00`; // 9 AM Eastern
      }

      console.log(`[GHL] Booking appointment at: ${startTime} (Eastern timezone)`);
      console.log(`[GHL] This time will appear in GHL calendar as the start time`);

      // Calculate endTime: 15 minutes after start (matching calendar slot duration)
      // Extract the offset from startTime
      const offsetMatch = startTime.match(/([+-]\d{2}:\d{2})$/);
      const offset = offsetMatch ? offsetMatch[1] : '-05:00';

      // Parse startTime to add 15 minutes correctly (without UTC conversion issues)
      // startTime format: "2026-02-15T10:00:00-05:00"
      const startTimeMatch = startTime.match(/(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2}):(\d{2})/);
      if (!startTimeMatch) {
        console.error(`[GHL] Invalid startTime format: ${startTime}`);
        throw new Error('Invalid appointment time format');
      }

      const [, datePart, hourStr, minuteStr] = startTimeMatch;
      let hour = parseInt(hourStr, 10);
      let minute = parseInt(minuteStr, 10);

      // Add 15 minutes
      minute += 15;
      if (minute >= 60) {
        minute -= 60;
        hour += 1;
      }
      if (hour >= 24) {
        hour -= 24;
        // Note: for simplicity, we don't handle day rollover (appointments ending past midnight are rare)
      }

      // Format endTime with same structure as startTime
      const endTimeStr = `${datePart}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00${offset}`;
      console.log(`[GHL] Appointment: ${startTime} to ${endTimeStr} (15 min duration)`);

      // Build appointment notes with intake answers and transcript
      let notesContent = '📞 AI Phone Booking\n\n';
      notesContent += `Service: ${serviceType}\n`;
      notesContent += `Phone: ${contact.phone || 'N/A'}\n`;
      notesContent += `Call SID: ${callSid}\n`;

      // Add intake answers to notes (these appear in appointment details in GHL)
      const intakeAnswers = appointmentData.intakeAnswers || {};
      if (Object.keys(intakeAnswers).length > 0) {
        notesContent += '\n─── Intake Questions ───\n\n';
        if (intakeAnswers.is_new_client) {
          notesContent += `New Client: ${intakeAnswers.is_new_client}\n`;
        }
        if (intakeAnswers.tax_type) {
          notesContent += `Tax Type: ${intakeAnswers.tax_type}\n`;
        }
        if (intakeAnswers.referral_source) {
          notesContent += `How They Heard About Us: ${intakeAnswers.referral_source}\n`;
        }
        console.log(`[GHL] Added intake answers to notes:`, JSON.stringify(intakeAnswers));
      }

      // Debug: Log transcript info with details
      console.log(`[GHL] Transcript received: ${transcript ? transcript.length : 0} messages`);
      if (transcript && transcript.length > 0) {
        // Log first 3 messages for debugging
        transcript.slice(0, 3).forEach((msg, i) => {
          const contentPreview = msg.content ? msg.content.substring(0, 80) : '(no content)';
          console.log(`[GHL] Message ${i}: role=${msg.role}, content="${contentPreview}..."`);
        });
      }

      // Add transcript if available
      if (transcript && transcript.length > 0) {
        notesContent += '\n─── Call Transcript ───\n\n';

        // Debug: Log raw message structure for first message
        const firstMsg = transcript[0];
        console.log(`[GHL] First message raw structure:`, JSON.stringify({
          hasRole: !!firstMsg?.role,
          role: firstMsg?.role,
          hasContent: !!firstMsg?.content,
          contentType: typeof firstMsg?.content,
          contentLength: firstMsg?.content?.length,
          contentFirst100: firstMsg?.content?.substring?.(0, 100)
        }));

        // Format transcript - each message on its own line
        // Filter out messages with no content and sanitize for GHL
        const formattedTranscript = transcript
          .filter(msg => msg && msg.content && typeof msg.content === 'string' && msg.content.trim().length > 0)
          .map((msg, idx) => {
            const role = msg.role === 'assistant' ? 'AI' : 'Caller';
            // Sanitize content: remove control characters and normalize whitespace
            const cleanContent = msg.content
              .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '') // Remove control chars
              .replace(/\r\n/g, '\n')  // Normalize line endings
              .replace(/\r/g, '\n')
              .trim();

            // Debug: Log if cleaning changed the content significantly
            if (cleanContent.length !== msg.content.trim().length) {
              console.log(`[GHL] Message ${idx} content changed: ${msg.content.length} -> ${cleanContent.length} chars`);
            }

            return `${role}: ${cleanContent}`;
          })
          .join('\n\n');

        console.log(`[GHL] Formatted transcript: ${transcript.length} raw messages -> ${formattedTranscript.split('\n\n').length} formatted`);
        console.log(`[GHL] Formatted transcript length: ${formattedTranscript.length} chars`);
        // Log first 200 chars of formatted transcript for debugging
        console.log(`[GHL] Formatted transcript start: "${formattedTranscript.substring(0, 200)}"`);

        // GHL notes have a character limit, truncate if needed (keep under 4000 chars)
        const maxLength = 3500;
        if (formattedTranscript.length > maxLength) {
          notesContent += formattedTranscript.substring(0, maxLength) + '\n\n[...transcript truncated...]';
        } else {
          notesContent += formattedTranscript;
        }
      } else {
        console.log(`[GHL] No transcript available for appointment notes`);
      }

      console.log(`[GHL] Total notes length: ${notesContent.length} chars`);
      console.log(`[GHL] Notes preview (first 500 chars):\n${notesContent.substring(0, 500)}`);

      // GoHighLevel API v2: Create appointment
      // Note: GHL may use 'notes' or 'description' for appointment details
      // We include both to maximize compatibility
      const appointmentPayload = {
        calendarId: calendarId,  // Use validated calendarId from top of function
        locationId: this.locationId,
        contactId: contact.contactId || contact.id,
        startTime: startTime,
        endTime: endTimeStr,
        title: `${contact.firstName || ''} ${contact.lastName || ''}`.trim() + ' - AI Call',
        appointmentStatus: 'confirmed',
        address: '', // Optional
        notes: notesContent,
        description: notesContent // Some GHL versions use 'description' instead
      };

      console.log(`[GHL] Appointment payload:`, JSON.stringify({ startTime, endTime: endTimeStr, calendarId }));

      const response = await this.axios.post('/calendars/events/appointments', appointmentPayload);

      // Log full response for debugging
      console.log(`[GHL] Appointment API response status: ${response.status}`);
      console.log(`[GHL] Appointment API response data:`, JSON.stringify(response.data));

      const appointmentId = response.data?.id;

      // Validate that appointment was actually created
      if (!appointmentId) {
        console.error('[GHL] Appointment API returned success but no appointment ID');
        console.error('[GHL] Response data:', JSON.stringify(response.data));
        throw new Error('GHL did not return appointment ID - appointment may not have been created');
      }

      this.logSync('Appointment', true, { appointmentId, serviceType, startTime });

      // IMPORTANT: GHL appointment creation doesn't reliably save notes field
      // Add notes as a contact note instead (this API is known to work)
      // Note: contact may have 'contactId' or 'id' depending on how it was passed
      const contactIdForNotes = contact.contactId || contact.id;
      if (notesContent && contactIdForNotes) {
        try {
          console.log(`[GHL] Adding appointment details as contact note (notes field unreliable in appointments)`);
          console.log(`[GHL] Contact ID for notes: ${contactIdForNotes}`);

          // Prepend appointment reference to notes
          const contactNoteContent = `📅 Appointment Booked: ${serviceType}\n` +
            `📆 Time: ${startTime}\n` +
            `🆔 Appointment ID: ${appointmentId}\n\n` +
            notesContent;

          await this.axios.post(`/contacts/${contactIdForNotes}/notes`, {
            body: contactNoteContent,
            userId: this.locationId
          });

          console.log(`[GHL] Successfully added appointment notes to contact`);
        } catch (noteError) {
          // Don't fail the whole operation if note creation fails
          console.error(`[GHL] Failed to add contact note (non-critical):`, this.formatError(noteError));
        }
      }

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
