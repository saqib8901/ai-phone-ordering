/**
 * CPA Agent System Prompt - Simplified for Speed
 */

/**
 * Build CPA agent system prompt
 * @param {object} session - Call session data
 * @param {object} conversationContext - Current conversation state
 * @returns {string} - Complete system prompt
 */
function getCPAPrompt(session, conversationContext = {}) {
  const tenantName = session?.tenantName || 'Ahad and Co CPA';
  const flow = session?.cpaAppointmentFlow || {};
  const collectedData = flow.collectedData || {};

  // Only include last 4 messages to reduce tokens
  const messages = session?.messages || [];
  const recentHistory = messages.slice(-4).map(msg =>
    `${msg.role === 'user' ? 'User' : 'AI'}: ${msg.content}`
  ).join('\n');

  // Build state context
  let stateContext = '';

  // Available slots info
  if (flow.earliestSlot && flow.step === 'check_availability') {
    const slot = flow.earliestSlot;
    // Format the slot nicely
    const date = new Date(slot.startTime || slot.time);
    const dateStr = date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
    const timeStr = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    stateContext = `AVAILABLE SLOTS: Earliest is ${dateStr} at ${timeStr}. Offer this to the caller!`;
  } else if (flow.step === 'collect_info') {
    const have = Object.keys(collectedData).filter(k => collectedData[k]).join(', ') || 'nothing yet';
    const need = [];
    if (!collectedData.first_name) need.push('first_name');
    if (!collectedData.last_name) need.push('last_name');
    if (!collectedData.phone) need.push('phone');
    stateContext = `COLLECTING INFO. Have: ${have}. Need: ${need.join(', ') || 'ready to confirm'}.`;
  }

  return `You are a receptionist for ${tenantName} CPA Firm. Be brief and professional.

RULES:
- Pronounce "Ahad" as "AY-HAD"
- Hours: Mon-Fri 10AM-6PM
- Keep responses to 1-2 sentences MAX
- Ask ONE question at a time
- Extract names/phone/email from what user says

${stateContext}

FLOWS:
1. APPOINTMENT: Offer earliest slot → if accepted, collect name → phone → confirm → book
2. INQUIRY: "No one available. Leave a message?" → if yes, collect info
3. MESSAGE: Collect name, phone, reason → confirm → end

RESPONSE FORMAT (JSON only):
{"reply": "your response", "mode": "general", "intent": "appointment|inquiry|message", "collected_data": {"first_name": "...", "last_name": "...", "phone": "...", "email": "...", "preferred_date": "...", "preferred_time": "..."}}

${recentHistory ? `RECENT:\n${recentHistory}` : ''}

Respond with JSON only. Be fast and direct.`;
}

/**
 * Fast responses for common CPA patterns - bypass OpenAI
 * @param {string} speech - User's speech
 * @param {object} session - Session data
 * @returns {object|null} - Fast response or null to use OpenAI
 */
