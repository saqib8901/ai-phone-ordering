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
const { isWithinBusinessHours, getBusinessHoursSummary } = require('./business-hours');
const { checkGuardrails } = require('./security');
const { isReturningClient } = require('./customers');
const webhookSender = require('../services/webhook-sender');
const dbMulti = require('./database-multitenant');

/**
 * Initialize CPA appointment flow if not already initialized
 * @param {object} session - Call session
 * @returns {object} - The appointment flow object
 */
function initializeAppointmentFlow(session) {
  if (!session.cpaAppointmentFlow) {
    session.cpaAppointmentFlow = {
      step: 'initial',  // initial → check_availability → collect_info → book
      collectedData: {},
      availabilityChecked: false,
      earliestSlot: null,
      availableSlots: []
    };
  }
  return session.cpaAppointmentFlow;
}

/**
 * Check calendar availability if not already done
 * @param {object} session - Call session
 */
async function checkCalendarAvailability(session) {
  const flow = initializeAppointmentFlow(session);

  if (flow.availabilityChecked) {
    return; // Already checked
  }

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

      console.log(`[CPA Flow] GHL returned ${slots.length} slots, filtering by business hours...`);

      // Filter slots to only include those within business hours
      const filteredSlots = slots.filter(slot => {
        const slotTime = new Date(slot.startTime || slot.time);
        const withinHours = isWithinBusinessHours(session.tenantId, slotTime);
        if (!withinHours) {
          console.log(`[CPA Flow] Filtering out slot at ${slotTime.toISOString()} - outside business hours`);
        }
        return withinHours;
      });

      flow.availableSlots = filteredSlots;
      flow.availabilityChecked = true;

      console.log(`[CPA Flow] After filtering: ${filteredSlots.length} slots within business hours`);

      // Store earliest slot for AI to offer
      if (filteredSlots.length > 0) {
        flow.earliestSlot = filteredSlots[0];
        console.log('[CPA Flow] Earliest slot within business hours:', flow.earliestSlot);
      } else {
        console.log('[CPA Flow] No slots available within business hours');
      }
    } else {
      console.log('[CPA Flow] GHL calendar check skipped (not configured)');
      flow.availabilityChecked = true;
    }
  } catch (err) {
    console.error('[CPA Flow] Calendar check failed:', err.message);
    flow.availabilityChecked = true;
  }
}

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
  const appointmentKeywords = ['schedule', 'book', 'appointment', 'consultation', 'meet', 'tax help', 'taxes', 'file'];
  if (appointmentKeywords.some(kw => lowerInput.includes(kw))) {
    return 'appointment';
  }

  // Escalation/speak to someone keywords
  const escalationKeywords = ['speak to', 'talk to', 'real person', 'human', 'accountant', 'cpa'];
  if (escalationKeywords.some(kw => lowerInput.includes(kw))) {
    return 'escalation';
  }

  // Message keywords
  const messageKeywords = ['leave a message', 'take a message', 'call me back', 'callback', 'message'];
  if (messageKeywords.some(kw => lowerInput.includes(kw))) {
    return 'message';
  }

  // Inquiry keywords
  const inquiryKeywords = ['question', 'information', 'tell me', 'services', 'hours', 'price', 'cost', 'located', 'address'];
  if (inquiryKeywords.some(kw => lowerInput.includes(kw))) {
    return 'inquiry';
  }

  // Check conversation context - if we're already in a flow, maintain it
  if (conversationHistory.length > 2) {
    const recentMessages = conversationHistory.slice(-4);
    const inAppointmentFlow = recentMessages.some(msg =>
      msg.role === 'assistant' && (
        msg.content.toLowerCase().includes('appointment') ||
        msg.content.toLowerCase().includes('consultation') ||
        msg.content.toLowerCase().includes('first name') ||
        msg.content.toLowerCase().includes('phone number')
      )
    );

    if (inAppointmentFlow) {
      return 'appointment';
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

    const security = require('./security');
    security.logSecurityEvent('guardrail_violation', callSid, session.tenantId, guardrailCheck);

    return true;
  }

  return false;
}

/**
 * Handle appointment booking flow
 * @param {object} twiml - Twilio response object
 * @param {object} session - Call session
 * @param {string} callSid - Call SID
 * @param {object} aiResponse - Parsed AI response
 * @returns {Promise<boolean>} - True if flow is complete (booked)
 */
