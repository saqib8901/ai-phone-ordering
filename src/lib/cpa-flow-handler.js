/**
 * CPA Flow Handler
 *
 * Handles conversation flows for CPA agent:
 * - Appointment booking with GoHighLevel calendar integration
 * - Message taking
 * - Inquiry handling
 * - Intent classification
 */

const { sayWithElevenLabs } = require('./twilio');
const { parseDateTime, formatDateTime, addDays } = require('./datetime-parser');
const { isWithinBusinessHours, getBusinessHoursSummary } = require('./business-hours');
const { checkGuardrails } = require('./security');
const { isReturningClient } = require('./customers');
const webhookSender = require('../services/webhook-sender');
const dbMulti = require('./database-multitenant');

/**
 * Classify user intent from their message
 * @param {string} userInput - User's message
 * @param {object} conversationHistory - Conversation history
 * @returns {string} - Intent: 'appointment', 'inquiry', 'message', 'escalation', 'unknown'
 */
function classifyIntent(userInput, conversationHistory = []) {
  if (!userInput) return 'unknown';

  const lowerInput = userInput.toLowerCase();

  // Appointment keywords
  const appointmentKeywords = ['schedule', 'book', 'appointment', 'consultation', 'meet', 'see you', 'come in', 'visit'];
  if (appointmentKeywords.some(kw => lowerInput.includes(kw))) {
    return 'appointment';
  }

  // Escalation/speak to someone keywords
  const escalationKeywords = ['speak to', 'talk to', 'give me', 'looking for', 'person', 'human', 'real person', 'someone'];
  if (escalationKeywords.some(kw => lowerInput.includes(kw))) {
    return 'escalation';
  }

  // Message keywords
  const messageKeywords = ['leave a message', 'take a message', 'call me back', 'callback', 'message'];
  if (messageKeywords.some(kw => lowerInput.includes(kw))) {
    return 'message';
  }

  // Inquiry keywords
  const inquiryKeywords = ['question', 'information', 'tell me', 'inquiry', 'ask about', 'services', 'hours', 'price', 'cost'];
  if (inquiryKeywords.some(kw => lowerInput.includes(kw))) {
    return 'inquiry';
  }

  // Check conversation context - if we're already in a flow
  if (conversationHistory.length > 2) {
    const recentAssistantMessages = conversationHistory
      .filter(msg => msg.role === 'assistant')
      .slice(-2)
      .map(msg => msg.content.toLowerCase());

    if (recentAssistantMessages.some(msg => msg.includes('appointment') || msg.includes('consultation'))) {
      return 'appointment';
    }

    if (recentAssistantMessages.some(msg => msg.includes('message') || msg.includes('call you back'))) {
      return 'message';
    }
  }

  return 'unknown';
}

/**
 * Check guardrails and handle violations
 * @param {string} userInput - User's message
 * @param {object} twiml - Twilio response object
 * @param {object} session - Call session
 * @param {string} callSid - Call SID
 * @returns {boolean} - True if violated (call should end)
 */
async function handleGuardrails(userInput, twiml, session, callSid) {
  const guardrailCheck = checkGuardrails(userInput);

  if (guardrailCheck.violated) {
    console.log(`[CPA Flow] Guardrail violated for call ${callSid}:`, guardrailCheck.reason);

    const response = "I can only assist with booking appointments and answering questions about our CPA services. Goodbye.";
    await sayWithElevenLabs(twiml, response, { session, callSid });

    twiml.hangup();

    // Log security event
    const security = require('./security');
    security.logSecurityEvent('guardrail_violation', callSid, session.tenantId, guardrailCheck);

    return true; // Violated
  }

  return false; // No violation
}

/**
 * Handle appointment booking flow
 * @param {object} twiml - Twilio response object
 * @param {object} session - Call session
 * @param {string} callSid - Call SID
 * @param {object} aiResponse - Parsed AI response
 * @returns {Promise<boolean>} - True if flow is complete
 */