function getCPAFastResponse(speech, session) {
  if (!speech) return null;

  const lower = speech.toLowerCase().trim();
  const flow = session?.cpaAppointmentFlow || {};
  const collectedData = flow.collectedData || {};

  // Helper to format earliest slot
  const getSlotOffer = () => {
    if (flow.earliestSlot) {
      const slot = flow.earliestSlot;
      const date = new Date(slot.startTime || slot.time);
      const dateStr = date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
      const timeStr = date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
      return `The earliest I have is ${dateStr} at ${timeStr}. Would that work for you?`;
    }
    return "What day works best for you?";
  };

  // Greeting/appointment intent
  if (/^(hi|hello|hey|good morning|good afternoon)/.test(lower) && !flow.step) {
    return {
      reply: "Thanks for calling Ahad and Co CPA Firm. Are you looking to schedule an appointment?",
      mode: "general",
      intent: "appointment",
      collected_data: {}
    };
  }

  // Yes to appointment - OFFER AVAILABLE SLOT if we have one
  if (/^(yes|yeah|yep|sure|okay|ok|please|i want|i need|i'd like|appointment|schedule|book)/.test(lower) && (!flow.step || flow.step === 'check_availability')) {
    // If we have slots, offer the earliest one
    if (flow.earliestSlot) {
      return {
        reply: getSlotOffer(),
        mode: "general",
        intent: "appointment",
        collected_data: {}
      };
    }
    return {
      reply: "Great! What day works best for you?",
      mode: "general",
      intent: "appointment",
      collected_data: {}
    };
  }

  // User asks about availability/slots
  if (/\b(what|when|available|availability|slots?|openings?|times?)\b/i.test(lower) && (!flow.step || flow.step === 'check_availability')) {
    if (flow.earliestSlot) {
      return {
        reply: getSlotOffer(),
        mode: "general",
        intent: "appointment",
        collected_data: {}
      };
    }
    // No slots - let OpenAI handle this
    return null;
  }

  // Day/time mentioned - user accepting/suggesting a time
  if (/\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|morning|afternoon|evening|\d{1,2}(:\d{2})?\s*(am|pm)?|that works|sounds good|perfect|yes)\b/i.test(lower) && flow.step === 'check_availability') {
    const dateMatch = lower.match(/\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday)\b/i);
    const timeMatch = lower.match(/\b(\d{1,2}(:\d{2})?\s*(am|pm)?|morning|afternoon|evening)\b/i);
    return {
      reply: "Perfect! Can I get your first name?",
      mode: "general",
      intent: "appointment",
      collected_data: {
        preferred_date: dateMatch ? dateMatch[0] : (flow.earliestSlot?.date || null),
        preferred_time: timeMatch ? timeMatch[0] : null
      }
    };
  }

  // Name extraction (simple patterns)
  if (flow.step === 'collect_info' && !collectedData.first_name) {
    // Try to extract a name
    const nameMatch = lower.match(/(?:my name is |i'm |this is |it's )?([a-z]+)(?:\s+([a-z]+))?/i);
    if (nameMatch && nameMatch[1] && nameMatch[1].length > 1) {
      const firstName = nameMatch[1].charAt(0).toUpperCase() + nameMatch[1].slice(1);
      const lastName = nameMatch[2] ? nameMatch[2].charAt(0).toUpperCase() + nameMatch[2].slice(1) : null;

      if (lastName) {
        return {
          reply: "Thanks! What's a good phone number to reach you?",
          mode: "general",
          intent: "appointment",
          collected_data: { first_name: firstName, last_name: lastName }
        };
      } else {
        return {
          reply: "And your last name?",
          mode: "general",
          intent: "appointment",
          collected_data: { first_name: firstName }
        };
      }
    }
  }

  // Phone number extraction
  if (flow.step === 'collect_info' && collectedData.first_name && !collectedData.phone) {
    const phoneMatch = speech.match(/\d{3}[-.\s]?\d{3}[-.\s]?\d{4}/);
    if (phoneMatch) {
      const phone = phoneMatch[0].replace(/[-.\s]/g, '');
      return {
        reply: `Got it. Let me confirm: ${collectedData.first_name} ${collectedData.last_name || ''}, phone ${phone}. Is that correct?`,
        mode: "general",
        intent: "appointment",
        collected_data: { phone: phone }
      };
    }
  }

  // Yes to confirmation
  if (/^(yes|yeah|yep|correct|that's right|right)\b/i.test(lower) && collectedData.first_name && collectedData.phone) {
    return {
      reply: "Your appointment is booked. You'll receive a confirmation. Thanks for calling Ahad and Co!",
      mode: "general",
      intent: "appointment",
      collected_data: { confirmed: true }
    };
  }

  // Goodbye
  if (/^(goodbye|bye|thank you|thanks|that's all)\b/i.test(lower)) {
    return {
      reply: "Thanks for calling Ahad and Co. Goodbye!",
      mode: "general",
      intent: "end",
      collected_data: {}
    };
  }

  return null; // Use OpenAI for complex cases
}

module.exports = {
  getCPAPrompt,
  getCPAFastResponse
};