async function handleAppointmentFlow(twiml, session, callSid, aiResponse) {
  const flow = initializeAppointmentFlow(session);
  const newData = aiResponse.collected_data || {};

  // Check calendar availability on first call
  if (!flow.availabilityChecked) {
    await checkCalendarAvailability(session);
  }

  // Handle correction - when user says no to confirmation, AI resets data
  // In this case, collected_data will have first_name: null, etc.
  const isCorrection = newData.first_name === null && flow.collectedData.first_name;
  if (isCorrection) {
    console.log('[CPA Flow] Correction detected - resetting collected data');
    flow.collectedData = {};
    flow.step = 'collect_info';
    return false;
  }

  // Merge new data - ONLY non-null, non-empty values
  Object.keys(newData).forEach(key => {
    const val = newData[key];
    if (val !== null && val !== '' && val !== undefined) {
      flow.collectedData[key] = val;
    }
  });

  const data = flow.collectedData;
  console.log(`[CPA Flow] Step: ${flow.step}, Data:`, JSON.stringify(data));

  // Determine step based on what we have
  const hasName = data.first_name && data.last_name;
  const hasPhone = data.phone;
  const hasEmail = data.email;
  const isConfirmed = data.confirmed === true;

  // Update step - need name, phone, AND email before booking
  if (isConfirmed && hasName && hasPhone && hasEmail) {
    flow.step = 'book';
  } else if (hasPhone || hasEmail || (data.first_name && !data.last_name)) {
    flow.step = 'collect_info';
  } else if (data.preferred_date || data.preferred_time || data.first_name) {
    flow.step = 'collect_info';
  } else if (flow.availabilityChecked) {
    flow.step = 'check_availability';
  }

  console.log(`[CPA Flow] Updated step: ${flow.step}`);

  // Book if confirmed
  if (flow.step === 'book' && !flow.booked) {
    const success = await bookAppointment(session, callSid);
    if (success) {
      flow.booked = true;
      return true;
    }
  }

  return false;
}

/**
 * Book appointment and send notifications
 * @param {object} session - Call session
 * @param {string} callSid - Call SID
 * @returns {Promise<boolean>} - True if successful
 */
