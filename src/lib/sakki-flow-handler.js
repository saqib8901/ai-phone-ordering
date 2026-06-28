// src/lib/sakki-flow-handler.js
// Call flow handler for Sakki Computers & Security AI agent

const googleCalendar = require('../services/google-calendar');
const emailService = require('../services/email');
const dbMulti = require('./database-multitenant');
const { sayWithElevenLabs, gatherCPAOpts } = require('./twilio');
const { normalizeEmail } = require('./cpa-flow-handler');

const TRANSFER_PHONE = process.env.SAKKI_TRANSFER_PHONE || '+19293786762';

function isSakkiAgent(session) {
  const key = session.tenant?.agent_template_key ||
               session.tenantSettings?.agent_template_key;
  return key === 'sakki';
}

function initializeSakkiFlow(session) {
  if (!session.sakkiFlow) {
    session.sakkiFlow = {
      step: 'initial',
      intent: null,
      collectedData: {},
      availableSlots: [],
      slotsLoaded: false,
      confirmedSlot: null,
    };
  }
}

// Lazy-load Google Calendar slots into session
async function checkSakkiCalendar(session) {
  if (session.sakkiFlow.slotsLoaded) return;
  try {
    console.log('[Sakki] Loading Google Calendar availability...');
    const slots = await googleCalendar.getAvailableSlots(4, 5);
    session.sakkiFlow.availableSlots = slots;
    session.sakkiFlow.slotsLoaded = true;
    console.log(`[Sakki] Loaded ${slots.length} available slots`);
  } catch (err) {
    console.error('[Sakki] Calendar load error:', err.message);
    session.sakkiFlow.availableSlots = [];
    session.sakkiFlow.slotsLoaded = true; // Mark loaded so we don't retry every turn
  }
}

// Merge AI-returned collected_data into session.sakkiFlow.collectedData
// Only updates fields that are non-null and non-empty in the AI response
function mergeCollectedData(session, newData) {
  if (!newData) return;
  const target = session.sakkiFlow.collectedData;
  for (let [key, value] of Object.entries(newData)) {
    if (value !== null && value !== undefined && value !== '') {
      if (key === 'email' && typeof value === 'string') {
        value = normalizeEmail(value) || value;
      }
      target[key] = value;
    }
  }
}

// Check if all required fields are collected for the current intent
function isReadyToBook(session) {
  const { intent, collectedData: d } = session.sakkiFlow;
  if (!intent || !['it_services', 'mobile_repair'].includes(intent)) return false;
  const base = d.first_name && d.last_name && d.phone && d.email && d.preferred_slot;
  if (intent === 'mobile_repair') return base && d.problem_description;
  return base;
}

