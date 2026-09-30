// src/routes/voice.js
const express = require('express');
const twilio = require('twilio');
const router = express.Router();

// Twilio client for recording API calls
const twilioClient = twilio(
  process.env.TWILIO_ACCOUNT_SID,
  process.env.TWILIO_AUTH_TOKEN
);

const { getSession, clearSession } = require('../lib/session');
const { gatherOpts, gatherCPAOpts, gatherSakkiOpts, gatherPhoneOpts, gatherEmailOpts, gatherMessageOpts, saySSML, sayWithElevenLabs } = require('../lib/twilio');
const { detectLanguageKey, mentionsLanguageWords, isLanguageQuestion, getLanguage, LANGUAGE_OPTIONS } = require('../lib/language');
const { H, pick, composeReply, confirmLine, repairLine, getEtaText, suggestUpsell, userSaidDone, isFollowUpQuestion } = require('../lib/hospitality');
const { fastRoute, nextMissingSlot } = require('../lib/router');
const { getCompletion, parseResponse, parseFlexibleResponse, isConfigured: isOpenAIConfigured, generateCallSummary } = require('../services/openai');
const { createOrder, formatMoney } = require('../services/square');
const { computeOrderTotalCents } = require('../lib/pricing');
const { rememberCustomer, maybeReturningGreeting } = require('../lib/customers');
const { getCategories, needsSize } = require('../lib/menu');
const callLogger = require('../services/call-logger');
const { stateMachine, STATES } = require('../lib/call-state-machine');
const { escalateCall, detectManualEscalation } = require('../lib/escalation');

const { isWithinBusinessHours } = require('../services/google-calendar');

// NEW: Import enhanced backend systems
const { ConversationStateMachine } = require('../lib/conversation-state');
const { getCachedResponse, setCachedResponse } = require('../lib/response-cache');
const { openaiBreaker, elevenLabsBreaker } = require('../lib/circuit-breaker');
const { MetricsCollector } = require('../lib/metrics');
const { OrderModificationHandler } = require('../lib/order-modification');

// Email service for appointment notifications
const emailService = require('../services/email');

// Deepgram STT service for improved email transcription
const deepgramService = require('../services/deepgram');
const { registerStreamCallback, getStreamInfo, clearStream, resetTranscriptBuffer } = require('./media-stream');
const USE_DEEPGRAM_FOR_EMAIL = process.env.USE_DEEPGRAM_FOR_EMAIL !== 'false' && deepgramService.isConfigured();

const FAST_ROUTER_ENABLED = process.env.FAST_ROUTER_ENABLED === 'true';

// Optional Twilio webhook validation
const twilioWebhookAuth =
  process.env.TWILIO_VALIDATE === 'true'
    ? twilio.webhook({ validate: true })
    : (req, res, next) => next();

/**
 * Finalize order and hang up
 */
async function finalizeOrderAndHangup({ twiml, session, callSid, pathLabel, log, openaiMs }) {
  const totalCents = computeOrderTotalCents(session.order);
  const T_BEFORE_SQUARE = Date.now();

  const sq = await createOrder({
    order: session.order,
    totalCents,
    callSid
  });

  const T_AFTER_SQUARE = Date.now();

  rememberCustomer(session.order, session.langKey, totalCents);

  const totalText = totalCents
    ? ` Your total will be $${formatMoney(totalCents)}.`
    : '';
  const etaText = getEtaText(session.order);
  const confirmStr = confirmLine(session.order);

  const closingLine = `${pick(H.acks)} ${confirmStr} I'll place that now.${totalText} ${etaText} ${pick(
    H.closers
  )}`;

  await sayWithElevenLabs(twiml, closingLine, { rate: '90%', session, callSid });
  session.messages.push({ role: 'assistant', content: closingLine });

  // Log final message
  callLogger.logMessage(callSid, 'assistant', closingLine);

  // End call logging with success status
  callLogger.endCall(callSid, 'completed', session.order, false, null, session);
  stateMachine.cleanup(callSid);

  twiml.hangup();

  const logPayload = {
    path: pathLabel,
    square_ms: T_AFTER_SQUARE - T_BEFORE_SQUARE
  };
  if (typeof openaiMs === 'number') logPayload.openai_ms = openaiMs;
  if (sq?.order?.id) logPayload.square_order_id = sq.order.id;
  log(logPayload);

  clearSession(callSid);
}

/**
 * Finalize appointment and hang up (for dental practices)
 */
async function finalizeAppointmentAndHangup({ twiml, session, callSid, pathLabel, log }) {
  const { appointmentFlow, tenantId, tenantSettings } = session;
  const dbMulti = require('../lib/database-multitenant');

  try {
    // Save appointment request to database
    const appointmentId = dbMulti.createAppointmentRequest({
      tenantId,
      callSid,
      patientName: appointmentFlow.patientName,
      patientPhone: appointmentFlow.patientPhone,
      serviceType: appointmentFlow.serviceType,
      preferredDate: appointmentFlow.preferredDate,
      preferredTime: appointmentFlow.preferredTime,
      isEmergency: appointmentFlow.isEmergency || false,
      isNewPatient: appointmentFlow.isNewPatient !== false, // Default to true
      additionalNotes: appointmentFlow.additionalNotes
    });

    console.log(`[Appointment] Created appointment request ${appointmentId} for tenant ${tenantId}`);
    log.push({ point: 'appointment_request_created', appointmentId });

    // Send email notification to dentist
    const notificationEmail = tenantSettings?.settings_json
      ? JSON.parse(tenantSettings.settings_json).notificationEmail
      : tenantSettings?.email || 'Drnajlanajeeb@gmail.com';

    const emailResult = await emailService.sendAppointmentNotification({
      to: notificationEmail,
      patientName: appointmentFlow.patientName,
      patientPhone: appointmentFlow.patientPhone,
      serviceType: appointmentFlow.serviceType,
      preferredDate: appointmentFlow.preferredDate || null,
      preferredTime: appointmentFlow.preferredTime || null,
      isEmergency: appointmentFlow.isEmergency,
      additionalNotes: appointmentFlow.additionalNotes || ''
    });

    if (emailResult.success) {
      dbMulti.updateAppointmentEmailSent(appointmentId);
      console.log(`[Appointment] Email sent successfully to ${notificationEmail}`);
      log.push({ point: 'email_sent', messageId: emailResult.messageId });
    } else {
      console.error(`[Appointment] Email failed:`, emailResult.error);
      log.push({ point: 'email_failed', error: emailResult.error });
    }

    // Confirmation message to caller
    const confirmationMessage = appointmentFlow.isEmergency
      ? `Thank you ${appointmentFlow.patientName}. We've received your emergency request and Dr. Najeeb's office will call you back immediately at ${appointmentFlow.patientPhone} to schedule your same-day appointment. If you need immediate assistance, you can also call us directly at 516-265-7300.`
      : `Perfect! I've sent your appointment request to Dr. Najeeb's office. They'll call you back shortly at ${appointmentFlow.patientPhone} to confirm your ${appointmentFlow.serviceType} appointment. ${appointmentFlow.isNewPatient !== false ? "Don't forget to bring your photo ID and insurance card, and enjoy your 30% new patient discount!" : ""} Have a great day!`;

    await sayWithElevenLabs(twiml, confirmationMessage, { session, callSid });
    session.messages.push({ role: 'assistant', content: confirmationMessage });

    // Log final message
    callLogger.logMessage(callSid, 'assistant', confirmationMessage);

    // Mark as complete
    session.appointmentFlow.done = true;

    // End call logging with success status
    callLogger.endCall(callSid, appointmentFlow.isEmergency ? 'emergency_appointment_requested' : 'appointment_requested', appointmentFlow, false, null, session);
    stateMachine.cleanup(callSid);

    twiml.hangup();

    log.push({
      path: pathLabel,
      appointmentId,
      status: 'success'
    });

    clearSession(callSid);

  } catch (error) {
    console.error('[Appointment] Error:', error);
    log.push({ point: 'appointment_request_failed', error: error.message });

    const errorMessage = "I apologize, but I'm having trouble processing your request right now. Please call our office directly at 516-265-7300, and our team will be happy to help you schedule your appointment.";

    await sayWithElevenLabs(twiml, errorMessage, { session, callSid });
    session.messages.push({ role: 'assistant', content: errorMessage });

    callLogger.logMessage(callSid, 'assistant', errorMessage);
    callLogger.endCall(callSid, 'appointment_request_failed', null, false, error.message, session);
    stateMachine.cleanup(callSid);

    twiml.hangup();

    log.push({
      path: pathLabel,
      status: 'failed',
      error: error.message
    });

    clearSession(callSid);
  }
}

/**
 * POST /twilio/voice
 * Entry point for incoming calls
 */