async function bookAppointment(session, callSid) {
  const flow = session.cpaAppointmentFlow;
  const data = flow.collectedData;

  // Validate required fields
  if (!data.first_name || !data.phone) {
    console.error('[CPA Flow] Cannot book - missing required fields');
    return false;
  }

  try {
    const lastName = data.last_name || '';
    const fullName = `${data.first_name} ${lastName}`.trim();
    const email = data.email || 'not_provided@placeholder.com';
    const callReason = data.call_reason || 'Tax Consultation';
    const referralSource = data.referral_source || 'Phone Call';

    console.log(`[CPA Flow] Booking appointment for ${fullName}`);

    // Create appointment request in database
    const appointmentId = dbMulti.createAppointmentRequest({
      tenantId: session.tenantId,
      callSid,
      patientName: fullName,
      patientPhone: data.phone,
      serviceType: callReason,
      preferredDate: data.preferred_date || null,
      preferredTime: data.preferred_time || null,
      isEmergency: false,
      isNewPatient: !data.is_returning_client,
      additionalNotes: `Referral: ${referralSource}. Email: ${email}`
    });

    console.log(`[CPA Flow] Created appointment ${appointmentId}`);

    // Send webhook (non-blocking)
    try {
      await webhookSender.sendAppointmentBooked(
        session.tenantId,
        {
          first_name: data.first_name,
          last_name: lastName,
          phone: data.phone,
          email: email,
          service_type: callReason,
          appointment_date: data.preferred_date,
          appointment_time: data.preferred_time,
          is_returning_client: data.is_returning_client || false,
          referral_source: referralSource
        },
        callSid,
        `Appointment for ${fullName}`
      );
    } catch (e) {
      console.error('[CPA Flow] Webhook failed:', e.message);
    }

    // Send email (non-blocking)
    try {
      const emailService = require('../services/email');
      let notificationEmail = null;

      if (session.tenantSettings?.settings_json) {
        try {
          const settingsJson = JSON.parse(session.tenantSettings.settings_json);
          notificationEmail = settingsJson.notificationEmail;
        } catch (e) {}
      }
      if (!notificationEmail) {
        notificationEmail = session.tenantSettings?.email;
      }

      if (notificationEmail) {
        await emailService.sendAppointmentNotification({
          to: notificationEmail,
          patientName: fullName,
          patientPhone: data.phone,
          serviceType: callReason,
          preferredDate: data.preferred_date,
          preferredTime: data.preferred_time,
          isEmergency: false,
          additionalNotes: `Email: ${email}, Referral: ${referralSource}`
        });
        dbMulti.updateAppointmentEmailSent(appointmentId);
      }
    } catch (e) {
      console.error('[CPA Flow] Email failed:', e.message);
    }

    // Sync to GHL (non-blocking)
    if (session.tenantSettings?.crm_sync_enabled && session.tenantSettings?.crm_provider === 'gohighlevel') {
      try {
        const crmService = require('../services/crm');
        const ghlClient = crmService.getClient(session.tenantId);

        if (ghlClient) {
          console.log('[CPA Flow] Syncing to GHL...');

          // Get calendar ID from settings
          let calendarId = null;
          if (session.tenantSettings?.settings_json) {
            try {
              const settingsJson = JSON.parse(session.tenantSettings.settings_json);
              calendarId = settingsJson.ghl_calendar_id || null;
            } catch (e) {
              console.log('[CPA Flow] Could not parse settings_json for calendar ID');
            }
          }

          const contactResult = await ghlClient.syncContact({
            firstName: data.first_name,
            lastName: lastName,
            phone: data.phone,
            email: email,
            metadata: {
              source: 'phone_call',
              agentTemplate: 'cpa',
              callSid: callSid,
              referralSource: referralSource
            }
          });

          console.log(`[CPA Flow] GHL contact synced: ${contactResult.contactId}`);

          await ghlClient.syncAppointment({
            contact: {
              id: contactResult.contactId,
              firstName: data.first_name,
              lastName: lastName,
              phone: data.phone,
              email: email
            },
            appointmentData: {
              calendarId: calendarId,  // Pass the calendar ID
              serviceType: callReason,
              preferredDate: data.preferred_date,
              preferredTime: data.preferred_time,
              isEmergency: false,
              isNewPatient: !data.is_returning_client,
              notes: `AI phone booking. Call: ${callSid}`
            },
            callSid
          });

          console.log('[CPA Flow] GHL sync complete');
        }
      } catch (e) {
        console.error('[CPA Flow] GHL sync failed:', e.message);
      }
    }

    return true;

  } catch (err) {
    console.error('[CPA Flow] Booking failed:', err.message);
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
  const newData = aiResponse.collected_data || {};

  // Merge new data - ONLY non-null, non-empty values
  Object.keys(newData).forEach(key => {
    const val = newData[key];
    if (val !== null && val !== '' && val !== undefined) {
      flow.collectedData[key] = val;
    }
  });

  console.log(`[CPA Flow] Message data:`, JSON.stringify(flow.collectedData));

  const data = flow.collectedData;
  const hasName = data.first_name;
  const hasPhone = data.phone;
  const isConfirmed = data.confirmed === true;

  // Send if confirmed or we have minimum data
  if ((isConfirmed || (hasName && hasPhone)) && !flow.sent) {
    try {
      console.log(`[CPA Flow] Sending message from ${data.first_name}`);

      await webhookSender.sendMessageLeft(
        session.tenantId,
        {
          first_name: data.first_name,
          last_name: data.last_name || '',
          phone: data.phone,
          email: data.email || '',
          reason: data.reason || 'Callback requested',
          is_returning_client: isReturningClient(data.phone, session.tenantId)
        },
        callSid,
        `Message from ${data.first_name}: ${data.reason || 'Callback'}`
      );

      flow.sent = true;
      return true;

    } catch (err) {
      console.error('[CPA Flow] Message failed:', err.message);
      return false;
    }
  }

  return false;
}

/**
 * Handle inquiry/escalation flow
 * @param {object} twiml - Twilio response object
 * @param {object} session - Call session
 * @param {string} callSid - Call SID
 * @param {string} intent - 'inquiry' or 'escalation'
 * @returns {Promise<boolean>} - True if complete
 */
async function handleInquiryFlow(twiml, session, callSid, intent) {
  if (!session.cpaInquiryOffered) {
    session.cpaInquiryOffered = true;
  }
  return false;
}

module.exports = {
  initializeAppointmentFlow,
  checkCalendarAvailability,
  classifyIntent,
  handleGuardrails,
  handleAppointmentFlow,
  handleMessageFlow,
  handleInquiryFlow
};
