// src/lib/sakki-flow-handler.js
// After-hours message handler for Sakki Computers & Security

const emailService = require('../services/email');
const { sayWithElevenLabs, gatherCPAOpts } = require('./twilio');

const BUSINESS_NAME = 'Sakki Computers & Security';

function isSakkiAgent(session) {
  const key = session.tenant?.agent_template_key ||
               session.tenantSettings?.agent_template_key;
  return key === 'sakki';
}

function initializeSakkiFlow(session) {
  if (!session.sakkiFlow) {
    session.sakkiFlow = {
      step: 'initial',
      collectedData: {},
    };
  }
}

function mergeCollectedData(session, newData) {
  if (!newData) return;
  const target = session.sakkiFlow.collectedData;
  for (const [key, value] of Object.entries(newData)) {
    if (value !== null && value !== undefined && value !== '') {
      target[key] = value;
    }
  }
}

function getNotificationEmail(session) {
  try {
    const sj = session.tenantSettings?.settings_json;
    if (sj) {
      const parsed = typeof sj === 'string' ? JSON.parse(sj) : sj;
      return parsed.notificationEmail || null;
    }
  } catch (_) {}
  return null;
}

async function sendAfterHoursEmail(session, callSid) {
  const { collectedData: d } = session.sakkiFlow;
  const callerPhone = session.callerPhone || 'Unknown';
  const notifEmail = getNotificationEmail(session);

  if (!emailService.isConfigured() || !notifEmail) {
    console.warn('[Sakki] Email not configured or no notification email — skipping');
    return false;
  }

  try {
    await emailService.sendAfterHoursMessage({
      to: notifEmail,
      callerPhone,
      callerName: d.caller_name || 'Unknown',
      message: d.message || '(no message left)',
      businessName: BUSINESS_NAME,
      callSid,
    });
    console.log(`[Sakki] After-hours message emailed to ${notifEmail}`);
    return true;
  } catch (err) {
    console.error('[Sakki] Failed to send after-hours email:', err.message);
    return false;
  }
}

async function handleSakkiCall(twiml, session, callSid, aiResponse) {
  if (!aiResponse) return false;

  const { reply, collected_data } = aiResponse;
  mergeCollectedData(session, collected_data);

  if (collected_data?.ready_to_submit === true) {
    await sendAfterHoursEmail(session, callSid);

    const finalReply = reply ||
      `Your message has been passed along to the Sakki team. We'll get back to you during business hours. Have a great night!`;
    await sayWithElevenLabs(twiml, finalReply, { session, callSid });
    twiml.hangup();
    session.messages.push({ role: 'assistant', content: finalReply });
    return true;
  }

  return false;
}

module.exports = {
  isSakkiAgent,
  initializeSakkiFlow,
  handleSakkiCall,
};