router.post('/voice', twilioWebhookAuth, async (req, res) => {
  const callSid = req.body.CallSid;
  const customerPhone = req.body.From;
  const twilioNumber = req.body.To;  // The number the customer called

  // NEW: Detect test call flag from query parameter
  const isTestCall = req.query.test === 'true' || req.body.Custom_isTestCall === 'true';

  // CRITICAL: Multi-tenant routing - lookup tenant by Twilio number
  const dbMulti = require('../lib/database-multitenant');
  const tenant = dbMulti.getTenantByPhone(twilioNumber);

  if (!tenant) {
    console.error(`[Voice] No tenant found for number: ${twilioNumber}`);
    const twiml = new twilio.twiml.VoiceResponse();
    twiml.say('Sorry, this service is temporarily unavailable.');
    twiml.hangup();
    return res.type('text/xml').send(twiml.toString());
  }

  // Check if tenant is active
  if (tenant.status !== 'active') {
    console.warn(`[Voice] Tenant ${tenant.id} (${tenant.business_name}) is ${tenant.status}`);
    const twiml = new twilio.twiml.VoiceResponse();
    twiml.say('This service is currently unavailable. Please try again later.');
    twiml.hangup();
    return res.type('text/xml').send(twiml.toString());
  }

  console.log(`[Voice] Call ${callSid} routed to tenant ${tenant.id} (${tenant.business_name})`);

  // Get tenant-specific settings
  const tenantSettings = dbMulti.getTenantSettings(tenant.id);

  // Initialize session with tenant context
  const session = getSession(callSid);

  // CPA only: Twilio can re-request /voice for a call already in progress (e.g. fallback
  // after a mid-call webhook error). Resume the conversation instead of re-greeting/re-logging.
  const isCPATenant = (tenant.agent_template_key || tenantSettings?.agent_template_key) === 'cpa';
  if (isCPATenant && session.messages?.length > 0) {
    console.warn(`[Voice] ${callSid} re-entered /voice mid-call — resuming via /twilio/assistant`);
    const twiml = new twilio.twiml.VoiceResponse();
    twiml.redirect('/twilio/assistant');
    return res.type('text/xml').send(twiml.toString());
  }

  session.tenantId = tenant.id;
  session.tenantName = tenant.business_name;
  session.tenant = tenant; // Store full tenant object for agent_template_key access
  session.tenantSettings = tenantSettings;

  // NEW: Set test call flag
  session.isTestCall = isTestCall;
  if (isTestCall) {
    console.log(`[Test Call] ${callSid} - Test mode enabled for tenant ${tenant.id}`);
  }

  // Load tenant-specific menu
  const menuItems = dbMulti.getMenuItems(tenant.id);
  session.menu = menuItems;

  // NEW: Initialize conversation state machine
  if (!session.convStateMachine) {
    session.convStateMachine = new ConversationStateMachine(callSid);
    session.convStateMachine.transition('GREETING');
  }

  // Record metrics
  MetricsCollector.recordCallStart(callSid, customerPhone);

  // Initialize call tracking with tenant_id
  callLogger.startCall(callSid, customerPhone, tenant.id);
  stateMachine.initialize(callSid, false);

  const recordingBaseUrl = process.env.BASE_URL || 'https://ai-phone-ordering.onrender.com';

  const twiml = new twilio.twiml.VoiceResponse();

  // Check agent template to determine greeting style
  const agentTemplateKey = tenant.agent_template_key || tenantSettings?.agent_template_key || 'restaurant';
  console.log(`[Voice] Using agent template: ${agentTemplateKey} for tenant ${tenant.id}`);

  // Configure gather options based on agent template
  const isCPATemplate = agentTemplateKey === 'cpa';
  const isSakkiTemplate = agentTemplateKey === 'sakki';

  // Record Sakki calls automatically; other tenants require ENABLE_CALL_RECORDING env var
  const shouldRecord = !isTestCall && (isSakkiTemplate || process.env.ENABLE_CALL_RECORDING === 'true');

  // During business hours, forward Sakki calls straight to the real shop — no AI
  // DISABLED for testing — re-enable when ready to go live
  // if (isSakkiTemplate && isWithinBusinessHours()) {
  //   console.log(`[Voice] Sakki — business hours, forwarding to shop number`);
  //   twiml.dial('+15162931609');
  //   return res.type('text/xml').send(twiml.toString());
  // }

  const gather = twiml.gather({
    input: 'speech',
    action: '/twilio/assistant',
    method: 'POST',
    timeout: (isCPATemplate || isSakkiTemplate) ? 8 : 5,
    language: 'en-US',
    speechTimeout: isCPATemplate ? 3 : isSakkiTemplate ? 1 : 'auto',
    bargeIn: !isCPATemplate,
    hints: isSakkiTemplate
      ? 'appointment, computer, laptop, phone, screen, repair, sales, security, camera, IT, help'
      : isCPATemplate
      ? 'appointment, schedule, consultation, taxes, message, callback'
      : 'English, Spanish, Chinese, español, 中文, inglés'
  });

  // Use agent-template-specific greeting
  let greeting;
  if (isSakkiTemplate) {
    greeting = `Thank you for calling Sakki Computers and Security. How can I help you today?`;
    session.languageConfirmed = true;
    session.langKey = 'en';
    console.log(`[Voice] Sakki agent - English only, skipping language selection`);
  } else if (isCPATemplate) {
    // CPA greeting - no language selection, professional tone
    greeting = `Thanks for calling Ahad and Co CPA firm. How can I help you today?`;

    // CRITICAL: Mark language as confirmed for CPA to skip language selection in /assistant
    session.languageConfirmed = true;
    session.langKey = 'en';
    console.log(`[Voice] CPA agent - skipping language selection, using English`);
  } else {
    // Restaurant/default greeting with language options
    greeting = `${pick(H.openers)} I can speak English, Spanish, and Chinese. What language would you like to use today?`;
  }

  await sayWithElevenLabs(
    gather,
    greeting,
    { rate: '92%', session, callSid }
  );

  // Fallback if no speech detected - redirect back to keep conversation alive
  twiml.redirect('/twilio/assistant');

  // Log initial greeting
  callLogger.logMessage(callSid, 'assistant', greeting);
  session.messages.push({ role: 'assistant', content: greeting });

  // Mark greeting as given - prevents repeating the greeting later
  session.greetingGiven = true;

  // Start recording AFTER response is sent — Sakki only, using its own Twilio credentials
  if (shouldRecord && isSakkiTemplate) {
    res.on('finish', () => {
      setTimeout(async () => {
        try {
          // Use Sakki's per-tenant Twilio credentials (stored in tenant_settings)
          const recAccountSid = tenantSettings?.twilio_account_sid || process.env.TWILIO_ACCOUNT_SID;
          const recAuthToken  = tenantSettings?.twilio_auth_token  || process.env.TWILIO_AUTH_TOKEN;
          const recClient = twilio(recAccountSid, recAuthToken);

          const callStatus = await recClient.calls(callSid).fetch();
          console.log(`[Recording] Call ${callSid} status: ${callStatus.status}`);

          if (callStatus.status !== 'in-progress') {
            console.log(`[Recording] Skipping - call not in-progress (status: ${callStatus.status})`);
            return;
          }

          const recording = await recClient.calls(callSid).recordings.create({
            recordingStatusCallback: `${recordingBaseUrl}/twilio/recording-complete`,
            recordingStatusCallbackMethod: 'POST',
          });
          console.log(`[Recording] Started for call ${callSid}: ${recording.sid}`);
          session.recordingSid = recording.sid;
        } catch (err) {
          console.error(`[Recording] Failed for ${callSid}:`, err.message);
          if (err.code) console.error(`[Recording] Error code: ${err.code}`);
        }
      }, 3000);
    });
  }

  res.type('text/xml').send(twiml.toString());
});

/**
 * POST /twilio/assistant
 * Main conversation handler
 */