// Book the appointment in Google Calendar and save to DB
async function bookSakkiAppointment(session, callSid) {
  const { intent, collectedData: d, availableSlots } = session.sakkiFlow;

  // Find the matching slot object
  const matchedSlot = availableSlots.find(s => s.startTime === d.preferred_slot) ||
                      availableSlots[0]; // fallback to first if stored ISO differs slightly

  if (!matchedSlot) {
    console.error('[Sakki] Cannot book — no matching slot found');
    return false;
  }

  const customerName = `${d.first_name} ${d.last_name}`.trim();
  const serviceLabel = intent === 'mobile_repair' ? 'Mobile/Phone Repair' : 'IT & Computer Services';
  const summary = `${serviceLabel} — ${customerName}`;
  const description = [
    `Customer: ${customerName}`,
    `Phone: ${d.phone}`,
    `Email: ${d.email || 'not provided'}`,
    d.problem_description ? `Issue: ${d.problem_description}` : null,
    `Booked via: AI Phone Agent`,
    `Call SID: ${callSid}`,
  ].filter(Boolean).join('\n');

  let gcalEvent = null;
  try {
    if (googleCalendar.isConfigured()) {
      gcalEvent = await googleCalendar.createAppointment({
        summary,
        description,
        startTime: matchedSlot.startTime,
        endTime: matchedSlot.endTime,
        attendeeEmail: d.email || null,
      });
      console.log(`[Sakki] Google Calendar event created: ${gcalEvent.id}`);
    } else {
      console.warn('[Sakki] Google Calendar not configured — skipping event creation');
    }
  } catch (err) {
    console.error('[Sakki] Google Calendar booking error:', err.message);
    // Continue — still save to local DB and send email
  }

  // Save to local DB
  try {
    const tenantId = session.tenantId;
    if (tenantId && dbMulti.createAppointmentRequest) {
      dbMulti.createAppointmentRequest({
        tenantId,
        callSid,
        patientName: customerName,
        patientPhone: d.phone,
        serviceType: serviceLabel,
        preferredDate: matchedSlot.displayDate,
        preferredTime: matchedSlot.displayTime,
        isEmergency: false,
        isNewPatient: true,
        additionalNotes: d.problem_description || '',
      });
    }
  } catch (err) {
    console.error('[Sakki] DB save error:', err.message);
  }

  // Send email notification
  try {
    const notifEmail = getNotificationEmail(session);
    const bizName = session.tenantSettings?.business_name ||
                    session.tenant?.business_name ||
                    'Sakki Computers & Security';
    if (emailService.isConfigured() && notifEmail) {
      await emailService.sendAppointmentNotification({
        to: notifEmail,
        patientName: customerName,
        patientPhone: d.phone,
        serviceType: serviceLabel,
        preferredDate: matchedSlot.displayDate,
        preferredTime: matchedSlot.displayTime,
        businessName: bizName,
        additionalNotes: [
          d.problem_description ? `Issue: ${d.problem_description}` : '',
          d.email ? `Email: ${d.email}` : '',
          gcalEvent ? `Calendar: Event created (${gcalEvent.id})` : 'Calendar: Not configured',
        ].filter(Boolean).join('\n'),
      });
    }
  } catch (err) {
    console.error('[Sakki] Email notification error:', err.message);
  }

  session.sakkiFlow.step = 'booked';
  return true;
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

// Transfer the call to the Sakki team
function doTransfer(twiml, reason) {
  console.log(`[Sakki] Transferring call — reason: ${reason}`);
  twiml.dial({ callerId: process.env.TWILIO_PHONE_NUMBER || TRANSFER_PHONE }, TRANSFER_PHONE);
}

// Main handler — called from voice.js after OpenAI returns a parsed Sakki response.
// Returns true if call is handled (transfer or hang up). Returns false to continue regular flow.
async function handleSakkiCall(twiml, session, callSid, aiResponse) {
  if (!aiResponse) return false;

  const { reply, intent, collected_data } = aiResponse;
  const flow = session.sakkiFlow;

  // Update intent from AI response
  if (intent && intent !== 'general_inquiry') {
    flow.intent = intent;
  }

  // Merge any newly collected data
  mergeCollectedData(session, collected_data);

  // Lazy-load slots when appointment flow kicks in
  if (['it_services', 'mobile_repair'].includes(flow.intent) && !flow.slotsLoaded) {
    await checkSakkiCalendar(session);
  }

  // --- TRANSFER FLOWS ---
  if (flow.intent === 'sales' || flow.intent === 'cctv') {
    await sayWithElevenLabs(twiml, reply, { session, callSid });
    doTransfer(twiml, flow.intent);
    session.messages.push({ role: 'assistant', content: reply });
    console.log(`[Sakki] ${flow.intent} transfer initiated`);
    return true;
  }

  if (flow.intent === 'operator') {
    if (googleCalendar.isWithinBusinessHours()) {
      await sayWithElevenLabs(twiml, reply, { session, callSid });
      doTransfer(twiml, 'operator_request');
      session.messages.push({ role: 'assistant', content: reply });
      return true;
    }
    // After hours — fall through; AI reply already contains the after-hours message
  }

  // --- APPOINTMENT BOOKING FLOW ---
  if (['it_services', 'mobile_repair'].includes(flow.intent)) {
    // Update step based on what's collected so far (BEFORE checking confirmation)
    updateStep(session);

    // Only book when:
    // 1. AI just returned confirmed: true in THIS turn (not historical)
    // 2. We've reached the confirmation step (AI read back all info)
    // 3. All required fields are present
    if (collected_data?.confirmed === true && flow.step === 'confirmation' && isReadyToBook(session)) {
      flow.step = 'booked';
      const booked = await bookSakkiAppointment(session, callSid);

      if (booked) {
        const confirmReply = reply || `You're all set! Your appointment has been booked. We'll see you then — thanks for calling Sakki Computers and Security!`;
        await sayWithElevenLabs(twiml, confirmReply, { session, callSid });
        twiml.hangup();
        session.messages.push({ role: 'assistant', content: confirmReply });
        return true;
      }
    }
  }

  // Not done yet — return false, let voice.js handle the standard reply+gather
  return false;
}

// Advance the flow step based on what data has been collected
function updateStep(session) {
  const { collectedData: d, availableSlots, intent } = session.sakkiFlow;

  const needsProblem = intent === 'mobile_repair' && !d.problem_description;
  const hasSlot = !!d.preferred_slot;
  const hasName = d.first_name && d.last_name;
  const hasContact = d.phone && d.email;
  const allComplete = hasSlot && hasName && hasContact && !needsProblem;

  if (needsProblem) {
    session.sakkiFlow.step = 'info_collection';
  } else if (!hasSlot && availableSlots.length > 0) {
    session.sakkiFlow.step = 'slot_selection';
  } else if (!hasName || !hasContact) {
    session.sakkiFlow.step = 'info_collection';
  } else if (allComplete) {
    session.sakkiFlow.step = 'confirmation';
  }
}

module.exports = {
  isSakkiAgent,
  initializeSakkiFlow,
  checkSakkiCalendar,
  handleSakkiCall,
};
