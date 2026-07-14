// src/lib/sakki-flow-handler.js
// Simplified handler for Sakki Computers & Security — transfers only, no booking

const { sayWithElevenLabs } = require('./twilio');
const { isWithinBusinessHours } = require('../services/google-calendar');

const TRANSFER_PHONE = process.env.SAKKI_TRANSFER_PHONE || '+19293786762';

function isSakkiAgent(session) {
  const key = session.tenant?.agent_template_key ||
               session.tenantSettings?.agent_template_key;
  return key === 'sakki';
}

function doTransfer(twiml, reason) {
  console.log(`[Sakki] Transferring call — reason: ${reason}`);
  twiml.dial({ callerId: process.env.TWILIO_PHONE_NUMBER || TRANSFER_PHONE }, TRANSFER_PHONE);
}

// Called from voice.js after OpenAI returns a Sakki response.
// Returns true if the call is fully handled (transfer/hangup). Returns false to continue the gather loop.
async function handleSakkiCall(twiml, session, callSid, aiResponse) {
  if (!aiResponse) return false;

  const { reply, intent } = aiResponse;

  // Sales or CCTV — only transfer during business hours
  if ((intent === 'sales' || intent === 'cctv') && isWithinBusinessHours()) {
    await sayWithElevenLabs(twiml, reply, { session, callSid });
    doTransfer(twiml, intent);
    session.messages.push({ role: 'assistant', content: reply });
    console.log(`[Sakki] ${intent} transfer initiated`);
    return true;
  }

  // Operator — only transfer during business hours; after hours the AI offers voicemail
  if (intent === 'operator' && isWithinBusinessHours()) {
    await sayWithElevenLabs(twiml, reply, { session, callSid });
    doTransfer(twiml, 'operator_request');
    session.messages.push({ role: 'assistant', content: reply });
    return true;
  }

  // Voicemail — caller agreed to leave a message; start recording
  if (intent === 'voicemail') {
    await sayWithElevenLabs(twiml, reply, { session, callSid });
    twiml.record({
      maxLength: 120,
      playBeep: true,
      action: '/twilio/voicemail-saved',
      method: 'POST',
    });
    session.messages.push({ role: 'assistant', content: reply });
    console.log(`[Sakki] Voicemail recording started for call ${callSid}`);
    return true;
  }

  return false;
}

module.exports = { isSakkiAgent, handleSakkiCall };