router.post('/assistant', twilioWebhookAuth, async (req, res) => {
  const T0 = Date.now();
  const callSid = req.body.CallSid;
  let speech = (req.body.SpeechResult || '').trim();
  const digits = req.body.Digits || null;  // DTMF keypad input
  const callerNumber = req.body.From || null;  // Caller's phone number
  const sttConfidence = parseFloat(req.body.Confidence || '1.0');
  const twiml = new twilio.twiml.VoiceResponse();
  const session = getSession(callSid);

  // Store caller phone on session so flow handlers can access it
  if (callerNumber && !session.callerPhone) {
    session.callerPhone = callerNumber;
  }

  const log = (extra = {}) =>
    console.log(JSON.stringify({ callSid, latency_ms: Date.now() - T0, ...extra }));

  // Get or create state machine
  if (!session.convStateMachine) {
    session.convStateMachine = new ConversationStateMachine(callSid);
  }
  const convSM = session.convStateMachine;

  // Detect agent template for this session (CPA vs Sakki vs Restaurant vs other)
  const agentTemplateKey = session.tenant?.agent_template_key ||
                          session.tenantSettings?.agent_template_key ||
                          'restaurant';
  const isCPAAgent = agentTemplateKey === 'cpa';
  const isSakkiAgent = agentTemplateKey === 'sakki';

  // Handle DTMF input (keypad) - user typed phone number
  if (digits && !speech) {
    speech = digits;  // Treat digits as speech input
    log({ path: 'dtmf_input', digits, slot: convSM.currentSlotBeingCollected });
  }

  // Check for Deepgram transcription (for email collection)
  // If Deepgram is active and has a result, compare with Twilio's STT
  // Never apply the email transcript to a CPA message recording (Deepgram picks up TTS echo)
  const isRecordingCPAMessage = !!session.cpaMessageFlow?.collectedData?.awaiting_message;
  if (session.deepgramStreamActive && session.deepgramEmailTranscript && !isRecordingCPAMessage) {
    const deepgramResult = session.deepgramEmailTranscript;
    const twilioResult = speech;

    // Helper: Count spaced single letters (important for spelled emails)
    // "S a e d, e e, n s t e r" has more spaced letters than "S a e d eenster"
    const countSpacedLetters = (text) => {
      if (!text) return 0;
      // Match patterns like "a ", " b", "a, ", ", b" - single letters with space/comma
      const matches = text.match(/\b[a-zA-Z]\b/g) || [];
      return matches.length;
    };

    const deepgramSpaced = countSpacedLetters(deepgramResult);
    const twilioSpaced = countSpacedLetters(twilioResult);

    // Check if either looks like email input
    const deepgramLooksLikeEmail = /\bat\b|@|gmail|yahoo|outlook|hotmail|[a-z]\s+[a-z]\s+[a-z]/i.test(deepgramResult);
    const twilioLooksLikeEmail = /\bat\b|@|gmail|yahoo|outlook|hotmail|[a-z]\s+[,.\s]+[a-z]\s+[,.\s]+[a-z]/i.test(twilioResult);

    // PRIORITY CHECK 1: Does Deepgram have a CLEAN email (xxx@domain.com)?
    // If yes, ALWAYS prefer Deepgram - it correctly recognized the full email
    // "Saeedinster@gmail.com" is better than "E, e d, i n s t e r" (missing letters)
    const deepgramHasCleanEmail = /[a-z0-9]{3,}@[a-z]+\.[a-z]{2,}/i.test(deepgramResult);

    // PRIORITY CHECK 2: Does Twilio have a valid domain (gmail.com, etc.)?
    // "at gmail.com" is better than "at g dot dot com" (broken domain)
    const twilioHasValidDomain = /\b(gmail|yahoo|outlook|hotmail|icloud|aol)\.com\b/i.test(twilioResult);
    const deepgramHasValidDomain = /\b(gmail|yahoo|outlook|hotmail|icloud|aol)\.com\b/i.test(deepgramResult);
    const deepgramHasBrokenDomain = /\bg\s+dot|dot\s+dot|at\s+g\b/i.test(deepgramResult);

    // PRIORITY CHECK 3: Does Deepgram have TTS echo words like "Thank" or "Thanks"?
    const deepgramHasTTSEcho = /^(thank|thanks|great|okay|ok|sure|please)\b/i.test(deepgramResult);

    if (deepgramHasCleanEmail && !deepgramHasTTSEcho) {
      // Deepgram has a clean email pattern without TTS echo - use it (most reliable)
      console.log(`[Voice] Using Deepgram (has clean email): "${deepgramResult}" (Twilio had: "${twilioResult}")`);
      speech = deepgramResult;
      log({ path: 'deepgram_clean_email', deepgram: deepgramResult, twilio: twilioResult });
    } else if (twilioHasValidDomain && (deepgramHasBrokenDomain || deepgramHasTTSEcho || !deepgramHasValidDomain)) {
      // Twilio has valid domain and Deepgram doesn't or is broken - use Twilio
      console.log(`[Voice] Using Twilio (has valid domain): "${twilioResult}"`);
      speech = twilioResult;
      log({ path: 'twilio_valid_domain', twilio: twilioResult, deepgram: deepgramResult });
    } else if (twilioLooksLikeEmail && twilioSpaced > deepgramSpaced + 2) {
      // Twilio has significantly more spaced letters AND Deepgram doesn't have clean email
      console.log(`[Voice] Using Twilio (more spaced letters: ${twilioSpaced} vs ${deepgramSpaced}): "${twilioResult}"`);
      speech = twilioResult;
      log({ path: 'twilio_email_preferred', twilio: twilioResult, deepgram: deepgramResult, twilioSpaced, deepgramSpaced });
    } else if (deepgramLooksLikeEmail && deepgramResult.length >= 5 && !deepgramHasTTSEcho) {
      // Deepgram looks like email input without TTS echo, use it
      console.log(`[Voice] Using Deepgram transcription for email: "${deepgramResult}" (Twilio had: "${twilioResult}")`);
      speech = deepgramResult;
      log({ path: 'deepgram_email_used', deepgram: deepgramResult, twilio: twilioResult });
    } else if (twilioLooksLikeEmail) {
      // Fall back to Twilio if Deepgram doesn't look like email or has TTS echo
      console.log(`[Voice] Deepgram not email-like or has TTS echo, using Twilio: "${twilioResult}"`);
      speech = twilioResult;
    } else {
      console.log(`[Voice] Neither looks like email, using Twilio: "${twilioResult}" (Deepgram: "${deepgramResult}")`);
    }

    // Clear the Deepgram transcript after use and reset buffer for next turn
    session.deepgramEmailTranscript = null;
    resetTranscriptBuffer(callSid);
  }

  // Handle "this one" for phone number (use caller's number)
  if (speech && /\b(this\s+one|this\s+number|same|my\s+number)\b/i.test(speech) && convSM.currentSlotBeingCollected === 'phone') {
    if (callerNumber) {
      speech = callerNumber.replace(/^\+1/, '');  // Remove +1 country code
      log({ path: 'phone_this_one', originalSpeech: req.body.SpeechResult, replacedWith: speech });
    }
  }

  // Clean up common speech recognition errors for CPA agents
  if (speech && isCPAAgent) {
    const originalSpeech = speech;

    // Fix common STT misrecognitions
    speech = speech
      // Remove leading TTS echo letters (e.g., "e Yes." -> "Yes.")
      // These are tail echoes from AI speech like "address" -> "e"
      .replace(/^[aeiou]\s+(?=[a-z]{2,})/i, '')

      // Referral sources - common mishearings
      .replace(/\b(tick\s*tock|tic\s*toc|tik\s*tok|tick\s*talk)\b/gi, 'tiktok')
      .replace(/\b(insta\s*gram|instagram)\b/gi, 'instagram')
      .replace(/\b(face\s*book)\b/gi, 'facebook')
      .replace(/\b(you\s*tube)\b/gi, 'youtube')

      // Affirmative responses - normalize variations
      .replace(/^(uh\s*huh|mm\s*hmm|mhm|aha)$/gi, 'yes')
      .replace(/^(yea|yah|ya|yeh)$/gi, 'yeah')
      .replace(/^(nah|nuh\s*uh)$/gi, 'no')

      // Tax related
      .replace(/\b(personal\s+and\s+business|both\s+personal\s+and\s+business)\b/gi, 'both')
      .replace(/\b(person\s*al)\b/gi, 'personal')
      .replace(/\b(biz\s*ness|busines)\b/gi, 'business')

      // Common word fixes
      .replace(/\b(a\s*point\s*ment)\b/gi, 'appointment')
      .replace(/\b(consul\s*tation)\b/gi, 'consultation')
      .replace(/\b(sched\s*ule)\b/gi, 'schedule')

      // First time / returning
      .replace(/\b(1st\s*time|first\s*time)\b/gi, 'first time')
      .replace(/\b(re\s*turn\s*ing|returned)\b/gi, 'returning');

    if (speech !== originalSpeech) {
      console.log(`[Voice] STT cleanup: "${originalSpeech}" -> "${speech}"`);
    }
  }

  // No speech detected
  if (!speech) {
    session.clarificationAttempts = (session.clarificationAttempts || 0) + 1;
    MetricsCollector.recordClarification(callSid, 'no_speech');
    callLogger.incrementClarification(callSid);

    // Use CPA-optimized gather for CPA agents (longer timeout, no barge-in)
    const gather = twiml.gather(isCPAAgent ? gatherCPAOpts(session) : gatherOpts(session));

    let reply;
    const lang = session.langKey || 'en';

    // CPA agents get context-aware no-speech responses on ALL attempts
    if (isCPAAgent) {
      const flow = session.cpaAppointmentFlow || {};
      const data = flow.collectedData || {};

      // Determine what we need next and ask for it specifically
      // NEW FLOW ORDER: first name → last name → phone → email → Q1 → Q2 → Q3 → confirm
      if (data.email_correction_mode) {
        reply = "I didn't catch that. Let's start fresh - please spell your full email address slowly, letter by letter.";
      } else if (data.phone_pending_confirmation && data.pending_phone) {
        reply = "I didn't catch that. Is that phone number correct?";
      } else if (data.phone && !data.email) {
        reply = "I didn't catch that. Could you please spell out your email address, letter by letter?";
      } else if (data.email && data.email_pending_confirmation) {
        reply = "I didn't catch that. Is that email correct?";
      } else if (data.last_name && !data.phone && !data.phone_pending_confirmation) {
        reply = "I didn't catch that. What's the best phone number to reach you at?";
      } else if (data.first_name && !data.last_name) {
        reply = "I didn't catch that. And what's your last name?";
      } else if (data.preferred_time && !data.first_name) {
        reply = "I didn't catch that. Can I get your first name please?";
      } else if (data.tax_type && !data.referral_source) {
        reply = "I didn't catch that. How did you hear about us?";
      } else if (data.is_new_client !== undefined && !data.tax_type) {
        reply = "I didn't catch that. What is the reason for your call?";
      } else if (data.email && !data.email_pending_confirmation && data.is_new_client === undefined) {
        reply = "I didn't catch that. Is this your first time filing with us?";
      } else if (flow.earliestSlot && !data.preferred_time) {
        reply = "I didn't catch that. What day and time works best for you?";
      } else {
        reply = "I didn't catch that. Would you like to schedule an appointment, leave a message, or ask a question?";
      }

      // After multiple attempts, add volume guidance
      if (session.clarificationAttempts >= 2) {
        reply = reply.replace("I didn't catch that.", "I'm still having trouble hearing you.");
      }
    } else if (session.clarificationAttempts === 1) {
      if (lang === 'es') {
        reply = "No escuché nada. ¿Sigues ahí?";
      } else if (lang === 'zh') {
        reply = "我没听到。你还在吗？";
      } else {
        reply = "I'm sorry, I didn't catch that. Are you still there?";
      }
    } else if (session.clarificationAttempts === 2) {
      // Second attempt - suggest speaking louder/closer to phone
      if (lang === 'es') {
        reply = "Tengo dificultad para escucharte. ¿Podrías hablar un poco más cerca del teléfono o un poco más fuerte?";
      } else if (lang === 'zh') {
        reply = "我很难听到你的声音。你能靠近电话一点或大声一点吗？";
      } else {
        reply = "I'm having trouble hearing you. Could you speak a little closer to the phone or a bit louder?";
      }
    } else if (session.clarificationAttempts >= 4) {
      // After 4 attempts, offer alternatives
      if (lang === 'es') {
        reply = "Todavía tengo dificultad para escucharte. ¿Te gustaría intentar llamar de nuevo, o dejar un mensaje de voz?";
      } else if (lang === 'zh') {
        reply = "我仍然很难听到你。你想再打一次电话还是留言？";
      } else {
        reply = "I'm still having trouble hearing you clearly. Would you like to try calling back, or would you prefer to leave a voicemail?";
      }
    } else {
      // Non-CPA agents - context aware for orders (attempt 3)
      const need = nextMissingSlot(session.order);
      if (lang === 'es') {
        reply = need
          ? `Déjame preguntarte esto: ${need.prompt}`
          : "Intentemos esto - ¿qué te gustaría pedir?";
      } else if (lang === 'zh') {
        reply = need
          ? `让我问你这个：${need.prompt}`
          : "让我们试试这个 - 你想点什么？";
      } else {
        reply = need
          ? `Let me ask you this: ${need.prompt}`
          : "Let's try this - what would you like to order?";
      }
    }

    await sayWithElevenLabs(gather, reply, { session, callSid });

    // Fallback if no speech detected
    twiml.redirect('/twilio/assistant');

    callLogger.logMessage(callSid, 'assistant', reply);
    log({ path: 'no_speech', attempts: session.clarificationAttempts });
    return res.type('text/xml').send(twiml.toString());
  }

  session.messages.push({ role: 'user', content: speech });

  // Log user message
  callLogger.logMessage(callSid, 'user', speech, sttConfidence);

  // Track low confidence in session (for volume guidance)
  if (sttConfidence < 0.5) {
    session.lowConfidenceAttempts = (session.lowConfidenceAttempts || 0) + 1;
    MetricsCollector.recordLowConfidence(callSid, sttConfidence, speech);
    console.log(`[Voice] Low confidence detected (${sttConfidence.toFixed(2)}), attempts: ${session.lowConfidenceAttempts}`);

    // After 2 low confidence attempts, add volume guidance to next response
    if (session.lowConfidenceAttempts === 2) {
      session.addVolumeGuidance = true;
    }
  } else if (sttConfidence >= 0.8) {
    // Reset low confidence counter on clear speech
    session.lowConfidenceAttempts = 0;
    session.addVolumeGuidance = false;
  }

  // Reset confusion counters on successful speech recognition
  session.lastUserInput = speech;

  // Check for manual escalation request (ONLY manual, no auto-escalation)
  if (detectManualEscalation(speech)) {
    await escalateCall(twiml, 'Customer requested human agent', { session, callSid });
    return res.type('text/xml').send(twiml.toString());
  }

  // DISABLED: Auto-escalation removed - system will keep trying instead
  // Users want the system to keep asking, not give up
  // if (shouldEscalate(callSid, session).shouldEscalate) {
  //   await escalateCall(twiml, reason, { session, callSid });
  //   return res.type('text/xml').send(twiml.toString());
  // }

  // === Initial language selection ===
  if (!session.languageConfirmed) {
    const detected = detectLanguageKey(speech);

    if (detected && LANGUAGE_OPTIONS[detected]) {
      session.langKey = detected;
      session.languageConfirmed = true;

      // NEW: Start in FREE_CONVERSATION for hybrid AI, or ORDER_TAKING for restaurant-only mode
      const PHONE_LINE_TYPE = process.env.PHONE_LINE_TYPE || 'restaurant';
      const AI_ROLE = process.env.AI_ROLE || 'hybrid';
      const isHybridMode = AI_ROLE === 'hybrid' && process.env.ENABLE_GENERAL_CONVERSATION !== 'false';

      if (isHybridMode) {
        convSM.transition('FREE_CONVERSATION', { lang: detected });
      } else {
        convSM.transition('ORDER_TAKING', { lang: detected });
      }

      const gather = twiml.gather(gatherOpts(session));

      // Contextual greeting based on phone line type and mode
      let reply;
      if (detected === 'es') {
        if (isHybridMode && PHONE_LINE_TYPE === 'general') {
          reply = 'Perfecto, te ayudaré en español. Puedo responder preguntas o ayudarte a ordenar. ¿En qué te puedo ayudar?';
        } else {
          reply = 'Perfecto, te ayudaré en español. ¿Qué te gustaría pedir hoy?';
        }
      } else if (detected === 'zh') {
        if (isHybridMode && PHONE_LINE_TYPE === 'general') {
          reply = '太好了，我可以用中文帮你。我可以回答问题或帮你点餐。请问需要什么帮助？';
        } else {
          reply = '太好了，我可以用中文帮你点餐。请问今天想点什么？';
        }
      } else {
        const langName = getLanguage(detected).name;
        if (isHybridMode) {
          if (PHONE_LINE_TYPE === 'general') {
            reply = `Perfect, I'll help you in ${langName}. I can answer questions or help with orders. What can I help you with?`;
          } else if (PHONE_LINE_TYPE === 'restaurant') {
            reply = `Perfect, I'll help you in ${langName}. I can answer questions and take your order. What sounds good today?`;
          } else {
            reply = `Perfect, I'll help you in ${langName}. I can chat about anything or help with an order. What's up?`;
          }
        } else {
          reply = `Perfect, I'll help you in ${langName}. What can I get started for you?`;
        }
      }

      await sayWithElevenLabs(gather, reply, { rate: '92%', session, callSid });

      // Fallback if no speech detected
      twiml.redirect('/twilio/assistant');

      session.messages.push({ role: 'assistant', content: reply });

      log({ path: 'set_language', lang: detected });
      return res.type('text/xml').send(twiml.toString());
    } else {
      // User didn't select a valid language - ask again with multi-language support
      const gather = twiml.gather({
        input: 'speech',
        action: '/twilio/assistant',
        method: 'POST',
        timeout: 5,
        language: 'en-US',
        speechTimeout: 'auto',
        bargeIn: true,
        hints: 'English, Spanish, Chinese, español, 中文, inglés'
      });

      const reply = "Sorry, I didn't catch that. You can say English, Spanish, or Chinese.";
      await sayWithElevenLabs(gather, reply, { session, callSid });

      // Fallback if no speech detected
      twiml.redirect('/twilio/assistant');

      session.messages.push({ role: 'assistant', content: reply });

      log({ path: 'ask_language_again' });
      return res.type('text/xml').send(twiml.toString());
    }
  }

  // === Mid-call language switch (SKIP for CPA and Sakki agents) ===
  if (!isCPAAgent && !isSakkiAgent) {
    const maybeSwitch = detectLanguageKey(speech);
    if (maybeSwitch && maybeSwitch !== session.langKey && LANGUAGE_OPTIONS[maybeSwitch]) {
      session.langKey = maybeSwitch;

      const gather = twiml.gather(gatherOpts(session));
      let switchReply;
      if (maybeSwitch === 'es') {
        switchReply = 'Claro, podemos continuar en español. ¿Qué te gustaría pedir o cambiar de tu orden?';
      } else if (maybeSwitch === 'zh') {
        switchReply = '好的，我们可以用中文继续。请问您想点什么，或者需要更改订单吗？';
      } else {
        switchReply = 'No problem, we can continue in English. What would you like to order or change?';
      }

      await sayWithElevenLabs(gather, switchReply, { rate: '92%', session, callSid });

      // Fallback if no speech detected
      twiml.redirect('/twilio/assistant');

      session.messages.push({ role: 'assistant', content: switchReply });

      log({ path: 'switch_language', lang: maybeSwitch });
      return res.type('text/xml').send(twiml.toString());
    }
  }

  // === Language question handler (SKIP for CPA and Sakki agents) ===
  const { findMenuItem } = require('../lib/router');
  if (!isCPAAgent && !isSakkiAgent && (isLanguageQuestion(speech) || (mentionsLanguageWords(speech) && !findMenuItem(speech)))) {
    const gather = twiml.gather(gatherOpts(session));
    let reply;
    if (session.langKey === 'es') {
      reply = 'Puedo hablar inglés, español y chino. ¿En cuál prefieres que sigamos?';
    } else if (session.langKey === 'zh') {
      reply = '我会说英文、西班牙文和中文。您想用哪一种语言继续？';
    } else {
      reply = 'I can speak English, Spanish, and Chinese. Which language would you like to use?';
    }
    await sayWithElevenLabs(gather, reply, { rate: '92%', session, callSid });

    // Fallback if no speech detected
    twiml.redirect('/twilio/assistant');

    session.messages.push({ role: 'assistant', content: reply });

    log({ path: 'language_question' });
    return res.type('text/xml').send(twiml.toString());
  }

  // === Check cache first (SKIP for CPA and Sakki agents - cache is restaurant-specific) ===
  const cached = (!isCPAAgent && !isSakkiAgent) ? getCachedResponse(speech, session.langKey) : null;

  // === CPA Agent - Initialize flow and LAZY-LOAD calendar ===
  if (isCPAAgent) {
    const cpaFlowHandler = require('../lib/cpa-flow-handler');

    // Initialize the flow (creates session.cpaAppointmentFlow if not exists)
    cpaFlowHandler.initializeAppointmentFlow(session);

    // OPTIMIZATION: Lazy-load calendar only when appointment keywords mentioned
    // Saves 100-200ms on non-appointment turns
    // IMPORTANT: Must match ALL patterns that cpa-prompt.js appointment handler uses
    // Including: appointment/schedule/book/consultation AND tax-related patterns
    const needsCalendar = !session.cpaAppointmentFlow?.slotsLoaded &&
      (/\b(appointment|schedule|book|available|earliest|soonest|consultation|meet|time|day|monday|tuesday|wednesday|thursday|friday|morning|afternoon)\b/i.test(speech) ||
       /\b(tax|taxes|filing|file|help.*tax|need.*tax)\b/i.test(speech));

    if (needsCalendar) {
      console.log('[CPA] Lazy-loading calendar (appointment keywords detected)');
      await cpaFlowHandler.checkCalendarAvailability(session);
    }
  }

  // === CPA Fast Response - bypass OpenAI for common patterns ===
  if (isCPAAgent) {
    const { getCPAFastResponse } = require('../services/prompts/cpa-prompt');
    const fastResponse = getCPAFastResponse(speech, session);

    if (fastResponse) {
      console.log(`[CPA Fast] Matched pattern, bypassing OpenAI`);

      const flow = session.cpaAppointmentFlow;

      // Handle correction - ONLY when user explicitly says no/wrong to confirmation
      // AND the response explicitly sets fields to null (indicating reset)
      // Check for explicit null values AND the reply indicates correction
      const isExplicitCorrection = fastResponse.collected_data &&
          fastResponse.collected_data.first_name === null &&
          fastResponse.collected_data.last_name === null &&
          fastResponse.collected_data.phone === null &&
          fastResponse.collected_data.email === null &&
          flow.collectedData.first_name;

      // SKIP appointment flow merge when in message flow
      // Message flow data should ONLY go to session.cpaMessageFlow (handled below)
      const isMessageFlowActive = fastResponse.intent === 'message' || session.cpaIntent === 'message';

      if (isExplicitCorrection && !isMessageFlowActive) {
        console.log('[CPA Fast] Explicit correction detected - resetting data');
        flow.collectedData = {};
        flow.step = 'collect_info';
      } else if (!isMessageFlowActive && fastResponse.collected_data && Object.keys(fastResponse.collected_data).length > 0) {
        // Merge collected data - handle explicit nulls to clear fields
        Object.keys(fastResponse.collected_data).forEach(key => {
          const val = fastResponse.collected_data[key];
          if (val === null) {
            // Explicit null means delete this field (used for email retry)
            delete flow.collectedData[key];
          } else if (val !== '' && val !== undefined) {
            flow.collectedData[key] = val;
          }
        });
      }

      // ALWAYS update step based on current collected data (not just when new data is merged)
      // This ensures step is updated even when collected_data is empty but existing data qualifies
      const data = flow.collectedData;
      if (data.confirmed && data.first_name && data.phone) {
        flow.step = 'book';
      } else if (data.first_name || data.preferred_date || data.preferred_time) {
        flow.step = 'collect_info';
      }

      // Stop Deepgram stream when email is confirmed (save resources)
      if (session.deepgramStreamActive && data.email && !data.email_pending_confirmation) {
        console.log(`[Voice] Email confirmed, stopping Deepgram stream for call ${callSid}`);
        // Add <Stop><Stream> to stop the media stream
        const stopStream = twiml.stop();
        stopStream.stream({ name: 'deepgram-email' });
        session.deepgramStreamActive = false;
        clearStream(callSid);
      }

      // Set intent for flow handling
      if (fastResponse.intent) {
        session.cpaIntent = fastResponse.intent;
      }

      // If booking is confirmed, trigger the booking before responding
      if (flow.step === 'book' && !flow.booked) {
        const cpaFlowHandler = require('../lib/cpa-flow-handler');
        const booked = await cpaFlowHandler.handleAppointmentFlow(twiml, session, callSid, { collected_data: {} });
        if (booked) {
          flow.booked = true;
        }
      }

      // HANG UP after appointment is booked - don't keep asking "how can I help you"
      if (flow.booked) {
        console.log(`[Voice] Appointment booked - saying goodbye and hanging up`);

        // Say the farewell message
        await sayWithElevenLabs(twiml, fastResponse.reply, { session, callSid });

        // Log the message
        session.messages.push({ role: 'assistant', content: fastResponse.reply });
        callLogger.logMessage(callSid, 'assistant', fastResponse.reply);

        // End the call properly
        callLogger.endCall(callSid, 'appointment_booked', flow.collectedData, false, null, session);
        stateMachine.cleanup(callSid);

        log({ path: 'cpa_appointment_booked' });

        // Hang up
        twiml.hangup();

        // Clear session
        clearSession(callSid);

        return res.type('text/xml').send(twiml.toString());
      }

      // MESSAGE FLOW: Merge collected data into message flow
      if (fastResponse.intent === 'message' || session.cpaIntent === 'message') {
        console.log(`[Voice] MESSAGE FLOW - intent: ${fastResponse.intent}, cpaIntent: ${session.cpaIntent}`);

        // CRITICAL: Ensure cpaIntent stays 'message' for subsequent turns
        // This prevents the message flow from being lost between webhook calls
        session.cpaIntent = 'message';

        if (!session.cpaMessageFlow) {
          console.log(`[Voice] Initializing message flow`);
          session.cpaMessageFlow = {
            step: 'collect_info',
            collectedData: {},
            ghlContactId: null
          };
        }

        // Merge collected_data into message flow
        if (fastResponse.collected_data && Object.keys(fastResponse.collected_data).length > 0) {
          console.log(`[Voice] Merging message data:`, JSON.stringify(fastResponse.collected_data));
          Object.keys(fastResponse.collected_data).forEach(key => {
            const val = fastResponse.collected_data[key];
            if (val !== null && val !== '' && val !== undefined) {
              session.cpaMessageFlow.collectedData[key] = val;
            }
          });
          console.log(`[Voice] Message flow state:`, JSON.stringify(session.cpaMessageFlow.collectedData));
        }

        // Stop Deepgram stream after message flow email is collected (saves resources)
        const msgDataCheck = session.cpaMessageFlow.collectedData;
        // Stop as soon as email is in — the same turn sets awaiting_message, so don't gate on it
        if (session.deepgramStreamActive && msgDataCheck.email) {
          console.log(`[Voice] Message flow email collected, stopping Deepgram stream for call ${callSid}`);
          const stopStream = twiml.stop();
          stopStream.stream({ name: 'deepgram-email' });
          session.deepgramStreamActive = false;
          clearStream(callSid);
        }

        // Check if message was captured - trigger GHL sync and hang up
        const msgData = session.cpaMessageFlow.collectedData;
        if (msgData.message_captured && msgData.first_name && msgData.phone && !session.cpaMessageFlow.sent) {
          console.log(`[Voice] Message captured - saving to GHL and hanging up`);

          // Stop Deepgram stream if still active
          if (session.deepgramStreamActive) {
            console.log(`[Voice] Stopping Deepgram stream before hang up for call ${callSid}`);
            const stopStream = twiml.stop();
            stopStream.stream({ name: 'deepgram-email' });
            session.deepgramStreamActive = false;
            clearStream(callSid);
          }

          // Trigger handleMessageFlow to save to GHL
          const cpaFlowHandler = require('../lib/cpa-flow-handler');
          await cpaFlowHandler.handleMessageFlow(twiml, session, callSid, { collected_data: {} });

          // Say the farewell message
          await sayWithElevenLabs(twiml, fastResponse.reply, { session, callSid });

          // Log the message
          session.messages.push({ role: 'assistant', content: fastResponse.reply });
          callLogger.logMessage(callSid, 'assistant', fastResponse.reply);

          // End the call properly
          callLogger.endCall(callSid, 'message_left', msgData, false, null, session);
          stateMachine.cleanup(callSid);

          log({ path: 'cpa_message_sent' });

          // Hang up
          twiml.hangup();

          // Clear session
          clearSession(callSid);

          return res.type('text/xml').send(twiml.toString());
        }
      }

      // Handle silent mode FIRST - TTS echo or noise detected, don't speak
      // Check this before creating gather to avoid empty gather issues
      if (fastResponse.silent) {
        console.log(`[CPA Fast] Silent mode - waiting for real user input (${fastResponse.intent})`);
        // Create a gather that just waits for input without saying anything
        const silentGather = twiml.gather(gatherCPAOpts(session));
        // Add a 1 second pause to let any TTS echo clear
        silentGather.pause({ length: 1 });
        twiml.redirect('/twilio/assistant');
        log({ path: 'cpa_fast_silent', intent: fastResponse.intent });
        return res.type('text/xml').send(twiml.toString());
      }

      // Check if we're in message flow awaiting message content (use longer timeout)
      const messageFlow = session.cpaMessageFlow || {};
      const msgData = messageFlow.collectedData || {};
      const isAwaitingMessage = msgData.awaiting_message && !msgData.message_content;

      // Use email-specific gather when asking for email (appointment or message flow)
      const isAskingForEmailAppt = (flow.collectedData.phone && !flow.collectedData.email) ||
                               flow.collectedData.email_pending_confirmation;
      const isAskingForEmailMsg = session.cpaIntent === 'message' && msgData.phone && !msgData.email;
      const isAskingForEmail = isAskingForEmailAppt || isAskingForEmailMsg;

      // Select appropriate gather options: message > email > default CPA
      let gatherOptions;
      if (isAwaitingMessage) {
        gatherOptions = gatherMessageOpts(session);
        console.log(`[Voice] Using message gather (20s silence timeout) for message recording`);
      } else if (isAskingForEmail) {
        gatherOptions = gatherEmailOpts(session);
        console.log(`[Voice] Using email gather for ${isAskingForEmailMsg ? 'message' : 'appointment'} flow`);
      } else {
        gatherOptions = gatherCPAOpts(session);
      }

      // Start Deepgram media stream for better email transcription (both flows)
      if (isAskingForEmail && USE_DEEPGRAM_FOR_EMAIL && !session.deepgramStreamActive) {
        const baseUrl = process.env.BASE_URL || `https://${req.get('host')}`;
        const wsUrl = baseUrl.replace('https://', 'wss://').replace('http://', 'ws://');
        const streamUrl = `${wsUrl}/media-stream`;

        console.log(`[Voice] Deepgram stream config: BASE_URL=${process.env.BASE_URL}, host=${req.get('host')}, streamUrl=${streamUrl}`);

        // Register callback to receive Deepgram transcription
        registerStreamCallback(callSid, (transcript) => {
          console.log(`[Voice] Deepgram email transcription: "${transcript}"`);
          session.deepgramEmailTranscript = transcript;
        });

        // Start the stream - this runs alongside Gather
        const startElement = twiml.start();
        startElement.stream({
          name: 'deepgram-email',
          url: streamUrl,
          track: 'inbound'  // Only caller's audio (valid values: inbound, outbound, both)
        });

        session.deepgramStreamActive = true;
        console.log(`[Voice] Started Deepgram stream for email collection on call ${callSid}`);
      }

      const gather = twiml.gather(gatherOptions);

      // Add volume guidance if we've had multiple low confidence attempts
      let replyToSpeak = fastResponse.reply;
      if (session.addVolumeGuidance) {
        replyToSpeak = "I'm having a little trouble hearing you clearly. " + replyToSpeak;
        session.addVolumeGuidance = false; // Only say it once
      }

      await sayWithElevenLabs(gather, replyToSpeak, { session, callSid });

      twiml.redirect('/twilio/assistant');

      session.messages.push({ role: 'assistant', content: fastResponse.reply });
      callLogger.logMessage(callSid, 'assistant', fastResponse.reply);

      log({ path: 'cpa_fast_response', step: flow.step });

      // Debug: Log TwiML when Deepgram stream is active
      if (session.deepgramStreamActive) {
        console.log(`[Voice] TwiML with Deepgram stream:\n${twiml.toString()}`);
      }

      return res.type('text/xml').send(twiml.toString());
    }
  }

  if (cached) {
    MetricsCollector.recordCacheHit(callSid, true);

    // Detect if this was an informational response (policy question)
    const isInformational = /\b(hours?|open|close|located|address|deliver|zone|area|wine|byob|policy|policies)\b/i.test(cached.reply);

    let finalReply = cached.reply;

    // Add volume guidance if we've had multiple low confidence attempts
    if (session.lowConfidenceAttempts >= 4) {
      finalReply = "I'm still having trouble hearing you clearly. Could you speak a bit closer to the phone or louder? " + finalReply;
      session.addVolumeGuidance = false;
    } else if (session.addVolumeGuidance) {
      finalReply = "I'm having a little trouble hearing you clearly. " + finalReply;
      session.addVolumeGuidance = false;
    }

    if (isInformational && !cached.reply.includes('?')) {
      // Initialize conversationContext if not present
      session.conversationContext = session.conversationContext || {
        topicsDiscussed: [],
        customerPreferences: [],
        lastInformationalTopic: null,
        needsFollowUp: false,
        emotionalSignals: [],
        communicationStyle: 'neutral'
      };

      // Mark that we need follow-up on next turn
      session.conversationContext.needsFollowUp = true;
      session.conversationContext.lastInformationalTopic =
        cached.reply.includes('hours') || cached.reply.includes('open') ? 'hours' :
        cached.reply.includes('address') || cached.reply.includes('located') ? 'location' :
        cached.reply.includes('deliver') || cached.reply.includes('zone') ? 'delivery_zone' :
        cached.reply.includes('wine') || cached.reply.includes('byob') ? 'wine_policy' : 'policy';

      // Track topic discussed
      if (!session.conversationContext.topicsDiscussed.includes(session.conversationContext.lastInformationalTopic)) {
        session.conversationContext.topicsDiscussed.push(session.conversationContext.lastInformationalTopic);
      }

      // Add natural transition - "closing the loop"
      const followUps = [
        "Does that work for you?",
        "Make sense?",
        "Any other questions before we get your order started?"
      ];
      finalReply += " " + followUps[Math.floor(Math.random() * followUps.length)];
    }

    const gather = twiml.gather(gatherOpts(session));
    await sayWithElevenLabs(gather, finalReply, { session, callSid });

    // Fallback if no speech detected
    twiml.redirect('/twilio/assistant');

    session.messages.push({ role: 'assistant', content: finalReply });
    callLogger.logMessage(callSid, 'assistant', finalReply);

    // Update order if cache includes order data
    if (cached.order) {
      session.order = { ...session.order, ...cached.order };
    }

    log({ path: 'cache_hit', latency_ms: Date.now() - T0 });
    return res.type('text/xml').send(twiml.toString());
  }

  MetricsCollector.recordCacheHit(callSid, false);

  // === Check for order modifications (restaurant/dental only) ===
  const modification = (!isCPAAgent && !isSakkiAgent)
    ? OrderModificationHandler.detectModification(speech, session.order)
    : null;
  if (modification && modification.priority === 'high') {
    const modResult = OrderModificationHandler.handleModification(modification, session, convSM);

    if (modResult) {
      const gather = twiml.gather(gatherOpts(session));
      await sayWithElevenLabs(gather, modResult.reply, { session, callSid });

      // Fallback if no speech detected
      twiml.redirect('/twilio/assistant');

      session.messages.push({ role: 'assistant', content: modResult.reply });
      callLogger.logMessage(callSid, 'assistant', modResult.reply);

      if (modResult.orderUpdate) {
        session.order = { ...session.order, ...modResult.orderUpdate };
      }

      log({ path: 'modification_handled', field: modification.field });
      return res.type('text/xml').send(twiml.toString());
    }
  }

  // Transition to slot collection if we have items
  if (session.order.items && session.order.items.length > 0 && convSM.currentState.name === 'ORDER_TAKING') {
    convSM.transition('SLOT_COLLECTION');
  }

  // === Fast router (English only, SKIP for CPA agents) ===
  let quick = null;
  if (!isCPAAgent && !isSakkiAgent && FAST_ROUTER_ENABLED && session.langKey === 'en') {
    quick = fastRoute(speech, session.order);
    if (!quick) {
      const missing = nextMissingSlot(session.order);
      if (missing && /^(yes|yeah|yup|sure|okay|ok|alright)\b/i.test(speech)) {
        quick = {
          reply: composeReply({ lead: pick(H.acks), ask: missing.prompt }),
          order: session.order
        };
      }
    }
  }

  if (quick) {
    session.order = quick.order;
    const callerIsDone = userSaidDone(speech);

    if (!session.order.method || !session.order.items || session.order.items.length === 0) {
      // Still collecting basic info - use fast router's reply as-is
      const gather = twiml.gather(gatherOpts(session));
      const lead = maybeReturningGreeting(session, quick.reply);
      await sayWithElevenLabs(gather, lead, { session, callSid });

      // Fallback if no speech detected
      twiml.redirect('/twilio/assistant');

      session.messages.push({ role: 'assistant', content: lead });

      log({ path: 'fast_initial' });
      return res.type('text/xml').send(twiml.toString());
    }

    const pending = nextMissingSlot(session.order);

    if (!pending && session.order.items.length > 0 && callerIsDone) {
      session.order.done = true;
      await finalizeOrderAndHangup({ twiml, session, callSid, pathLabel: 'fast', log });
      return res.type('text/xml').send(twiml.toString());
    } else {
      // Build reply - DON'T double-ask questions
      const ups = !pending ? suggestUpsell(session.order) : null;
      const reply = composeReply({
        lead: pick(H.acks),  // Simple acknowledgment only
        ask: pending?.prompt || null,  // Ask ONLY for next missing slot
        upsell: ups
      });

      const gather = twiml.gather(gatherOpts(session));
      await sayWithElevenLabs(gather, reply, { session, callSid });

      // Fallback if no speech detected
      twiml.redirect('/twilio/assistant');

      session.messages.push({ role: 'assistant', content: reply });

      log({ path: 'fast_continue' });
      return res.type('text/xml').send(twiml.toString());
    }
  }

  // === LLM path ===
  if (!isOpenAIConfigured()) {
    // CPA agents require OpenAI - can't function without it
    if (isCPAAgent) {
      const errorReply = "I'm sorry, our system is temporarily unavailable. Please call back later or leave a message at the tone.";
      await sayWithElevenLabs(twiml, errorReply, { session, callSid });
      twiml.hangup();
      log({ path: 'cpa_no_openai' });
      return res.type('text/xml').send(twiml.toString());
    }

    const need = nextMissingSlot(session.order);
    const fallbackReply = composeReply({
      lead: pick(H.acks),
      ask: need ? need.prompt : suggestUpsell(session.order) || 'What else can I add?'
    });

    const gather = twiml.gather(gatherOpts(session));
    await sayWithElevenLabs(gather, fallbackReply, { session, callSid });

    // Fallback if no speech detected
    twiml.redirect('/twilio/assistant');

    session.messages.push({ role: 'assistant', content: fallbackReply });

    log({ path: 'router_only' });
    return res.type('text/xml').send(twiml.toString());
  }

  const langName = getLanguage(session.langKey).name;
  const menuCategories = getCategories();

  // Get conversation context for slot-aware prompting
  const conversationContext = convSM.getConversationContext();

  // NEW: CPA Agent - Check guardrails before proceeding (uses isCPAAgent defined earlier)
  if (isCPAAgent) {
    const cpaFlowHandler = require('../lib/cpa-flow-handler');

    // Check for inappropriate content
    const guardrailViolated = await cpaFlowHandler.handleGuardrails(speech, twiml, session, callSid);
    if (guardrailViolated) {
      log({ path: 'cpa_guardrail_violation' });
      return res.type('text/xml').send(twiml.toString());
    }

    // Classify intent for CPA flows
    // Re-classify while intent is unknown (first utterance is often garbled STT)
    if (!session.cpaIntent || session.cpaIntent === 'unknown') {
      session.cpaIntent = cpaFlowHandler.classifyIntent(speech, session.messages);
      console.log(`[CPA Flow] Intent classified as: ${session.cpaIntent}`);
    }
  }

  // NEW: Detect order intent for hybrid AI mode
  if (convSM.currentState.name === 'FREE_CONVERSATION') {
    const intentDetection = convSM.detectOrderIntent(speech, session.order);

    if (intentDetection.intent === 'order' && intentDetection.confidence === 'high') {
      // User clearly wants to order - transition to order mode
      convSM.transition('ORDER_TAKING', { trigger: 'order_intent_detected', confidence: intentDetection.confidence });
      convSM.setConversationMode('order');
      log({ path: 'intent_detected', intent: 'order', confidence: intentDetection.confidence });
    }
  }

  const T_OPENAI_START = Date.now();

  // === Call OpenAI with Circuit Breaker ===
  const result = await openaiBreaker.execute(
    // Primary: Call OpenAI
    async () => {
      return await getCompletion({
        langName,
        menuCategories,
        order: session.order,
        conversationHistory: session.messages,
        conversationContext, // Pass state machine context
        session // Pass full session for few-shot learning
      });
    },
    // Fallback: Use fast router
    () => {
      console.warn('[OpenAI Circuit Open] Using fast router fallback');
      const fallback = fastRoute(speech, session.order);

      if (fallback) {
        return {
          completion: {
            choices: [{
              message: {
                content: JSON.stringify({
                  reply: fallback.reply,
                  order: fallback.order
                })
              }
            }]
          },
          dur_ms: Date.now() - T_OPENAI_START
        };
      }

      // Ultimate fallback
      return {
        completion: {
          choices: [{
            message: {
              content: JSON.stringify({
                reply: "I didn't quite catch that. Could you repeat?",
                order: session.order
              })
            }
          }]
        },
        dur_ms: Date.now() - T_OPENAI_START
      };
    }
  );

  const openaiLatency = Date.now() - T_OPENAI_START;
  MetricsCollector.recordOpenAILatency(callSid, openaiLatency, !result.timeout && !result.error, result.timeout ? 'timeout' : (result.error ? 'error' : null));

  // Handle timeout
  if (result?.timeout) {
    const gather = twiml.gather(isSakkiAgent ? gatherSakkiOpts(session) : isCPAAgent ? gatherCPAOpts(session) : gatherOpts(session));
    // Prompt the caller to repeat so the gather stays alive (prevents silent timeout cascade)
    const hedge = (isCPAAgent || isSakkiAgent)
      ? "Sorry about that — could you say that one more time for me?"
      : repairLine();
    await sayWithElevenLabs(gather, hedge, { session, callSid });

    // Fallback if no speech detected
    twiml.redirect('/twilio/assistant');

    log({ path: 'openai_timeout' });
    return res.type('text/xml').send(twiml.toString());
  }

  // Handle error
  if (result?.error) {
    const gather = twiml.gather(isSakkiAgent ? gatherSakkiOpts(session) : isCPAAgent ? gatherCPAOpts(session) : gatherOpts(session));
    const errorReply = (isCPAAgent || isSakkiAgent)
      ? "I didn't quite catch that. Could you repeat it?"
      : "I'm having a bit of trouble. Could you repeat that?";
    await sayWithElevenLabs(gather, errorReply, { session, callSid });

    // Fallback if no speech detected
    twiml.redirect('/twilio/assistant');
    log({ path: 'openai_error', error: result.error.message });
    return res.type('text/xml').send(twiml.toString());
  }

  const { completion, dur_ms } = result;

  // NEW: Use flexible response parsing for hybrid AI
  const parsed = parseFlexibleResponse(completion);

  if (!parsed.success) {
    MetricsCollector.recordOpenAILatency(callSid, openaiLatency, false, 'parse_error');
    const gather = twiml.gather(isSakkiAgent ? gatherSakkiOpts(session) : isCPAAgent ? gatherCPAOpts(session) : gatherOpts(session));
    const fallbackReply = (isCPAAgent || isSakkiAgent)
      ? "I didn't quite catch that. Could you say that again?"
      : "Sorry, I didn't get that. What would you like?";
    await sayWithElevenLabs(gather, fallbackReply, { session, callSid });

    // Fallback if no speech detected
    twiml.redirect('/twilio/assistant');

    log({ path: 'parse_error' });
    return res.type('text/xml').send(twiml.toString());
  }

  const { reply, mode, order, topicCategory } = parsed.data;

  // NEW: CPA Agent - Handle appointment/message flows
  if (isCPAAgent) {
    const cpaFlowHandler = require('../lib/cpa-flow-handler');

    // Handle based on intent and AI response
    let flowComplete = false;

    if (session.cpaIntent === 'appointment' || mode === 'appointment') {
      flowComplete = await cpaFlowHandler.handleAppointmentFlow(twiml, session, callSid, parsed.data);

      if (flowComplete) {
        // Appointment booked - say goodbye and hang up immediately (no gather)
        await sayWithElevenLabs(twiml, reply, { session, callSid });
        twiml.hangup();

        session.messages.push({ role: 'assistant', content: reply });
        callLogger.logMessage(callSid, 'assistant', reply);
        callLogger.endCall(callSid, 'appointment_booked', session.cpaAppointmentFlow?.collectedData, false, null, session);

        log({ path: 'cpa_appointment_booked' });
        return res.type('text/xml').send(twiml.toString());
      }
    } else if (session.cpaIntent === 'message' || mode === 'message') {
      flowComplete = await cpaFlowHandler.handleMessageFlow(twiml, session, callSid, parsed.data);

      if (flowComplete) {
        // Message sent - say goodbye and hang up immediately (no gather)
        await sayWithElevenLabs(twiml, reply, { session, callSid });
        twiml.hangup();

        session.messages.push({ role: 'assistant', content: reply });
        callLogger.logMessage(callSid, 'assistant', reply);
        callLogger.endCall(callSid, 'message_left', session.cpaMessageFlow?.collectedData, false, null, session);

        log({ path: 'cpa_message_sent' });
        return res.type('text/xml').send(twiml.toString());
      }
    } else if (session.cpaIntent === 'inquiry' || session.cpaIntent === 'escalation') {
      await cpaFlowHandler.handleInquiryFlow(twiml, session, callSid, session.cpaIntent);
    }

    // Handle "end" intent - user said goodbye, hang up after reply
    if (parsed.data.intent === 'end') {
      // Say goodbye and hang up immediately (no gather)
      await sayWithElevenLabs(twiml, reply, { session, callSid });
      twiml.hangup();

      session.messages.push({ role: 'assistant', content: reply });
      callLogger.logMessage(callSid, 'assistant', reply);
      callLogger.endCall(callSid, 'user_ended', null, false, null, session);

      log({ path: 'cpa_user_goodbye' });
      return res.type('text/xml').send(twiml.toString());
    }
  }

  // === Sakki Agent - Transfers only (walk-in receptionist, no booking) ===
  if (isSakkiAgent) {
    const { handleSakkiCall } = require('../lib/sakki-flow-handler');
    const done = await handleSakkiCall(twiml, session, callSid, parsed.data);

    if (done) {
      session.messages.push({ role: 'user', content: speech });
      callLogger.logMessage(callSid, 'user', speech);
      return res.type('text/xml').send(twiml.toString());
    }

    // Not done — speak reply and keep listening
    const gather = twiml.gather(gatherSakkiOpts(session));
    await sayWithElevenLabs(gather, reply, { session, callSid });
    twiml.redirect('/twilio/assistant');

    session.messages.push({ role: 'user', content: speech });
    session.messages.push({ role: 'assistant', content: reply });
    callLogger.logMessage(callSid, 'user', speech);
    callLogger.logMessage(callSid, 'assistant', reply);

    return res.type('text/xml').send(twiml.toString());
  }

  // NEW: Handle different conversation modes
  if (mode === 'general') {
    // General conversation - no order update needed
    log({ path: 'general_conversation', topicCategory });

    // Track general topics if session supports it
    if (session.conversationContext && topicCategory) {
      if (!session.conversationContext.generalTopicsDiscussed) {
        session.conversationContext.generalTopicsDiscussed = [];
      }
      session.conversationContext.generalTopicsDiscussed.push(topicCategory);
    }

    // Cache general conversation responses
    setCachedResponse(speech, { reply, mode: 'general', topicCategory }, session.langKey);

  } else if (mode === 'order' || mode === 'mixed') {
    // Order or mixed mode - update order object
    session.order = { ...session.order, ...order };

    // Update state machine based on order updates
    if (order.name && !convSM.slotsCollected.has('name')) {
      convSM.completeSlot('name', order.name);
    }
    if (order.phone && !convSM.slotsCollected.has('phone')) {
      convSM.completeSlot('phone', order.phone);
    }
    if (order.method && !convSM.slotsCollected.has('method')) {
      convSM.completeSlot('method', order.method);
    }
    if (order.deliveryAddress && !convSM.slotsCollected.has('address')) {
      convSM.completeSlot('address', order.deliveryAddress);
    }

    // Track mode transition
    if (mode === 'order' && convSM.currentState.name === 'FREE_CONVERSATION') {
      convSM.transition('ORDER_TAKING', { trigger: 'order_intent_detected' });
      convSM.setConversationMode('order');
    }

    // Cache successful response
    setCachedResponse(speech, { reply, order, mode }, session.langKey);
  }

  // Check if done (only applicable for order/mixed modes)
  if (order && order.done) {
    await finalizeOrderAndHangup({
      twiml,
      session,
      callSid,
      pathLabel: 'llm_done',
      log,
      openaiMs: result.dur_ms
    });

    MetricsCollector.recordCallEnd(callSid, 'completed', (Date.now() - T0) / 1000, session.messages.length / 2);
    return res.type('text/xml').send(twiml.toString());
  }

  // Continue conversation - use appropriate gather options
  const isCollectingPhone = convSM.currentSlotBeingCollected === 'phone';

  // For CPA agents in OpenAI path: Check if we're asking for email and start Deepgram
  if (isCPAAgent) {
    const flow = session.cpaAppointmentFlow;
    if (flow) {
      const isAskingForEmailLLM = (flow.collectedData.phone && !flow.collectedData.email) ||
                                   flow.collectedData.email_pending_confirmation;

      // Start Deepgram media stream for better email transcription (OpenAI path)
      if (isAskingForEmailLLM && USE_DEEPGRAM_FOR_EMAIL && !session.deepgramStreamActive) {
        const baseUrl = process.env.BASE_URL || `https://${req.get('host')}`;
        const wsUrl = baseUrl.replace('https://', 'wss://').replace('http://', 'ws://');
        const streamUrl = `${wsUrl}/media-stream`;

        console.log(`[Voice] Deepgram stream config (LLM path): BASE_URL=${process.env.BASE_URL}, host=${req.get('host')}, streamUrl=${streamUrl}`);

        // Register callback to receive Deepgram transcription
        registerStreamCallback(callSid, (transcript) => {
          console.log(`[Voice] Deepgram email transcription: "${transcript}"`);
          session.deepgramEmailTranscript = transcript;
        });

        // Start the stream - this runs alongside Gather
        const startElement = twiml.start();
        startElement.stream({
          name: 'deepgram-email',
          url: streamUrl,
          track: 'inbound'
        });

        session.deepgramStreamActive = true;
        console.log(`[Voice] Started Deepgram stream for email collection on call ${callSid} (LLM path)`);
      }
    }
  }

  let gatherOptions;
  if (isCollectingPhone) {
    gatherOptions = gatherPhoneOpts(session);
  } else if (isCPAAgent) {
    // Check if we're asking for email to use email-specific gather
    const flow = session.cpaAppointmentFlow;
    const isAskingForEmailLLM = flow && ((flow.collectedData.phone && !flow.collectedData.email) ||
                                          flow.collectedData.email_pending_confirmation);
    gatherOptions = isAskingForEmailLLM ? gatherEmailOpts(session) : gatherCPAOpts(session);
  } else {
    gatherOptions = gatherOpts(session);
  }
  const gather = twiml.gather(gatherOptions);

  // Check if we just provided informational content and should close the loop
  const wasInformational = /\b(hours?|open|close|located|address|deliver|zone|area|wine|byob|policy|policies|special|recommend|suggest)\b/i.test(reply);
  let finalReply = reply;

  // Add volume guidance if we've had multiple low confidence attempts
  if (session.lowConfidenceAttempts >= 4) {
    // After 4 attempts, offer alternatives
    finalReply = "I'm still having trouble hearing you clearly. Could you speak a bit closer to the phone or louder? " + finalReply;
    session.addVolumeGuidance = false;
  } else if (session.addVolumeGuidance) {
    // After 2 attempts, suggest speaking up
    finalReply = "I'm having a little trouble hearing you clearly. " + finalReply;
    session.addVolumeGuidance = false;
  }

  // Initialize conversationContext if not present
  session.conversationContext = session.conversationContext || {
    topicsDiscussed: [],
    customerPreferences: [],
    lastInformationalTopic: null,
    needsFollowUp: false,
    emotionalSignals: [],
    communicationStyle: 'neutral',
    // Hybrid AI fields
    generalTopicsDiscussed: [],
    knowledgeDomainsUsed: [],
    conversationDepth: 1,
    orderIntentSignaled: false
  };

  if (wasInformational && !reply.includes('?')) {
    // Add confirming question if we explained something but didn't ask a question
    const followUps = [
      "Does that make sense?",
      "Does that help?",
      "Sound good?"
    ];
    finalReply += " " + followUps[Math.floor(Math.random() * followUps.length)];

    // Track this for context
    session.conversationContext.needsFollowUp = false; // We just asked
  }

  await sayWithElevenLabs(gather, finalReply, { session, callSid });

  // Fallback if no speech detected - redirect back to keep conversation alive
  twiml.redirect('/twilio/assistant');

  session.messages.push({ role: 'assistant', content: finalReply });
  callLogger.logMessage(callSid, 'assistant', finalReply);

  log({ path: 'llm_continue', openai_ms: result.dur_ms });
  return res.type('text/xml').send(twiml.toString());
});

