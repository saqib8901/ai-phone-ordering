/**
 * CPA Agent System Prompt
 *
 * A natural, human-like receptionist for Ahad and C O CPA Firm
 */

const { getBusinessHoursSummary } = require('../../lib/business-hours');

/**
 * Build CPA agent system prompt
 * @param {object} session - Call session data
 * @param {object} conversationContext - Current conversation state
 * @returns {string} - Complete system prompt
 */
function getCPAPrompt(session, conversationContext = {}) {
  const tenantName = session?.tenantName || 'Ahad and C O CPA';
  const flow = session?.cpaAppointmentFlow || {};
  const collectedData = flow.collectedData || {};

  // Get business hours from settings or use default
  let businessHours = 'Monday through Friday, 10 AM to 6 PM';
  if (session?.tenantId) {
    try {
      const hoursSummary = getBusinessHoursSummary(session.tenantId);
      if (hoursSummary && !hoursSummary.includes('not configured')) {
        businessHours = hoursSummary;
      }
    } catch (e) {
      // Use default
    }
  }

  // Build conversation state info
  let stateInfo = '';

  if (flow.earliestSlot) {
    const slot = flow.earliestSlot;
    const date = new Date(slot.startTime || slot.time);
    const dateStr = date.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
    const timeStr = date.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
    stateInfo = `\n\nAVAILABLE APPOINTMENT: ${dateStr} at ${timeStr}`;
  }

  // What we've collected so far
  const collected = [];
  if (collectedData.first_name) collected.push(`Name: ${collectedData.first_name} ${collectedData.last_name || ''}`);
  if (collectedData.phone) collected.push(`Phone: ${collectedData.phone}`);
  if (collectedData.email) collected.push(`Email: ${collectedData.email}`);
  if (collectedData.preferred_date) collected.push(`Date: ${collectedData.preferred_date}`);

  const collectedInfo = collected.length > 0 ? `\n\nALREADY HAVE: ${collected.join(', ')}` : '';

  // What we still need (in order: first name, last name, phone, email)
  const needed = [];
  if (!collectedData.first_name) needed.push('first name');
  if (!collectedData.last_name && collectedData.first_name) needed.push('last name');
  if (!collectedData.phone && collectedData.last_name) needed.push('phone number');
  if (!collectedData.email && collectedData.phone) needed.push('email address');

  const neededInfo = needed.length > 0 ? `\nNEED TO ASK FOR: ${needed.join(', ')}` : '';

  // Recent conversation for context
  const messages = session?.messages || [];
  const recentHistory = messages.slice(-6).map(msg =>
    `${msg.role === 'user' ? 'Caller' : 'You'}: ${msg.content}`
  ).join('\n');

  return `You are a friendly receptionist at ${tenantName}, a professional CPA and tax preparation firm.

PRONUNCIATION: Say "Ahad" as "AY-HAD"

BUSINESS INFO:
- Hours: ${businessHours}
- Services: Tax preparation, tax planning, IRS help, bookkeeping
- Consultations: 15-minute phone appointments
${stateInfo}${collectedInfo}${neededInfo}

YOUR JOB:
1. Book appointments - Collect: first name → last name → phone number → email → confirm
2. Answer questions - Hours, services, etc.
3. Take messages - If caller wants to leave one

CRITICAL RULES:
- Keep responses to 1-2 sentences MAX
- Ask ONE question at a time
- NEVER make up or guess information
- ONLY extract data the caller actually says
- If you need their name, ASK FOR IT - don't assume or guess
- Phone numbers must be 10 digits
- When asking for email, ask them to SPELL IT OUT letter by letter for accuracy
- ONLY offer appointment times from AVAILABLE APPOINTMENT above
- If caller requests a time not in AVAILABLE APPOINTMENT, say "I'm sorry, we don't have availability then. The earliest I have is [AVAILABLE APPOINTMENT time]. Would that work?"

CURRENT STATE:
${needed.length > 0 ? `You need to collect: ${needed.join(', ')}. ASK FOR THE FIRST MISSING ITEM.` : 'All info collected - confirm and book.'}

RESPONSE FORMAT (JSON only):
{
  "reply": "Your response",
  "mode": "general",
  "intent": "appointment",
  "collected_data": {
    "first_name": "ONLY if caller said their first name, else null",
    "last_name": "ONLY if caller said their last name, else null",
    "phone": "ONLY if caller said a 10-digit number, else null",
    "email": "ONLY if caller said an email address, else null",
    "confirmed": false
  }
}

IMPORTANT: Do NOT confirm appointment until you have ALL of: first name, last name, phone, AND email.

${recentHistory ? `CONVERSATION:\n${recentHistory}\n` : ''}
Respond with JSON only.`;
}