async function handleAppointmentFlow(twiml, session, callSid, aiResponse) {
  if (!session.cpaAppointmentFlow) {
    session.cpaAppointmentFlow = {
      step: 'check_availability',
      attemptCount: 0,
      maxAttempts: 4,
      collectedData: {}
    };
  }

  const flow = session.cpaAppointmentFlow;
  const collectedData = aiResponse.collected_data || {};

  // Merge collected data
  Object.assign(flow.collectedData, collectedData);

  // Track conversation turns in this step
  flow.turnsInStep = (flow.turnsInStep || 0) + 1;

  console.log(`[CPA Flow] Appointment step: ${flow.step}, attempt: ${flow.attemptCount}, turn: ${flow.turnsInStep}`);
  console.log(`[CPA Flow] Collected data so far:`, JSON.stringify(flow.collectedData));

  // Step 1: Check availability
  if (flow.step === 'check_availability') {
    // Check GoHighLevel calendar for available slots (if configured)
    if (!flow.availabilityChecked) {
      try {
        const crmService = require('../services/crm');
        const ghlClient = crmService.getClient(session.tenantId);

        if (ghlClient && session.tenantSettings?.crm_sync_enabled) {
          console.log('[CPA Flow] Checking GoHighLevel calendar availability...');

          const today = new Date();
          const endDate = new Date(today);
          endDate.setDate(endDate.getDate() + 21); // Check 3 weeks ahead

          // Get calendar ID from settings if available
          let calendarId = null;
          if (session.tenantSettings?.settings_json) {
            try {
              const settingsJson = JSON.parse(session.tenantSettings.settings_json);
              calendarId = settingsJson.ghl_calendar_id || null;
            } catch (e) {
              console.log('[CPA Flow] Could not parse settings_json for calendar ID');
            }
          }

          const slots = await ghlClient.checkAvailability(
            today.toISOString(),
            endDate.toISOString(),
            15, // 15-minute consultations for CPA
            calendarId
          );

          flow.availableSlots = slots;
          flow.availabilityChecked = true;

          console.log(`[CPA Flow] Found ${slots.length} available slots in GoHighLevel`);

          // Store earliest slot for AI to offer
          if (slots.length > 0) {
            flow.earliestSlot = slots[0];
            console.log('[CPA Flow] Earliest available slot:', flow.earliestSlot);
          } else {
            console.log('[CPA Flow] No available slots found - continuing without calendar validation');
          }
        } else {
          console.log('[CPA Flow] GHL calendar check skipped (not configured or disabled)');
          flow.availableSlots = [];
          flow.availabilityChecked = true;
        }
      } catch (err) {
        console.error('[CPA Flow] Calendar availability check failed:', err.message);
        // Don't block the flow - continue without calendar data
        flow.availableSlots = [];
        flow.availabilityChecked = true;
        flow.calendarCheckFailed = true;
      }
    }

    // Move to collect_info if:
    // 1. User provided date/time preference, OR
    // 2. User provided REAL info (non-null, non-empty values), OR
    // 3. We've been in this step for 2+ turns (user has had a chance to respond)

    // Only count non-empty, non-null values as real data
    const realDataKeys = Object.keys(flow.collectedData).filter(k => {
      const val = flow.collectedData[k];
      return val !== null && val !== '' && val !== undefined;
    });
    const hasRealCollectedData = realDataKeys.length > 0;

    const hasDateTimePreference = collectedData.preferred_date || collectedData.preferred_time;
    const stuckTooLong = flow.turnsInStep >= 2 && flow.availabilityChecked;

    console.log(`[CPA Flow] Check: hasDateTime=${hasDateTimePreference}, hasRealData=${hasRealCollectedData} (${realDataKeys.join(',')}), stuckTooLong=${stuckTooLong}`);

    if (hasDateTimePreference || hasRealCollectedData || stuckTooLong) {
      console.log(`[CPA Flow] Moving to collect_info`);
      flow.step = 'collect_info';
      flow.turnsInStep = 0; // Reset turn counter for new step
    }
  }

  // Step 2: Collect information
  if (flow.step === 'collect_info') {
    // Core required fields - always needed
    const coreRequired = ['first_name', 'last_name', 'phone'];

    // Optional/conditional fields
    // - email: nice to have but not blocking
    // - referral_source: skip for returning clients
    // - call_reason: can default to "Tax Consultation"

    const coreMissing = coreRequired.filter(field => !flow.collectedData[field]);

    // Check if we have minimum required data
    const hasMinimumData = coreMissing.length === 0;

    // After many turns, try to book with what we have
    const tooManyTurns = flow.turnsInStep >= 8;

    if (hasMinimumData || tooManyTurns) {
      // Set defaults for missing optional fields
      if (!flow.collectedData.email) {
        flow.collectedData.email = 'not_provided@placeholder.com';
      }
      if (!flow.collectedData.referral_source) {
        flow.collectedData.referral_source = flow.collectedData.is_returning_client ? 'Returning Client' : 'Not provided';
      }
      if (!flow.collectedData.call_reason) {
        flow.collectedData.call_reason = 'Tax Consultation';
      }

      console.log(`[CPA Flow] Minimum data collected (hasMin: ${hasMinimumData}, tooManyTurns: ${tooManyTurns}), moving to book`);
      flow.step = 'book_appointment';
    }
  }

  // Step 3: Book appointment
  if (flow.step === 'book_appointment') {
    return await bookAppointment(twiml, session, callSid);
  }

  return false; // Not complete yet
}