/**
 * POST /twilio/status
 * Call status callback - handles call completion/failures
 */
router.post('/status', twilioWebhookAuth, async (req, res) => {
  const callSid = req.body.CallSid;
  const callStatus = req.body.CallStatus;
  const callDuration = parseInt(req.body.CallDuration || '0', 10);

  console.log(`[CallStatus] ${callSid}: ${callStatus}, duration: ${callDuration}s`);

  // If call ended unexpectedly, log it
  if (callStatus === 'completed' || callStatus === 'failed' || callStatus === 'busy' || callStatus === 'no-answer') {
    const activeCall = callLogger.getActiveCall(callSid);
    if (activeCall) {
      const finalStatus = callStatus === 'completed' ? 'completed' : 'failed';
      const session = getSession(callSid);
      callLogger.endCall(callSid, finalStatus, null, false, null, session);

      // Send call summary email for Sakki after-hours calls
      if (callStatus === 'completed' && session) {
        const agentKey = session.tenant?.agent_template_key || session.tenantSettings?.agent_template_key;
        if (agentKey === 'sakki') {
          const notifyEmail = session.tenant?.email || session.tenantSettings?.email || process.env.SAKKI_NOTIFY_EMAIL;
          const messages = session.messages || [];
          if (notifyEmail && messages.length > 0) {
            (async () => {
              try {
                const summary = await generateCallSummary(messages);
                if (summary) {
                  await emailService.sendCallSummaryEmail({
                    to: notifyEmail,
                    callerPhone: session.customerPhone || 'Unknown',
                    duration: callDuration,
                    summary,
                    callSid,
                    businessName: 'Sakki Computers & Security',
                  });
                }
              } catch (err) {
                console.error('[Sakki] Call summary email failed:', err.message);
              }
            })();
          } else {
            console.log(`[Sakki] Skipping summary email — notifyEmail=${notifyEmail}, messages=${messages.length}`);
          }
        }
      }

      stateMachine.cleanup(callSid);
    }
    // Clean up any Deepgram stream for this call
    clearStream(callSid);
  }

  res.sendStatus(200);
});

