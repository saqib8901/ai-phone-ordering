// src/routes/voice.js
const express = require('express');
const twilio = require('twilio');
const router = express.Router();

const { getSession, clearSession } = require('../lib/session');
const { gatherOpts, saySSML, sayWithElevenLabs } = require('../lib/twilio');
const { detectLanguageKey, mentionsLanguageWords, isLanguageQuestion, getLanguage, LANGUAGE_OPTIONS } = require('../lib/language');
const { H, pick, composeReply, confirmLine, repairLine, getEtaText, suggestUpsell, userSaidDone, isFollowUpQuestion } = require('../lib/hospitality');
const { fastRoute, nextMissingSlot } = require('../lib/router');
const { getCompletion, parseResponse, isConfigured: isOpenAIConfigured } = require('../services/openai');
const { createOrder, formatMoney } = require('../services/square');
const { computeOrderTotalCents } = require('../lib/pricing');
const { rememberCustomer, maybeReturningGreeting } = require('../lib/customers');
const { getCategories, needsSize } = require('../lib/menu');
const callLogger = require('../services/call-logger');
const { stateMachine, STATES } = require('../lib/call-state-machine');
const { shouldEscalate, escalateCall, detectManualEscalation } = require('../lib/escalation');

// NEW: Import enhanced backend systems
const { ConversationStateMachine } = require('../lib/conversation-state');
const { getCachedResponse, setCachedResponse } = require('../lib/response-cache');
const { openaiBreaker, elevenLabsBreaker } = require('../lib/circuit-breaker');
const { MetricsCollector } = require('../lib/metrics');
const { OrderModificationHandler } = require('../lib/order-modification');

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
  callLogger.endCall(callSid, 'completed', session.order, false, null);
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
 * POST /twilio/voice
 * Entry point for incoming calls
 */
router.post('/voice', twilioWebhookAuth, async (req, res) => {
  const callSid = req.body.CallSid;
  const customerPhone = req.body.From;
  const session = getSession(callSid);

  // Initialize call tracking
  callLogger.startCall(callSid, customerPhone);
  stateMachine.initialize(callSid, false);

  const twiml = new twilio.twiml.VoiceResponse();
  const gather = twiml.gather(gatherOpts(session));

  const greeting = `${pick(
    H.openers
  )} I can speak English, Spanish, and Chinese. What language would you like to use today?`;

  await sayWithElevenLabs(
    gather,
    greeting,
    { rate: '92%', session, callSid }
  );

  // Log initial greeting
  callLogger.logMessage(callSid, 'assistant', greeting);

  res.type('text/xml').send(twiml.toString());
});

/**
 * POST /twilio/assistant
 * Main conversation handler
 */