/**
 * Book appointment and send notifications
 * @param {object} twiml - Twilio response object
 * @param {object} session - Call session
 * @param {string} callSid - Call SID
 * @returns {Promise<boolean>} - True if successful
 */
async function bookAppointment(twiml, session, callSid) {
  const flow = session.cpaAppointmentFlow;
  const data = flow.collectedData;

  try {
    console.log(`[CPA Flow] Booking appointment for ${data.first_name} ${data.last_name}`);

    // Create appointment request in database
    const appointmentId = dbMulti.createAppointmentRequest({
      tenantId: session.tenantId,
      callSid,
      patientName: `${data.first_name} ${data.last_name}`,
      patientPhone: data.phone,
      serviceType: data.call_reason || 'Tax Consultation',
      preferredDate: data.preferred_date,
      preferredTime: data.preferred_time,
      isEmergency: false,
      isNewPatient: !data.is_returning_client,
      additionalNotes: `Referral source: ${data.referral_source || 'Unknown'}. Email: ${data.email}`
    });

    console.log(`[CPA Flow] Created appointment request ${appointmentId}`);

    // Send N8N webhook
    await webhookSender.sendAppointmentBooked(
      session.tenantId,
      {
        first_name: data.first_name,
        last_name: data.last_name,
        phone: data.phone,
        email: data.email,
        service_type: data.call_reason || 'Tax Consultation',
        appointment_date: data.preferred_date,
        appointment_time: data.preferred_time,
        is_returning_client: data.is_returning_client || false,
        referral_source: data.referral_source || 'Unknown',
        call_reason: data.call_reason
      },
      callSid,
      `Appointment booked for ${data.first_name} ${data.last_name}`
    );

    // Send email notification (if configured)
    const emailService = require('../services/email');
    const notificationEmail = session.tenantSettings?.settings_json
      ? JSON.parse(session.tenantSettings.settings_json).notificationEmail
      : session.tenantSettings?.email;

    if (notificationEmail) {
      await emailService.sendAppointmentNotification({
        to: notificationEmail,
        patientName: `${data.first_name} ${data.last_name}`,
        patientPhone: data.phone,
        serviceType: data.call_reason || 'Tax Consultation',
        preferredDate: data.preferred_date,
        preferredTime: data.preferred_time,
        isEmergency: false,
        additionalNotes: `Email: ${data.email}, Referral: ${data.referral_source}`
      });

      dbMulti.updateAppointmentEmailSent(appointmentId);
    }

    // Sync appointment to GoHighLevel if configured
    if (session.tenantSettings?.crm_sync_enabled && session.tenantSettings?.crm_provider === 'gohighlevel') {
      try {
        const crmService = require('../services/crm');
        const ghlClient = crmService.getClient(session.tenantId);

        if (ghlClient) {
          console.log('[CPA Flow] Syncing appointment to GoHighLevel...');

          // Get or create contact first
          const contactResult = await ghlClient.syncContact({
            firstName: data.first_name,
            lastName: data.last_name,
            phone: data.phone,
            email: data.email,
            metadata: {
              source: 'phone_call',
              agentTemplate: 'cpa',
              callSid: callSid,
              referralSource: data.referral_source || 'Unknown',
              isReturningClient: data.is_returning_client || false
            }
          });

          console.log(`[CPA Flow] GHL contact synced: ${contactResult.contactId}`);

          // Now book the appointment
          await ghlClient.syncAppointment({
            contact: {
              id: contactResult.contactId,
              firstName: data.first_name,
              lastName: data.last_name,
              phone: data.phone,
              email: data.email
            },
            appointmentData: {
              serviceType: data.call_reason || 'Tax Consultation',
              preferredDate: data.preferred_date,
              preferredTime: data.preferred_time,
              preferredDateTime: null, // Will use date/time separately
              isEmergency: false,
              isNewPatient: !data.is_returning_client,
              notes: `Phone consultation scheduled via AI. Referral source: ${data.referral_source || 'Unknown'}. Call SID: ${callSid}`
            },
            callSid
          });

          console.log('[CPA Flow] Appointment synced to GoHighLevel successfully');
        }
      } catch (ghlErr) {
        console.error('[CPA Flow] GHL appointment sync failed (non-blocking):', ghlErr.message);
        // Don't fail the flow - appointment is already saved in local database
        // User will still get email and N8N notification
      }
    }

    // Confirmation message handled by AI
    flow.booked = true;
    return true;

  } catch (err) {
    console.error('[CPA Flow] Appointment booking failed:', err.message);
    return false;
  }
}