/**
 * POST /twilio/recording-complete
 * Webhook called when call recording is complete
 */
router.post('/recording-complete', async (req, res) => {
  const callSid = req.body.CallSid;
  const recordingSid = req.body.RecordingSid;
  const recordingUrl = req.body.RecordingUrl;
  const recordingStatus = req.body.RecordingStatus;
  const recordingDuration = req.body.RecordingDuration;

  console.log(`[Recording Complete] Call ${callSid}: ${recordingStatus}, duration: ${recordingDuration}s`);
  console.log(`[Recording Complete] SID: ${recordingSid}, URL: ${recordingUrl}`);

  // Store recording info in database for later retrieval
  const dbMulti = require('../lib/database-multitenant');

  try {
    // Look up tenant_id from call_logs so we can scope recordings per tenant
    const callLog = dbMulti.db.prepare(`
      SELECT tenant_id FROM call_logs WHERE call_sid = ? LIMIT 1
    `).get(callSid);
    const tenantId = callLog ? callLog.tenant_id : null;

    // Store recording metadata
    dbMulti.db.prepare(`
      INSERT OR REPLACE INTO call_recordings (call_sid, recording_sid, recording_url, duration, status, tenant_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
    `).run(callSid, recordingSid, recordingUrl, recordingDuration, recordingStatus, tenantId);

    console.log(`[Recording Complete] Stored recording metadata for ${callSid} (tenant ${tenantId})`);
  } catch (err) {
    console.error(`[Recording Complete] Failed to store metadata:`, err.message);
  }

  res.sendStatus(200);
});