router.post('/assistant', twilioWebhookAuth, async (req, res) => {
  const T0 = Date.now();
  const callSid = req.body.CallSid;
  const speech = (req.body.SpeechResult || '').trim();
  const twiml = new twilio.twiml.VoiceResponse();
  const session = getSession(callSid);

  const log = (extra = {}) =>
    console.log(JSON.stringify({ callSid, latency_ms: Date.now() - T0, ...extra }));

  // No speech detected
  if (!speech) {
    session.clarificationAttempts = (session.clarificationAttempts || 0) + 1;
    callLogger.incrementClarification(callSid);

    const gather = twiml.gather(gatherOpts(session));

    let reply;
    if (session.clarificationAttempts === 1) {
      reply = "I didn't hear anything. Are you still there?";
    } else if (session.clarificationAttempts === 2) {
      reply = "Still can't hear you. Could you speak a bit louder?";
    } else {
      const need = nextMissingSlot(session.order);
      reply = need
        ? `Let me ask you this: ${need.prompt}`
        : "Let's try this - what would you like to order?";
    }

    await sayWithElevenLabs(gather, reply, { session, callSid });
    callLogger.logMessage(callSid, 'assistant', reply);
    log({ path: 'no_speech', attempts: session.clarificationAttempts });
    return res.type('text/xml').send(twiml.toString());
  }

  session.messages.push({ role: 'user', content: speech });

  // Log user message
  const sttConfidence = parseFloat(req.body.Confidence || '1.0');
  callLogger.logMessage(callSid, 'user', speech, sttConfidence);

  // Reset confusion counters on successful speech recognition
  session.lastUserInput = speech;

  // Check for manual escalation request
  if (detectManualEscalation(speech)) {
    await escalateCall(twiml, 'Customer requested human agent', { session, callSid });
    return res.type('text/xml').send(twiml.toString());
  }

  // Check if call should be escalated based on metrics
  const escalationCheck = shouldEscalate(callSid, session);
  if (escalationCheck.shouldEscalate) {
    await escalateCall(twiml, escalationCheck.reason, { session, callSid });
    return res.type('text/xml').send(twiml.toString());
  }

  // === Initial language selection ===
  if (!session.languageConfirmed) {
    const detected = detectLanguageKey(speech);

    if (detected && LANGUAGE_OPTIONS[detected]) {
      session.langKey = detected;
      session.languageConfirmed = true;

      const gather = twiml.gather(gatherOpts(session));

      let reply;
      if (detected === 'es') {
        reply = 'Perfecto, te ayudaré en español. ¿Qué te gustaría pedir hoy?';
      } else if (detected === 'zh') {
        reply = '太好了，我可以用中文帮你点餐。请问今天想点什么？';
      } else {
        const langName = getLanguage(detected).name;
        reply = `Perfect, I'll help you in ${langName}. What can I get started for you?`;
      }

      await sayWithElevenLabs(gather, reply, { rate: '92%', session, callSid });
      session.messages.push({ role: 'assistant', content: reply });

      log({ path: 'set_language', lang: detected });
      return res.type('text/xml').send(twiml.toString());
    } else {
      const gather = twiml.gather(gatherOpts(session));
      const reply = "Sorry, I didn't catch that. You can say English, Spanish, or Chinese.";
      await sayWithElevenLabs(gather, reply, { session, callSid });
      session.messages.push({ role: 'assistant', content: reply });

      log({ path: 'ask_language_again' });
      return res.type('text/xml').send(twiml.toString());
    }
  }

  // === Mid-call language switch ===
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
    session.messages.push({ role: 'assistant', content: switchReply });

    log({ path: 'switch_language', lang: maybeSwitch });
    return res.type('text/xml').send(twiml.toString());
  }

  // === Language question handler ===
  const { findMenuItem } = require('../lib/router');
  if (isLanguageQuestion(speech) || (mentionsLanguageWords(speech) && !findMenuItem(speech))) {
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
    session.messages.push({ role: 'assistant', content: reply });

    log({ path: 'language_question' });
    return res.type('text/xml').send(twiml.toString());
  }

  // === Fast router (English only) ===
  let quick = null;
  if (FAST_ROUTER_ENABLED && session.langKey === 'en') {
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
    const pending = nextMissingSlot(session.order);
    const callerIsDone = userSaidDone(speech);

    if (!pending && session.order.items.length > 0 && callerIsDone) {
      session.order.done = true;
      await finalizeOrderAndHangup({ twiml, session, callSid, pathLabel: 'fast', log });
      return res.type('text/xml').send(twiml.toString());
    } else {
      const ups = !pending ? suggestUpsell(session.order) : null;
      const lead = maybeReturningGreeting(session, quick.reply);
      const reply = composeReply({
        lead,
        ask: pending?.prompt || null,
        upsell: ups
      });

      const gather = twiml.gather(gatherOpts(session));
      await sayWithElevenLabs(gather, reply, { session, callSid });
      session.messages.push({ role: 'assistant', content: reply });

      log({ path: 'fast_continue' });
      return res.type('text/xml').send(twiml.toString());
    }
  }

  // === LLM path ===
  if (!isOpenAIConfigured()) {
    const need = nextMissingSlot(session.order);
    const fallbackReply = composeReply({
      lead: pick(H.acks),
      ask: need ? need.prompt : suggestUpsell(session.order) || 'What else can I add?'
    });

    const gather = twiml.gather(gatherOpts(session));
    await sayWithElevenLabs(gather, fallbackReply, { session, callSid });
    session.messages.push({ role: 'assistant', content: fallbackReply });

    log({ path: 'router_only' });
    return res.type('text/xml').send(twiml.toString());
  }

  const langName = getLanguage(session.langKey).name;

  const result = await getCompletion({
    langName,
    menuCategories: getCategories(),
    order: session.order,
    conversationHistory: session.messages
  });

  if (result?.timeout) {
    const gather = twiml.gather(gatherOpts(session));
    const hedge = repairLine();
    await sayWithElevenLabs(gather, hedge, { session, callSid });
    session.messages.push({ role: 'assistant', content: hedge });

    log({ path: 'llm_timeout_hedge' });
    return res.type('text/xml').send(twiml.toString());
  }

  if (result?.error) {
    const status = result.error?.response?.status;
    if (status === 429) {
      const need = nextMissingSlot(session.order);
      const fallbackReply = composeReply({
        lead: "I'm a bit busy, but let's keep going.",
        ask: need ? need.prompt : suggestUpsell(session.order) || 'What else can I add?'
      });

      const gather = twiml.gather(gatherOpts(session));
      await sayWithElevenLabs(gather, fallbackReply, { session, callSid });
      session.messages.push({ role: 'assistant', content: fallbackReply });

      log({ path: 'error_openai_429_backoff' });
      return res.type('text/xml').send(twiml.toString());
    }

    // IMPROVED: Don't give up - fall back to manual assistance
    session.confusionCount = (session.confusionCount || 0) + 1;
    callLogger.incrementConfusion(callSid);

    const gather = twiml.gather(gatherOpts(session));
    const need = nextMissingSlot(session.order);

    let fallbackReply;
    if (session.confusionCount === 1) {
      fallbackReply = "I didn't quite catch that. Could you say that again for me?";
    } else if (session.confusionCount === 2) {
      fallbackReply = need
        ? `Let me help you step by step. ${need.prompt}`
        : "Let me help you. What would you like to order today?";
    } else {
      fallbackReply = need
        ? need.prompt
        : "No problem, we can figure this out together. What can I get started for you?";
    }

    await sayWithElevenLabs(gather, fallbackReply, { session, callSid });
    session.messages.push({ role: 'assistant', content: fallbackReply });
    callLogger.logMessage(callSid, 'assistant', fallbackReply);

    log({ path: 'error_openai_fallback', confusion_count: session.confusionCount });
    return res.type('text/xml').send(twiml.toString());
  }

  const { completion, dur_ms } = result;
  const parsed = parseResponse(completion);

  if (!parsed.success) {
    session.clarificationAttempts = (session.clarificationAttempts || 0) + 1;
    callLogger.incrementClarification(callSid);

    const gather = twiml.gather(gatherOpts(session));
    const need = nextMissingSlot(session.order);

    let fallback;
    if (session.clarificationAttempts === 1) {
      fallback = "Sorry, I didn't catch that clearly. Could you repeat that for me?";
    } else if (session.clarificationAttempts === 2) {
      fallback = need
        ? `Let me help you. ${need.prompt}`
        : "Let me help. What would you like to order?";
    } else {
      fallback = need
        ? need.prompt
        : "No worries! Let's start fresh. What can I get for you today?";
    }

    await sayWithElevenLabs(gather, fallback, { session, callSid });
    session.messages.push({ role: 'assistant', content: fallback });
    callLogger.logMessage(callSid, 'assistant', fallback);

    log({ path: 'llm_parse_error', error: parsed.error, attempts: session.clarificationAttempts });
    return res.type('text/xml').send(twiml.toString());
  }

  // Reset confusion counters on successful AI response
  session.confusionCount = 0;
  session.clarificationAttempts = 0;

  // Check if AI is repeating the same question
  const aiReply = parsed.data.reply || '';
  const normalizedReply = aiReply.toLowerCase().replace(/[?.,!]/g, '').trim();

  if (session.lastAIQuestion && normalizedReply.includes(session.lastAIQuestion)) {
    session.questionRepeatCount = (session.questionRepeatCount || 0) + 1;

    // If repeated 2+ times, force move forward
    if (session.questionRepeatCount >= 2) {
      console.log(`Question repeated ${session.questionRepeatCount} times, forcing progress`);

      // Use a default value and move on
      const need = nextMissingSlot(session.order);
      if (need && need.key === 'name' && !session.order.name) {
        session.order.name = 'Customer';
      } else if (need && need.key === 'phone' && !session.order.phone) {
        session.order.phone = 'pending';
      } else if (need && need.key === 'deliveryAddress' && !session.order.deliveryAddress) {
        session.order.deliveryAddress = 'pending';
      }

      session.questionRepeatCount = 0;
      session.lastAIQuestion = null;
    }
  } else {
    // New question, reset counter
    session.questionRepeatCount = 0;
    session.lastAIQuestion = normalizedReply.split(' ').slice(0, 5).join(' '); // Store first 5 words
  }

  const newOrder = parsed.data.order || session.order;
  const mergedItems = Array.isArray(newOrder.items)
    ? newOrder.items.map(i => ({
        name: (i.name || '').toLowerCase(),
        size: i.size ? i.size.toString().toLowerCase() : null,
        quantity: typeof i.quantity === 'number' ? Math.max(1, Math.min(i.quantity, 20)) : 1,
        notes: i.notes ? i.notes.toString() : null
      }))
    : session.order.items;

  session.order = {
    items: mergedItems,
    method: typeof newOrder.method === 'string' ? newOrder.method : session.order.method,
    name: typeof newOrder.name === 'string' ? newOrder.name : session.order.name,
    phone: typeof newOrder.phone === 'string' ? newOrder.phone : session.order.phone,
    deliveryAddress:
      typeof newOrder.deliveryAddress === 'string'
        ? newOrder.deliveryAddress
        : session.order.deliveryAddress,
    done: typeof newOrder.done === 'boolean' ? newOrder.done : session.order.done
  };

  let replyOut = parsed.data.reply || 'Got it. What else can I add?';
  const need = nextMissingSlot(session.order);
  if (!session.order.done && need) {
    replyOut = composeReply({ lead: parsed.data.reply, ask: need.prompt });
  }

  for (const it of session.order.items) {
    if (needsSize(it.name) && !it.size) {
      session.order.done = false;
      replyOut = composeReply({
        lead: replyOut,
        ask: `For the ${it.name}, small, medium, or large?`
      });
      break;
    }
  }

  if (isFollowUpQuestion(parsed.data.reply)) {
    session.order.done = false;
  }

  if (session.order.done && userSaidDone(speech) && !isFollowUpQuestion(parsed.data.reply)) {
    session.order.done = true;
    await finalizeOrderAndHangup({
      twiml,
      session,
      callSid,
      pathLabel: 'llm_done',
      log,
      openaiMs: dur_ms
    });
    return res.type('text/xml').send(twiml.toString());
  } else {
    const ups = suggestUpsell(session.order);
    const lead = maybeReturningGreeting(session, replyOut);
    const reply = composeReply({ lead, ask: null, upsell: ups });

    const gather = twiml.gather(gatherOpts(session));
    await sayWithElevenLabs(gather, reply, { session, callSid });
    session.messages.push({ role: 'assistant', content: reply });
    callLogger.logMessage(callSid, 'assistant', reply);

    log({ path: 'llm_continue', openai_ms: dur_ms });
    return res.type('text/xml').send(twiml.toString());
  }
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
      callLogger.endCall(callSid, finalStatus, null, false, null);
      stateMachine.cleanup(callSid);
    }
  }

  res.sendStatus(200);
});

module.exports = router;