/**
 * Handle message taking flow
 * @param {object} twiml - Twilio response object
 * @param {object} session - Call session
 * @param {string} callSid - Call SID
 * @param {object} aiResponse - Parsed AI response
 * @returns {Promise<boolean>} - True if flow is complete
 */
async function handleMessageFlow(twiml, session, callSid, aiResponse) {
  if (!session.cpaMessageFlow) {
    session.cpaMessageFlow = {
      step: 'collect_info',
      collectedData: {}
    };
  }

  const flow = session.cpaMessageFlow;
  const collectedData = aiResponse.collected_data || {};

  // Merge collected data
  Object.assign(flow.collectedData, collectedData);

  console.log(`[CPA Flow] Message step: ${flow.step}`);

  // Check if all required fields collected
  const required = ['first_name', 'last_name', 'phone', 'email', 'reason'];
  const missing = required.filter(field => !flow.collectedData[field]);

  if (missing.length === 0 && !flow.confirmed) {
    // All data collected, AI should confirm
    return false; // Wait for confirmation
  }

  if (flow.confirmed) {
    return await sendMessage(twiml, session, callSid);
  }

  return false; // Not complete yet
}

/**
 * Send message notification
 * @param {object} twiml - Twilio response object
 * @param {object} session - Call session
 * @param {string} callSid - Call SID
 * @returns {Promise<boolean>} - True if successful
 */
async function sendMessage(twiml, session, callSid) {
  const flow = session.cpaMessageFlow;
  const data = flow.collectedData;

  try {
    console.log(`[CPA Flow] Sending message from ${data.first_name} ${data.last_name}`);

    // Send N8N webhook
    await webhookSender.sendMessageLeft(
      session.tenantId,
      {
        first_name: data.first_name,
        last_name: data.last_name,
        phone: data.phone,
        email: data.email,
        reason: data.reason,
        is_returning_client: isReturningClient(data.phone, session.tenantId)
      },
      callSid,
      `Message from ${data.first_name} ${data.last_name}: ${data.reason}`
    );

    console.log(`[CPA Flow] Message sent successfully`);

    flow.sent = true;
    return true;

  } catch (err) {
    console.error('[CPA Flow] Message sending failed:', err.message);
    return false;
  }
}

/**
 * Handle inquiry/escalation flow
 * @param {object} twiml - Twilio response object
 * @param {object} session - Call session
 * @param {string} callSid - Call SID
 * @param {string} intent - 'inquiry' or 'escalation'
 * @returns {Promise<boolean>} - True if offering message
 */
async function handleInquiryFlow(twiml, session, callSid, intent) {
  if (!session.cpaInquiryOffered) {
    session.cpaInquiryOffered = true;
    // AI should offer message flow
    return false;
  }

  return false;
}

module.exports = {
  classifyIntent,
  handleGuardrails,
  handleAppointmentFlow,
  handleMessageFlow,
  handleInquiryFlow
};