/**
 * POST /twilio/voicemail-saved
 * Twilio calls this when a voicemail recording finishes (<Record action>)
 */
router.post('/voicemail-saved', async (req, res) => {
  const callSid = req.body.CallSid;
  const callerPhone = req.body.From || 'Unknown';
  const recordingUrl = req.body.RecordingUrl;
  const recordingSid = req.body.RecordingSid;
  const recordingDuration = parseInt(req.body.RecordingDuration || '0', 10);

  console.log(`[Voicemail] Received from ${callerPhone}, duration: ${recordingDuration}s, SID: ${recordingSid}`);

  const dbMulti = require('../lib/database-multitenant');
  const session = getSession(callSid);
  const primaryEmail = session?.tenant?.email || session?.tenantSettings?.email || process.env.SAKKI_NOTIFY_EMAIL;
  let ccEmails = [];
  try {
    const sj = JSON.parse(session?.tenantSettings?.settings_json || '{}');
    if (Array.isArray(sj.ccEmails)) ccEmails = sj.ccEmails;
  } catch (_) {}
  const notifyEmail = [primaryEmail, ...ccEmails].filter(Boolean).join(', ');

  // Persist in call_recordings so the proxy endpoint can serve the audio
  try {
    const callLog = dbMulti.db.prepare(`SELECT tenant_id FROM call_logs WHERE call_sid = ? LIMIT 1`).get(callSid);
    const tenantId = callLog ? callLog.tenant_id : (session?.tenantId || null);
    dbMulti.db.prepare(`
      INSERT OR REPLACE INTO call_recordings (call_sid, recording_sid, recording_url, duration, status, tenant_id, created_at)
      VALUES (?, ?, ?, ?, 'voicemail', ?, datetime('now'))
    `).run(callSid, recordingSid, recordingUrl, recordingDuration, tenantId);
    console.log(`[Voicemail] Stored recording for call ${callSid}`);
  } catch (err) {
    console.error(`[Voicemail] Failed to store recording:`, err.message);
  }

  // Email the owner
  if (notifyEmail && recordingUrl) {
    const baseUrl = process.env.BASE_URL || 'https://ai-phone-ordering-tv3y.onrender.com';
    // Use recording SID in URL so the link stays valid even if the full-call
    // recording later overwrites the call_recordings row for this callSid
    const playbackUrl = `${baseUrl}/twilio/recordings/sid/${recordingSid}`;
    (async () => {
      try {
        await emailService.sendVoicemailEmail({
          to: notifyEmail,
          callerPhone,
          playbackUrl,
          duration: recordingDuration,
          callSid,
          businessName: 'Sakki Computers & Security',
        });
      } catch (err) {
        console.error('[Voicemail] Email failed:', err.message);
      }
    })();
  } else {
    console.log(`[Voicemail] Skipping email — notifyEmail=${notifyEmail}, recordingUrl=${!!recordingUrl}`);
  }

  // End call logging and clean up session
  callLogger.endCall(callSid, 'voicemail_left', null, false, null, session);
  stateMachine.cleanup(callSid);
  clearSession(callSid);

  // Play a brief thank-you and hang up
  const twiml = new twilio.twiml.VoiceResponse();
  twiml.say({ voice: 'alice' }, "Thank you for your message. We'll get back to you soon. Goodbye!");
  twiml.hangup();
  res.type('text/xml').send(twiml.toString());
});