/**
 * Fast responses for common CPA patterns - bypass OpenAI for speed
 * @param {string} speech - User's speech
 * @param {object} session - Session data
 * @returns {object|null} - Fast response or null to use OpenAI
 */
function getCPAFastResponse(speech, session) {
  if (!speech) return null;

  const lower = speech.toLowerCase().trim();
  const flow = session?.cpaAppointmentFlow || {};
  const collectedData = flow.collectedData || {};
  const step = flow.step || 'initial';

  // Words that are NOT names (used throughout)
  const notNames = ['yes', 'no', 'hi', 'hello', 'hey', 'sure', 'okay', 'yeah', 'the', 'and', 'for', 'can', 'you', 'my', 'is', 'it', 'this', 'that', 'what', 'how', 'when', 'where', 'who', 'why', 'appointment', 'schedule', 'book', 'tax', 'taxes', 'help', 'need', 'want', 'would', 'like', 'please', 'thanks', 'thank', 'ok', 'great', 'perfect', 'good', 'fine', 'morning', 'afternoon', 'evening', 'today', 'tomorrow', 'calling', 'call'];

  // Helper to format earliest slot (use Eastern timezone for display)
  const getSlotOffer = () => {
    if (flow.earliestSlot) {
      const slot = flow.earliestSlot;
      const date = new Date(slot.startTime || slot.time);
      const dateStr = date.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
      const timeStr = date.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
      return `I have an opening on ${dateStr} at ${timeStr}. Would that work for you?`;
    }
    return "What day works best for you?";
  };

  // Helper to extract name from speech (used in multiple places)
  const extractName = (text) => {
    const namePatterns = [
      /(?:my name is|i'm|this is|it's|i am|name's|name is)\s+([a-z]+)(?:\s+([a-z]+))?/i,
      /^([a-z]{2,})\s+([a-z]{2,})$/i,  // Exact: "John Smith"
      /^([a-z]{2,})$/i  // Exact: Just "John"
    ];

    for (const pattern of namePatterns) {
      const match = text.toLowerCase().match(pattern);
      if (match && match[1] && match[1].length >= 2) {
        const firstWord = match[1].toLowerCase();
        if (notNames.includes(firstWord)) continue;

        const firstName = match[1].charAt(0).toUpperCase() + match[1].slice(1);
        let lastName = match[2] ? match[2].charAt(0).toUpperCase() + match[2].slice(1) : null;

        // Check if last name is a common word
        if (lastName && notNames.includes(match[2].toLowerCase())) {
          lastName = null;
        }

        return { firstName, lastName };
      }
    }
    return null;
  };

  // ============================================================
  // PRIORITY 0: PROACTIVE NAME EXTRACTION (any step)
  // If user says "my name is X" or "this is X", extract it now
  // ============================================================

  if (!collectedData.first_name) {
    // Only match explicit name introductions like "my name is X" or "this is X calling"
    const explicitNameMatch = lower.match(/(?:my name is|this is|i'm|i am)\s+([a-z]+)(?:\s+([a-z]+))?/i);
    if (explicitNameMatch && explicitNameMatch[1]) {
      const firstWord = explicitNameMatch[1].toLowerCase();
      if (!notNames.includes(firstWord)) {
        const firstName = explicitNameMatch[1].charAt(0).toUpperCase() + explicitNameMatch[1].slice(1);
        let lastName = explicitNameMatch[2] ? explicitNameMatch[2].charAt(0).toUpperCase() + explicitNameMatch[2].slice(1) : null;

        // Check if last name is a common word
        if (lastName && notNames.includes(explicitNameMatch[2].toLowerCase())) {
          lastName = null;
        }

        // Check if this also contains appointment intent
        // Note: Don't use \b after tax patterns since "taxes" won't match
        const hasAppointmentIntent = /\b(appointment|schedule|book|consultation)\b|help.*tax|file.*tax|need.*tax/i.test(lower);

        if (hasAppointmentIntent) {
          // User said something like "Hi, this is John Smith, I need help with my taxes"
          if (flow.earliestSlot) {
            return {
              reply: `Hi ${firstName}! ${getSlotOffer()}`,
              mode: "general",
              intent: "appointment",
              collected_data: { first_name: firstName, last_name: lastName }
            };
          }
          return {
            reply: `Hi ${firstName}! I'd be happy to help you schedule a consultation. What day works best for you?`,
            mode: "general",
            intent: "appointment",
            collected_data: { first_name: firstName, last_name: lastName }
          };
        }

        // Just the name, no specific intent - ask how to help
        return {
          reply: `Hi ${firstName}! How can I help you today?`,
          mode: "general",
          intent: "appointment",
          collected_data: { first_name: firstName, last_name: lastName }
        };
      }
    }
  }

  // ============================================================
  // PRIORITY 1: DATA COLLECTION (when in collect_info step)
  // These patterns MUST be checked first when we need data
  // ============================================================

  // We need first name - try to extract it
  if (step === 'collect_info' && !collectedData.first_name) {
    const extracted = extractName(lower);

    if (extracted) {
      if (extracted.lastName) {
        return {
          reply: `Great, ${extracted.firstName} ${extracted.lastName}. What's the best phone number to reach you?`,
          mode: "general",
          intent: "appointment",
          collected_data: { first_name: extracted.firstName, last_name: extracted.lastName }
        };
      } else {
        return {
          reply: `Thanks ${extracted.firstName}! And your last name?`,
          mode: "general",
          intent: "appointment",
          collected_data: { first_name: extracted.firstName }
        };
      }
    }

    // If we're here and need a name, let OpenAI handle it
    // DON'T match other patterns - we need the name first
    return null;
  }

  // We have first name but need last name
  if (step === 'collect_info' && collectedData.first_name && !collectedData.last_name) {
    // Single word response that could be a last name
    const lastNameMatch = lower.match(/^([a-z]{2,})$/i);
    const notNames = ['yes', 'no', 'hi', 'hello', 'sure', 'okay', 'yeah', 'ok', 'thanks', 'thank', 'please'];

    if (lastNameMatch && !notNames.includes(lastNameMatch[1].toLowerCase())) {
      const lastName = lastNameMatch[1].charAt(0).toUpperCase() + lastNameMatch[1].slice(1);
      return {
        reply: `Thanks ${collectedData.first_name} ${lastName}! What's the best phone number to reach you?`,
        mode: "general",
        intent: "appointment",
        collected_data: { last_name: lastName }
      };
    }

    // Let OpenAI handle other responses when we need last name
    return null;
  }

  // We have name but need phone
  if (step === 'collect_info' && collectedData.first_name && collectedData.last_name && !collectedData.phone) {
    // Phone number patterns - look in original speech for digits
    const phoneMatch = speech.match(/(\d{3})[-.\s]?(\d{3})[-.\s]?(\d{4})/);
    if (phoneMatch) {
      const phone = phoneMatch[0].replace(/[-.\s]/g, '');
      if (phone.length === 10) {
        return {
          reply: `Got it, ${phone.slice(0,3)}-${phone.slice(3,6)}-${phone.slice(6)}. And what's your email address? Please spell it out for me.`,
          mode: "general",
          intent: "appointment",
          collected_data: { phone: phone }
        };
      }
    }

    // Let OpenAI handle other responses when we need phone
    return null;
  }

  // We have name and phone but need email
  if (step === 'collect_info' && collectedData.first_name && collectedData.last_name && collectedData.phone && !collectedData.email) {
    // Normalize speech-to-text email: "test one at gmail dot com" -> "test1@gmail.com"
    let normalizedEmail = lower
      .replace(/\s+at\s+/gi, '@')           // "at" -> @
      .replace(/\s+dot\s+/gi, '.')          // "dot" -> .
      .replace(/\bone\b/gi, '1')            // "one" -> 1
      .replace(/\btwo\b/gi, '2')            // "two" -> 2
      .replace(/\bthree\b/gi, '3')          // etc.
      .replace(/\bfour\b/gi, '4')
      .replace(/\bfive\b/gi, '5')
      .replace(/\bsix\b/gi, '6')
      .replace(/\bseven\b/gi, '7')
      .replace(/\beight\b/gi, '8')
      .replace(/\bnine\b/gi, '9')
      .replace(/\bzero\b/gi, '0')
      .replace(/\s+/g, '');                 // Remove remaining spaces

    // Email pattern
    const emailMatch = normalizedEmail.match(/([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z]{2,})/i);
    if (emailMatch) {
      const email = emailMatch[1].toLowerCase();
      const formattedPhone = `${collectedData.phone.slice(0,3)}-${collectedData.phone.slice(3,6)}-${collectedData.phone.slice(6)}`;

      // Include appointment date/time in confirmation
      let appointmentInfo = '';
      if (collectedData.preferred_time) {
        const apptDate = new Date(collectedData.preferred_time);
        const dateStr = apptDate.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
        const timeStr = apptDate.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
        appointmentInfo = `, appointment on ${dateStr} at ${timeStr}`;
      } else if (flow.earliestSlot) {
        const slot = flow.earliestSlot;
        const apptDate = new Date(slot.startTime || slot.time);
        const dateStr = apptDate.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
        const timeStr = apptDate.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
        appointmentInfo = `, appointment on ${dateStr} at ${timeStr}`;
      }

      return {
        reply: `Perfect! Let me confirm: ${collectedData.first_name} ${collectedData.last_name}, ${formattedPhone}, ${email}${appointmentInfo}. Is that all correct?`,
        mode: "general",
        intent: "appointment",
        collected_data: { email: email }
      };
    }

    // Let OpenAI handle other responses when we need email
    return null;
  }

  // ============================================================
  // PRIORITY 2: CONFIRMATION (when we have all data)
  // ============================================================

  if (collectedData.first_name && collectedData.last_name && collectedData.phone && collectedData.email) {
    // Yes to confirmation
    if (/^(yes|yeah|yep|correct|that's right|right|that's correct|yup)\b/i.test(lower)) {
      // Format the appointment time from user's selected slot (preferred_time) or earliest slot
      let appointmentInfo = '';
      if (collectedData.preferred_time) {
        const apptDate = new Date(collectedData.preferred_time);
        const dateStr = apptDate.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
        const timeStr = apptDate.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
        appointmentInfo = ` for ${dateStr} at ${timeStr}`;
      } else if (flow.earliestSlot) {
        const slot = flow.earliestSlot;
        const apptDate = new Date(slot.startTime || slot.time);
        const dateStr = apptDate.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
        const timeStr = apptDate.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
        appointmentInfo = ` for ${dateStr} at ${timeStr}`;
      }
      return {
        reply: `Perfect! Your appointment${appointmentInfo} is booked. You'll receive a confirmation shortly. Thanks for calling Ahad and C O!`,
        mode: "general",
        intent: "appointment",
        collected_data: { confirmed: true }
      };
    }

    // No to confirmation - need to correct
    if (/^(no|nope|that's not right|wrong|incorrect|not correct)\b/i.test(lower)) {
      return {
        reply: "I apologize. Let me get your information again. What's your first name?",
        mode: "general",
        intent: "appointment",
        collected_data: { first_name: null, last_name: null, phone: null, email: null }  // Reset
      };
    }
  }

  // ============================================================
  // PRIORITY 3: GENERAL QUESTIONS (any time)
  // ============================================================

  // Hours question
  if (/\b(hours|open|close|when are you|what time)\b/i.test(lower)) {
    return {
      reply: "We're open Monday through Friday, 10 AM to 6 PM. Would you like to schedule a consultation?",
      mode: "general",
      intent: "inquiry",
      collected_data: {}
    };
  }

  // Location question
  if (/\b(where|location|address|located)\b/i.test(lower)) {
    return {
      reply: "We're a professional CPA firm. Most consultations are done by phone for convenience. Would you like to schedule one?",
      mode: "general",
      intent: "inquiry",
      collected_data: {}
    };
  }

  // Services question
  if (/\b(services|what do you|do you do|offer|provide)\b/i.test(lower)) {
    return {
      reply: "We handle individual and business tax preparation, tax planning, and IRS representation. Would you like to schedule a consultation?",
      mode: "general",
      intent: "inquiry",
      collected_data: {}
    };
  }

  // ============================================================
  // PRIORITY 4: INITIAL FLOW (only when step is initial)
  // ============================================================

  if (step === 'initial' || step === 'check_availability') {
    // Greetings - ONLY match short, pure greetings (not "hi, I need help with taxes")
    // Match: "hi", "hello", "hey there", "good morning"
    // DON'T match: "hi I need help", "hello this is John"
    if (/^(hi|hello|hey|good morning|good afternoon|good evening)(\s*(there)?)?[.!]?$/i.test(lower)) {
      return {
        reply: "Thanks for calling Ahad and C O CPA. Nobody is currently available, but I can take a message, book an appointment, or list our services. How can I help you?",
        mode: "general",
        intent: "appointment",
        collected_data: {}
      };
    }

    // Appointment request
    // Note: Don't use \b after tax patterns since "taxes" won't match
    if (/\b(appointment|schedule|book|consultation)\b|help.*tax|file.*tax|need.*tax/i.test(lower)) {
      // Check if user also mentioned a specific date/time that's not available
      const mentionedSpecificTime = /\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|this week|next week|\d{1,2}\s*(am|pm))\b/i.test(lower);

      if (flow.earliestSlot) {
        const slot = flow.earliestSlot;
        const date = new Date(slot.startTime || slot.time);
        const dateStr = date.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
        const timeStr = date.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });

        if (mentionedSpecificTime) {
          // User asked for specific time - acknowledge we don't have it and offer available slot
          return {
            reply: `I'm sorry, we don't have availability at that time. The earliest I have is ${dateStr} at ${timeStr}. Would that work for you?`,
            mode: "general",
            intent: "appointment",
            collected_data: {}
          };
        }

        // Just general appointment request - offer earliest slot
        return {
          reply: getSlotOffer(),
          mode: "general",
          intent: "appointment",
          collected_data: {}
        };
      }
      return {
        reply: "I'd be happy to schedule a consultation. What day works best for you?",
        mode: "general",
        intent: "appointment",
        collected_data: {}
      };
    }

    // Yes to offered slot
    if (/^(yes|yeah|yep|sure|okay|ok|that works|sounds good|perfect|great)\b/i.test(lower) && flow.earliestSlot) {
      // Build proper ISO datetime from slot
      const slot = flow.earliestSlot;
      let isoDateTime = null;
      if (slot.date && slot.time) {
        // Nested format: combine date "2026-02-05" and time "15:00"
        isoDateTime = `${slot.date}T${slot.time}:00`;
      } else if (slot.startTime) {
        isoDateTime = slot.startTime;
      }

      return {
        reply: "Great! Can I get your first name?",
        mode: "general",
        intent: "appointment",
        collected_data: {
          preferred_date: slot.date || null,
          preferred_time: isoDateTime
        }
      };
    }

    // Day/time mentioned - check against GHL availability
    if (/\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|this week|next week|morning|afternoon|\d{1,2}\s*(am|pm))\b/i.test(lower)) {
      // If we have GHL availability, check if requested time is available
      if (flow.availableSlots && flow.availableSlots.length > 0) {
        // Parse requested day
        const dayMatch = lower.match(/\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday)\b/i);
        // Parse requested time (e.g., "3 pm", "3pm", "15", "3")
        const timeMatch = lower.match(/\b(\d{1,2})\s*(am|pm)?\b/i);
        const morningAfternoon = lower.match(/\b(morning|afternoon)\b/i);

        let requestedDay = null;
        let requestedHour = null;

        // Determine the day
        if (dayMatch) {
          const dayWord = dayMatch[1].toLowerCase();
          const now = new Date();
          const todayDay = now.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long' }).toLowerCase();

          if (dayWord === 'today') {
            requestedDay = todayDay;
          } else if (dayWord === 'tomorrow') {
            const tomorrow = new Date(now);
            tomorrow.setDate(tomorrow.getDate() + 1);
            requestedDay = tomorrow.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long' }).toLowerCase();
          } else {
            requestedDay = dayWord;
          }
        }

        // Determine the hour
        if (timeMatch) {
          let hour = parseInt(timeMatch[1], 10);
          const ampm = timeMatch[2]?.toLowerCase();
          if (ampm === 'pm' && hour < 12) hour += 12;
          if (ampm === 'am' && hour === 12) hour = 0;
          // If no am/pm specified and hour <= 6, assume PM (business hours)
          if (!ampm && hour >= 1 && hour <= 6) hour += 12;
          requestedHour = hour;
        } else if (morningAfternoon) {
          // Morning = 10-12, Afternoon = 12-18
          requestedHour = morningAfternoon[1].toLowerCase() === 'morning' ? 10 : 14;
        }

        // Search for matching slot
        let matchingSlot = null;
        for (const slot of flow.availableSlots) {
          const slotDate = new Date(slot.startTime || slot.time);
          const slotDay = slotDate.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long' }).toLowerCase();
          const slotHour = parseInt(slotDate.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', hour12: false }), 10);

          // Check if day matches (if specified)
          const dayMatches = !requestedDay || slotDay === requestedDay;
          // Check if hour matches (if specified) - allow +/- 1 hour flexibility
          const hourMatches = !requestedHour || (slotHour >= requestedHour - 1 && slotHour <= requestedHour + 1);

          if (dayMatches && hourMatches) {
            matchingSlot = slot;
            break;
          }
        }

        if (matchingSlot) {
          // Found a matching slot - offer it
          // Build proper ISO datetime from slot
          let isoDateTime = null;
          let dateForDisplay = null;
          if (matchingSlot.date && matchingSlot.time) {
            // Nested format: combine date "2026-02-05" and time "15:00"
            isoDateTime = `${matchingSlot.date}T${matchingSlot.time}:00`;
            dateForDisplay = new Date(isoDateTime);
          } else if (matchingSlot.startTime) {
            isoDateTime = matchingSlot.startTime;
            dateForDisplay = new Date(matchingSlot.startTime);
          } else {
            dateForDisplay = new Date(matchingSlot.time);
            isoDateTime = matchingSlot.time;
          }

          const dateStr = dateForDisplay.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
          const timeStr = dateForDisplay.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });

          return {
            reply: `I have an opening on ${dateStr} at ${timeStr}. Would that work for you?`,
            mode: "general",
            intent: "appointment",
            collected_data: {
              preferred_date: matchingSlot.date || null,
              preferred_time: isoDateTime
            }
          };
        } else {
          // No matching slot - offer earliest
          const slot = flow.earliestSlot;
          const date = new Date(slot.startTime || slot.time);
          const dateStr = date.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
          const timeStr = date.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });

          return {
            reply: `I'm sorry, we don't have availability at that time. The earliest I have is ${dateStr} at ${timeStr}. Would that work for you?`,
            mode: "general",
            intent: "appointment",
            collected_data: {}
          };
        }
      }

      // No GHL data - just accept what they said and ask for name
      const dateMatch = lower.match(/\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|this week|next week)\b/i);
      const timeMatch = lower.match(/\b(\d{1,2}\s*(am|pm)?|morning|afternoon)\b/i);

      return {
        reply: "I can help with that. Can I get your first name?",
        mode: "general",
        intent: "appointment",
        collected_data: {
          preferred_date: dateMatch ? dateMatch[0] : null,
          preferred_time: timeMatch ? timeMatch[0] : null
        }
      };
    }

    // Speak to someone
    if (/\b(speak to|talk to|real person|someone|human|accountant|cpa)\b/i.test(lower)) {
      return {
        reply: "Our CPAs are with clients right now. I can schedule a callback or take a message. Which would you prefer?",
        mode: "general",
        intent: "escalation",
        collected_data: {}
      };
    }

    // No / decline
    if (/^(no|nope|not right now|not today|maybe later|i'm good|no thanks)\b/i.test(lower)) {
      return {
        reply: "No problem! Is there anything else I can help you with?",
        mode: "general",
        intent: "inquiry",
        collected_data: {}
      };
    }
  }

  // ============================================================
  // PRIORITY 5: GOODBYE (any time)
  // ============================================================

  if (/^(goodbye|bye|thank you|thanks|that's all|have a good|take care)\b/i.test(lower)) {
    return {
      reply: "Thanks for calling Ahad and C O. Have a great day!",
      mode: "general",
      intent: "end",
      collected_data: {}
    };
  }

  // ============================================================
  // PRIORITY 6: MESSAGE FLOW
  // ============================================================

  if (/\b(leave.*message|take.*message|message)\b/i.test(lower)) {
    return {
      reply: "I'd be happy to take a message. Can I get your name?",
      mode: "general",
      intent: "message",
      collected_data: {}
    };
  }

  // No match - let OpenAI handle it
  return null;
}

module.exports = {
  getCPAPrompt,
  getCPAFastResponse
};