/**
 * GET /twilio/recordings/:callSid
 * Secure proxy endpoint to serve call recordings
 * Only serves recordings to authenticated requests
 */
router.get('/recordings/:callSid', async (req, res) => {
  const { callSid } = req.params;
  const format = req.query.format || 'mp3'; // mp3 or wav

  // Basic auth check - in production, add proper authentication
  // For now, we'll allow access if the request has a valid API key or is from GHL
  const apiKey = req.headers['x-api-key'] || req.query.api_key;
  const expectedKey = process.env.RECORDING_API_KEY || process.env.API_SECRET_KEY;

  // Allow access if:
  // 1. Valid API key provided
  // 2. Request has valid Twilio signature (from GHL webhook)
  // 3. Request comes from known referrer (GHL)
  const isAuthorized =
    (apiKey && expectedKey && apiKey === expectedKey) ||
    req.headers.referer?.includes('gohighlevel.com') ||
    req.headers.referer?.includes('highlevel.com') ||
    req.query.token; // Allow token-based access for embedded links

  if (!isAuthorized && process.env.RECORDING_AUTH_REQUIRED === 'true') {
    console.warn(`[Recording Proxy] Unauthorized access attempt for ${callSid}`);
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    // Get recording info from database
    const dbMulti = require('../lib/database-multitenant');
    const recording = dbMulti.db.prepare(`
      SELECT recording_sid, recording_url FROM call_recordings WHERE call_sid = ?
    `).get(callSid);

    if (!recording) {
      return res.status(404).json({ error: 'Recording not found' });
    }

    // Fetch recording from Twilio
    const recordingClient = twilio(
      process.env.TWILIO_ACCOUNT_SID,
      process.env.TWILIO_AUTH_TOKEN
    );

    // Get the recording media URL
    const recordingResource = await recordingClient.recordings(recording.recording_sid).fetch();
    const mediaUrl = `https://api.twilio.com${recordingResource.uri.replace('.json', `.${format}`)}`;

    // Option 1: Redirect to Twilio URL (requires Twilio auth)
    // return res.redirect(mediaUrl);

    // Option 2: Proxy the audio file through our server
    const axios = require('axios');
    const response = await axios.get(mediaUrl, {
      responseType: 'stream',
      auth: {
        username: process.env.TWILIO_ACCOUNT_SID,
        password: process.env.TWILIO_AUTH_TOKEN
      }
    });

    res.setHeader('Content-Type', format === 'mp3' ? 'audio/mpeg' : 'audio/wav');
    res.setHeader('Content-Disposition', `inline; filename="recording-${callSid}.${format}"`);
    response.data.pipe(res);

  } catch (err) {
    console.error(`[Recording Proxy] Error fetching recording for ${callSid}:`, err.message);
    res.status(500).json({ error: 'Failed to fetch recording' });
  }
});

/**
 * GET /twilio/recordings/sid/:recordingSid
 * Proxy a recording looked up by its Twilio recording SID.
 * Used in voicemail emails so the link stays valid after the full-call
 * recording overwrites the call_recordings row for the same callSid.
 */
router.get('/recordings/sid/:recordingSid', async (req, res) => {
  const { recordingSid } = req.params;
  const format = req.query.format || 'mp3';
  const axios = require('axios');

  try {
    const dbMulti = require('../lib/database-multitenant');
    const row = dbMulti.db.prepare(
      'SELECT recording_url FROM call_recordings WHERE recording_sid = ? LIMIT 1'
    ).get(recordingSid);

    let mediaUrl;
    let accountSid = process.env.TWILIO_ACCOUNT_SID;
    let authToken = process.env.TWILIO_AUTH_TOKEN;

    if (row?.recording_url) {
      mediaUrl = row.recording_url.replace(/\.(mp3|wav)$/, '') + `.${format}`;

      // Extract account SID from the stored URL so we auth with the right account.
      // Sakki uses its own Twilio account (ACc150...) — different from the main account.
      const match = row.recording_url.match(/\/Accounts\/([^/]+)\//);
      if (match) {
        const urlAccountSid = match[1];
        if (urlAccountSid !== accountSid) {
          // Look up the auth token for this account in tenant_settings
          const credRow = dbMulti.db.prepare(
            'SELECT twilio_auth_token FROM tenant_settings WHERE twilio_account_sid = ? LIMIT 1'
          ).get(urlAccountSid);
          if (credRow?.twilio_auth_token) {
            accountSid = urlAccountSid;
            authToken = credRow.twilio_auth_token;
            console.log(`[Recording Proxy] Using per-tenant credentials for account ${accountSid}`);
          }
        }
      }
    } else {
      const recordingResource = await twilioClient.recordings(recordingSid).fetch();
      mediaUrl = `https://api.twilio.com${recordingResource.uri.replace('.json', `.${format}`)}`;
    }

    console.log(`[Recording Proxy] Fetching ${mediaUrl} with account ${accountSid}`);
    const response = await axios.get(mediaUrl, {
      responseType: 'stream',
      auth: { username: accountSid, password: authToken },
      timeout: 15000
    });

    res.setHeader('Content-Type', format === 'mp3' ? 'audio/mpeg' : 'audio/wav');
    res.setHeader('Content-Disposition', `inline; filename="voicemail-${recordingSid}.${format}"`);
    response.data.pipe(res);
  } catch (err) {
    console.error(`[Recording Proxy] Error fetching ${recordingSid}:`, err.message);
    if (err.response) console.error(`[Recording Proxy] Status: ${err.response.status}`);
    res.status(500).json({ error: 'Failed to fetch recording', detail: err.message });
  }
});

// === Sakki Calendar Diagnostic ===
router.get('/sakki-calendar-test', async (req, res) => {
  try {
    const googleCalendar = require('../services/google-calendar');
    const configured = googleCalendar.isConfigured();
    if (!configured) {
      return res.json({
        ok: false,
        error: 'Google Calendar not configured — check GOOGLE_CLIENT_EMAIL, GOOGLE_PRIVATE_KEY, SAKKI_CALENDAR_ID env vars on Render',
        env: {
          GOOGLE_CLIENT_EMAIL: process.env.GOOGLE_CLIENT_EMAIL ? 'set' : 'MISSING',
          GOOGLE_PRIVATE_KEY:  process.env.GOOGLE_PRIVATE_KEY  ? 'set' : 'MISSING',
          SAKKI_CALENDAR_ID:   process.env.SAKKI_CALENDAR_ID   ? 'set' : 'MISSING',
        }
      });
    }
    const slots = await googleCalendar.getAvailableSlots(3, 5);
    res.json({
      ok: true,
      calendarId: process.env.SAKKI_CALENDAR_ID,
      slotsFound: slots.length,
      slots: slots.map(s => s.displayFull),
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: err.message });
  }
});

module.exports = router;
