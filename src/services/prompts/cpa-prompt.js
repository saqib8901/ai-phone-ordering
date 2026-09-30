/**
 * CPA Agent System Prompt
 *
 * A natural, human-like receptionist for Ahad and Co CPA Firm
 */

const { getBusinessHoursSummary } = require('../../lib/business-hours');
const { normalizeEmail } = require('../../lib/cpa-flow-handler');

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

  // Check if we're in message flow
  const isMessageFlow = session?.cpaIntent === 'message';
  const messageFlow = session?.cpaMessageFlow || {};
  const messageData = messageFlow.collectedData || {};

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

  // Build availability summary by day
  let availabilityInfo = '';
  const availableSlots = flow.availableSlots || [];

  if (availableSlots.length > 0) {
    // Group slots by date
    const slotsByDay = {};
    availableSlots.forEach(slot => {
      // IMPORTANT: Use startTime first - it has the timezone offset (e.g., "2026-02-18T11:00:00-05:00")
      // Using date+time without offset interprets as UTC, causing wrong times!
      let slotDate;
      if (slot.startTime && slot.startTime.includes('T')) {
        // startTime has full ISO format with timezone - use it directly
        slotDate = new Date(slot.startTime);
      } else if (slot.date && slot.time && !slot.time.includes('T')) {
        // Fallback: Build from date+time, but add Eastern timezone offset
        const slotDateObj = new Date(`${slot.date}T12:00:00`);
        const month = slotDateObj.getMonth();
        const isDST = month >= 2 && month <= 10; // March-November
        const tzOffset = isDST ? '-04:00' : '-05:00';
        slotDate = new Date(`${slot.date}T${slot.time}:00${tzOffset}`);
      } else {
        slotDate = new Date(slot.startTime || slot.time);
      }

      const dateKey = slotDate.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'short', day: 'numeric' });
      if (!slotsByDay[dateKey]) {
        slotsByDay[dateKey] = [];
      }
      const timeStr = slotDate.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
      slotsByDay[dateKey].push(timeStr);
    });

    // Build summary (show first 7 days with availability)
    const days = Object.keys(slotsByDay).slice(0, 7);
    const summaryLines = days.map(day => {
      const times = slotsByDay[day];
      // Show first and last time as range if many slots
      if (times.length > 3) {
        return `${day}: ${times[0]} - ${times[times.length - 1]}`;
      }
      return `${day}: ${times.join(', ')}`;
    });

    availabilityInfo = `\n\nAVAILABLE APPOINTMENTS (next 3 weeks):\n${summaryLines.join('\n')}`;
  } else if (flow.earliestSlot) {
    // Fallback to earliest slot if availableSlots not populated
    const slot = flow.earliestSlot;
    // IMPORTANT: Use startTime first - it has the timezone offset
    let date;
    if (slot.startTime && slot.startTime.includes('T')) {
      // startTime has full ISO format with timezone - use it directly
      date = new Date(slot.startTime);
    } else if (slot.date && slot.time && !slot.time.includes('T')) {
      // Fallback: Build from date+time, but add Eastern timezone offset
      const slotDateObj = new Date(`${slot.date}T12:00:00`);
      const month = slotDateObj.getMonth();
      const isDST = month >= 2 && month <= 10; // March-November
      const tzOffset = isDST ? '-04:00' : '-05:00';
      date = new Date(`${slot.date}T${slot.time}:00${tzOffset}`);
    } else {
      date = new Date(slot.startTime || slot.time);
    }
    const dateStr = date.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
    const timeStr = date.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
    availabilityInfo = `\n\nAVAILABLE: ${dateStr} at ${timeStr}`;
  }

  // What we've collected so far
  const collected = [];
  if (collectedData.is_new_client !== undefined) collected.push(`New client: ${collectedData.is_new_client ? 'Yes' : 'No'}`);
  if (collectedData.tax_type) collected.push(`Tax type: ${collectedData.tax_type}`);
  if (collectedData.referral_source) collected.push(`Referral: ${collectedData.referral_source}`);
  if (collectedData.first_name) collected.push(`Name: ${collectedData.first_name} ${collectedData.last_name || ''}`);
  if (collectedData.phone) collected.push(`Phone: ${collectedData.phone}`);
  if (collectedData.email) collected.push(`Email: ${collectedData.email}`);
  if (collectedData.preferred_date) collected.push(`Date: ${collectedData.preferred_date}`);

  const collectedInfo = collected.length > 0 ? `\n\nALREADY HAVE: ${collected.join(', ')}` : '';

  // What we still need (NEW ORDER: contact info first, then intake questions)
  const needed = [];
  // Contact info (asked after time is confirmed)
  if (!collectedData.first_name && collectedData.preferred_time) needed.push('first name');
  if (!collectedData.last_name && collectedData.first_name) needed.push('last name');
  if (collectedData.phone_pending_confirmation) needed.push('phone confirmation');
  else if (!collectedData.phone && collectedData.last_name) needed.push('phone number');
  if (!collectedData.email && collectedData.phone && !collectedData.phone_pending_confirmation) needed.push('email address');
  // Intake questions (asked after contact info is collected)
  if (collectedData.is_new_client === undefined && collectedData.email && !collectedData.email_pending_confirmation) needed.push('is_new_client');
  if (!collectedData.tax_type && collectedData.is_new_client !== undefined) needed.push('tax_type');
  if (!collectedData.referral_source && collectedData.tax_type) needed.push('referral_source');

  const neededInfo = needed.length > 0 ? `\nNEED TO ASK FOR: ${needed.join(', ')}` : '';

  // MESSAGE FLOW context (when caller wants to leave a message)
  let messageFlowInfo = '';
  if (isMessageFlow) {
    const msgCollected = [];
    if (messageData.first_name) msgCollected.push(`First name: ${messageData.first_name}`);
    if (messageData.last_name) msgCollected.push(`Last name: ${messageData.last_name}`);
    if (messageData.phone) msgCollected.push(`Phone: ${messageData.phone}`);
    if (messageData.email) msgCollected.push(`Email: ${messageData.email}`);
    if (messageData.msg_is_new_client !== undefined) msgCollected.push(`New client: ${messageData.msg_is_new_client ? 'Yes' : 'No'}`);
    if (messageData.msg_reason) msgCollected.push(`Reason: ${messageData.msg_reason}`);
    if (messageData.msg_referral) msgCollected.push(`Referral: ${messageData.msg_referral}`);

    const msgNeeded = [];
    if (!messageData.first_name) msgNeeded.push('first name');
    else if (!messageData.last_name) msgNeeded.push('last name');
    else if (!messageData.phone) msgNeeded.push('phone number');
    else if (!messageData.email) msgNeeded.push('email');
    else if (messageData.msg_is_new_client === undefined) msgNeeded.push('is this first time contacting us (yes/no)');
    else if (!messageData.msg_reason) msgNeeded.push('reason for call');
    else if (!messageData.msg_referral) msgNeeded.push('how they heard about us');
    else if (!messageData.awaiting_message) msgNeeded.push('their message');

    messageFlowInfo = `\n\n*** MESSAGE MODE ***
You are taking a message for the caller. DO NOT ask about appointments.
COLLECTED: ${msgCollected.length > 0 ? msgCollected.join(', ') : 'Nothing yet'}
NEXT TO ASK: ${msgNeeded.length > 0 ? msgNeeded[0] : 'Ready to record message'}`;
  }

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
${availabilityInfo}${collectedInfo}${neededInfo}${messageFlowInfo}

YOUR JOB:
1. Book appointments - ASK what day/time works for them, then collect: first name → last name → phone → email → intake questions → confirm
2. Answer questions - Hours, services, etc.
3. Take messages - If caller wants to leave one

CRITICAL RULES:
- Keep responses to 1-2 sentences MAX
- Ask ONE question at a time
- NEVER repeat the greeting - it was already given at the start of the call
- NEVER make up or guess information
- ONLY extract data the caller actually says
- If you need their name, ASK FOR IT - don't assume or guess
- Phone numbers must be 10 digits
- EMAIL COLLECTION (CRITICAL - follow this EXACT process):
  * Step 1: Ask "What's your email address?" (let them SAY it naturally first)
  * Step 2: After receiving email, confirm by reading it back naturally: "So that's john42 at gmail dot com"
  * Step 3: Then spell out the username part for clarity: "That's J. O. H. N. 4. 2. at gmail dot com. Is that correct?"
  * Step 4: Wait for confirmation
  * If caller says no, ask "Would you like to spell it out letter by letter?"
  * ONLY ask for letter-by-letter spelling if natural approach fails
- When booking: First ask "What day and time works best for you?" - let them choose
- If their requested time is available (in AVAILABLE APPOINTMENTS), confirm it
- If their requested time is NOT available, suggest the closest available time from the list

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
    "phone": "ONLY if caller said a 10-digit phone number, else null",
    "email": "ONLY if caller said an email address, else null",
    "is_new_client": "true if new, false if returning, else null",
    "tax_type": "reason for their call, else null",
    "confirmed": false
  }
}

IMPORTANT: Do NOT confirm appointment until you have ALL of: first name, last name, phone, email, AND answered intake questions (new/returning, reason for call, referral source).

${recentHistory ? `CONVERSATION:\n${recentHistory}\n` : ''}
Respond with JSON only.`;
}

/**
 * Parse spoken phone number - converts word numbers to digits
 * @param {string} speech - User speech (lowercase)
 * @returns {string|null} - Digits string or null if not enough digits
 */
function parseSpokenPhoneNumber(speech) {
  const numberWords = {
    'zero': '0', 'one': '1', 'two': '2', 'three': '3', 'four': '4',
    'five': '5', 'six': '6', 'seven': '7', 'eight': '8', 'nine': '9',
    'oh': '0', 'o': '0'
  };

  let speechWithDigits = speech;
  for (const [word, digit] of Object.entries(numberWords)) {
    speechWithDigits = speechWithDigits.replace(new RegExp(`\\b${word}\\b`, 'gi'), digit);
  }

  const digits = speechWithDigits.replace(/[^0-9]/g, '');
  return digits.length >= 7 ? digits : null;
}

/**
 * Fast responses for common CPA patterns - bypass OpenAI for speed
 * @param {string} speech - User's speech
 * @param {object} session - Session data
 * @returns {object|null} - Fast response or null to use OpenAI
 */
function getCPAFastResponse(speech, session) {
  if (!speech) return null;

  // Clean up speech: lowercase, trim whitespace, and strip trailing punctuation
  // STT often adds trailing periods like "James...." or "Green...."
  const lower = speech.toLowerCase().trim().replace(/[.!?,;:]+$/, '');
  const flow = session?.cpaAppointmentFlow || {};
  const collectedData = flow.collectedData || {};
  const step = flow.step || 'initial';

  // ============================================================
  // EARLY MESSAGE FLOW DETECTION - Check BEFORE any other patterns
  // This handles session persistence issues on Render
  // ============================================================
  const msgFlow = session?.cpaMessageFlow || {};
  const msgData = msgFlow.collectedData || {};

  // Debug: Log message flow state early
  console.log(`[CPA Fast] EARLY CHECK - cpaIntent: ${session?.cpaIntent}, msgFlow.step: ${msgFlow.step}, awaiting: ${msgData.awaiting_message}, captured: ${msgData.message_captured}`);

  // Check multiple indicators that we're in message flow
  const isMessageFlowActive = session?.cpaIntent === 'message' ||
    msgFlow.step === 'collect_info' ||
    msgData.first_name ||
    msgData.awaiting_message ||
    msgData.message_captured;

  // PRIORITY 0: If awaiting_message is set, capture the message NOW
  // This MUST happen before ANY other pattern matching
  if (msgData.awaiting_message && !msgData.message_captured && lower.length > 5) {
    // Check for end-of-message indicators
    const hasEndIndicator = /\b(that'?s\s*(it|all)|i'?m\s*done|done|finished|that\s*is\s*(it|all)|end\s*message)\b/i.test(lower);

    // Skip confirmations like "yes", "no", "ok"
    const isJustConfirmation = /^(yes|no|ok|okay|sure|yeah|yep|got it|thanks)$/i.test(lower);

    if (!isJustConfirmation) {
      // Remove the end indicator from the message content
      let messageContent = speech;
      if (hasEndIndicator) {
        messageContent = speech.replace(/\s*(that'?s\s*(it|all)|i'?m\s*done|done|finished|that\s*is\s*(it|all)|end\s*message)\s*[.!]?$/i, '').trim();
      }

      console.log(`[CPA Fast] EARLY CAPTURE: Message captured (${hasEndIndicator ? 'user said done' : 'long message'}): "${messageContent.substring(0, 50)}..."`);
      return {
        reply: `Got your message. Someone will contact you soon. Thanks for calling Ahad and Co!`,
        mode: "message",
        intent: "message",
        collected_data: {
          message_content: messageContent,
          message_captured: true
        }
      };
    }
  }

  // FALLBACK MESSAGE CAPTURE: Detect message-like speech even if session doesn't persist
  // If the speech is long (>30 chars), contains message-like content, and ends with "that's it"
  // AND doesn't look like an appointment request, capture it as a message
  const looksLikeMessage = lower.length > 30 &&
    /\b(that'?s\s*(it|all)|i'?m\s*done|done|finished)\b/i.test(lower) &&
    !/\b(appointment|schedule|book|available|earliest)\b/i.test(lower);

  if (looksLikeMessage && !msgData.message_captured) {
    let messageContent = speech.replace(/\s*(that'?s\s*(it|all)|i'?m\s*done|done|finished)\s*[.!]?$/i, '').trim();
    console.log(`[CPA Fast] FALLBACK CAPTURE: Long message with "done" indicator: "${messageContent.substring(0, 50)}..."`);
    return {
      reply: `Got your message. Someone will contact you soon. Thanks for calling Ahad and Co!`,
      mode: "message",
      intent: "message",
      collected_data: {
        message_content: messageContent,
        message_captured: true
      }
    };
  }

  // Debug logging - trace intake question flow
  console.log(`[CPA Fast] Step: ${step}, preferred_time: ${collectedData.preferred_time ? 'SET' : 'NOT SET'}, is_new_client: ${collectedData.is_new_client}, tax_type: ${collectedData.tax_type}, referral: ${collectedData.referral_source}, name: ${collectedData.first_name || ''} ${collectedData.last_name || ''}, phone: ${collectedData.phone || 'NOT SET'}`);
  console.log(`[CPA Fast] Speech: "${speech.substring(0, 50)}..."`);

  // ============================================================
  // TTS ECHO DETECTION - Filter out AI greeting being echoed back
  // ============================================================
  // The CPA greeting says: "Thanks for calling Ahad and Co. I can take a message
  // or book an appointment for you. How can I help you today?"
  // Sometimes Twilio STT picks this up as user speech. Ignore it.
  // Key patterns: STT artifacts like trailing dots, commas, or incomplete phrases
  // Be careful NOT to filter legitimate user requests like "book an appointment"

  // Check for obvious TTS echo patterns (exact greeting phrases)
  const isTTSEchoExact = /^thank(s| you) for calling/i.test(lower) ||
      /^(how may|how can|how do) (i|we) help/i.test(lower) ||
      /^ahad and co/i.test(lower) ||
      /^for calling/i.test(lower) ||
      /^help you/i.test(lower) ||
      /^or book an appointment/i.test(lower) ||       // "or book an appointment for you"
      /^message or book/i.test(lower) ||              // "message or book"
      /^appointment for you/i.test(lower) ||          // "appointment for you"
      /^for you today/i.test(lower) ||                // "for you today"
      /^i can take/i.test(lower) ||                   // "I can take a message"
      /^we can take/i.test(lower);                    // "we can take a message"

  // Check for incomplete/fragment patterns with STT artifacts (commas, dots at end)
  // These are partial pickups that trail off
  const hasTrailingArtifacts = /[,.]{2,}$/.test(speech) || /\.\.\.*$/.test(speech);
  const isTTSEchoFragment = hasTrailingArtifacts && (
      /^call(ing)?[,.\s]*$/i.test(lower) ||           // "Call...."
      /^book[,.\s]*$/i.test(lower) ||                 // "Book...."
      /^book,\s*an[,.\s]*$/i.test(lower) ||           // "Book, an...."
      /^take[,.\s]*$/i.test(lower) ||                 // "Take...."
      /^take\s+a[,.\s]*$/i.test(lower) ||             // "Take a...."
      /^message[,.\s]*$/i.test(lower) ||              // "message...."
      /^appointment[,.\s]*$/i.test(lower) ||          // "appointment...."
      /^today[,.\s]*$/i.test(lower) ||                // "today...."
      /^i can[,.\s]*$/i.test(lower) ||                // "I can...."
      /^we can[,.\s]*$/i.test(lower)                  // "we can...."
  );

  if (isTTSEchoExact || isTTSEchoFragment) {
    console.log(`[CPA Fast] Ignoring TTS echo: "${speech.substring(0, 40)}" (exact=${isTTSEchoExact}, fragment=${isTTSEchoFragment})`);
    // Return silent mode - don't say anything, just wait for real user input
    // This prevents echo loop where our response also gets picked up
    return {
      reply: null,
      silent: true,  // Signal to voice.js to NOT speak
      mode: "general",
      intent: "tts_echo",
      collected_data: {}
    };
  }

  // Filter out very short garbage/noise with low information content
  // STT often picks up random sounds as short words like "Post", "Call", "The"
  // These have very low confidence (0.00) and are meaningless noise
  // NOTE: Do NOT include words that could be meaningful responses:
  //   - "yes", "no", "yeah", "nope" - confirmation/rejection
  //   - "new", "old" - client type
  //   - "one", "two", "three", etc - numbers for phone
  //   - "tax" - service type
  const noiseWords = /^(call|the|a|an|i|um|uh|oh|ah|hm|hmm|post|just|so|like|well|what|it|is|to|we|he|she|they|but|or|and|if|at|in|on|of|for|be|do|go|up|us|by|as|am|me|my|his|her|its|our|who|you|too|got|get|let|put|say|see|now|day|way|may|man|out|own|all|any|few|how|off|yet|did|has|had|was|are|been|have|will|would|could|should|can|with|this|that|from|into|over|then|than|when|there|here|where|which|while|these|those|them|their|some|only|also|back|very|much|such|more|most|other|after|about|again|right|down)\.{0,}$/i;

  if (lower.length <= 10 && noiseWords.test(lower)) {
    console.log(`[CPA Fast] Ignoring noise: "${speech}"`);
    // Also use silent mode for noise
    return {
      reply: null,
      silent: true,
      mode: "general",
      intent: "noise",
      collected_data: {}
    };
  }

  // ============================================================
  // GLOBAL DECLINE/GOODBYE HANDLER - Works at ANY step
  // Catches "No, I don't want it", "nevermind", "changed my mind", etc.
  // ============================================================
  const isDeclineOrGoodbye = /\b(don'?t want|no thank|no,? thank|nevermind|never mind|changed my mind|forget it|not interested|that'?s (okay|ok|fine|all)|i'?m (good|done|all set)|all set|all good|goodbye|good bye|bye|hang up|end (the )?call)\b/i.test(lower) ||
      /\b(thank you|thanks)\s*(,|\.|\s)*\s*(goodbye|bye|that'?s (all|it))?\s*$/i.test(lower);  // "Thank you." at end of statement

  if (isDeclineOrGoodbye) {
    console.log(`[CPA Fast] Global decline/goodbye detected: "${speech.substring(0, 50)}"`);
    return {
      reply: "No problem at all! Thank you for calling Ahad and Co. Have a great day!",
      mode: "general",
      intent: "goodbye",
      collected_data: {}
    };
  }

  // Words that are NOT names (used throughout)
  const notNames = ['yes', 'no', 'hi', 'hello', 'hey', 'sure', 'okay', 'yeah', 'the', 'and', 'for', 'can', 'you', 'my', 'is', 'it', 'this', 'that', 'what', 'how', 'when', 'where', 'who', 'why', 'appointment', 'schedule', 'book', 'tax', 'taxes', 'help', 'need', 'want', 'would', 'like', 'please', 'thanks', 'thank', 'ok', 'great', 'perfect', 'good', 'fine', 'morning', 'afternoon', 'evening', 'today', 'tomorrow', 'calling', 'call'];

  // Helper to parse slot date (handles both nested format and startTime)
  const parseSlotDate = (slot) => {
    // PRIORITY 1: Use startTime if it's a valid datetime with timezone
    // This is the most reliable since it includes timezone offset (e.g., '2026-02-17T12:00:00-05:00')
    if (slot.startTime && slot.startTime.includes('T')) {
      const date = new Date(slot.startTime);
      // Validate it parsed correctly
      if (!isNaN(date.getTime())) {
        return date;
      }
    }

    // PRIORITY 2: Build from date + time (append Eastern timezone to avoid server TZ issues)
    if (slot.date && slot.time) {
      // Clean the time - extract just HH:MM from any format
      const timeMatch = slot.time.match(/^(\d{2}:\d{2})/);
      const cleanTime = timeMatch ? timeMatch[1] : slot.time.substring(0, 5);
      // Add Eastern timezone offset - determine DST based on month
      const slotDateObj = new Date(`${slot.date}T12:00:00`);
      const month = slotDateObj.getMonth();
      // Simplified DST check: March (2) through November (10) is roughly DST
      // Actual DST: 2nd Sunday of March to 1st Sunday of November
      const isDST = month >= 2 && month <= 10;
      const tzOffset = isDST ? '-04:00' : '-05:00';
      const dateStr = `${slot.date}T${cleanTime}:00${tzOffset}`;
      const date = new Date(dateStr);
      if (!isNaN(date.getTime())) {
        return date;
      }
    }

    // Last resort
    return new Date(slot.startTime || slot.time || new Date());
  };

  // Helper to build ISO datetime string from slot (avoids double-prefixing)
  const buildSlotISODateTime = (slot) => {
    // If startTime is already a full ISO datetime, use it (but validate format)
    if (slot.startTime && slot.startTime.includes('T')) {
      // Validate it's a proper datetime (check it doesn't have duplicate date parts)
      const parts = slot.startTime.split('T');
      if (parts.length === 2 && !parts[1].includes('T')) {
        return slot.startTime;
      }
    }

    // Build from date + time
    if (slot.date && slot.time) {
      // Clean the time - extract just HH:MM from any format
      // Handles: "15:00", "15:00:00", "15:00:00-05:00", etc.
      const timeMatch = slot.time.match(/^(\d{2}:\d{2})/);
      const cleanTime = timeMatch ? timeMatch[1] : slot.time.substring(0, 5);
      return `${slot.date}T${cleanTime}:00`;
    }

    // Last resort: try to extract from whatever we have
    const fallback = slot.startTime || slot.time || '';
    // If it looks like a full datetime, return it
    if (fallback.includes('T')) {
      return fallback;
    }
    return fallback;
  };

  // Helper to detect and remove name spelling suffix
  // "my name is saqib, s a q i b" → "my name is saqib"
  // "john j o h n" → "john"
  // "james j. a m e s" → "james" (handles periods from STT)
  // "Green g r e n" → "Green" (handles imperfect spelling - 'gren' close to 'green')
  const stripNameSpelling = (text) => {
    // PATTERN 1: Short name + spaced letters (just the name being spelled out)
    // "green g r e n" → "green", "shams s h a m s" → "shams"
    // This MUST be checked FIRST because the complex regex below fails for short inputs
    const shortMatch = text.match(/^([a-z]{2,})[,.\s]+([a-z](?:[.\s,]+[a-z])+)[.\s?]*$/i);
    if (shortMatch) {
      const nameWord = shortMatch[1];           // "green"
      const lettersPart = shortMatch[2];        // "g r e n"
      const letters = lettersPart.replace(/[.\s,]+/g, '').toLowerCase();
      const nameLower = nameWord.toLowerCase();

      // Exact match
      if (nameLower === letters) {
        console.log(`[CPA Fast] Detected short name spelling: "${nameWord}" spelled as "${lettersPart}" - removing spelling`);
        return nameWord;  // Return just the name
      }

      // Fuzzy match (within 1-2 chars)
      const lenDiff = Math.abs(nameLower.length - letters.length);
      const startsMatch = nameLower.startsWith(letters.slice(0, 2)) || letters.startsWith(nameLower.slice(0, 2));
      const similarEnough = lenDiff <= 2 && startsMatch && letters.length >= 3;

      if (similarEnough) {
        console.log(`[CPA Fast] Detected fuzzy short name spelling: "${nameWord}" ~= "${letters}" - removing spelling`);
        return nameWord;  // Return just the name
      }

      // SPELLING PRIORITY: If spelled letters form a valid name (3-8 chars) but don't match
      // the spoken word, trust the spelling! STT often mishears the spoken name.
      // "Roy. T. R, o y" → nameWord="Roy", letters="troy" → use "Troy" (spelled version)
      if (letters.length >= 3 && letters.length <= 10 && /^[a-z]+$/.test(letters)) {
        // Capitalize first letter
        const spelledName = letters.charAt(0).toUpperCase() + letters.slice(1);
        console.log(`[CPA Fast] STT mismatch - using spelled name: "${nameWord}" ≠ "${letters}" → "${spelledName}"`);
        return spelledName;  // Return the SPELLED name, not the STT-heard name
      }
    }

    // PATTERN 2: Longer phrase with name + spaced letters at end
    // "my name is saqib, s a q i b" → "my name is saqib"
    // Note: STT often adds periods after letters, so we include \. in separators
    const longMatch = text.match(/^(.+?\b([a-z]{2,}))[,.\s]+([a-z](?:[.\s,]+[a-z])+)[.\s]*$/i);

    if (longMatch) {
      const fullPrefix = longMatch[1];      // "my name is saqib"
      const lastWord = longMatch[2];        // "saqib"
      const lettersPart = longMatch[3];     // "s a q i b" or "j. a m e s"

      // Extract just the letters (remove spaces/commas/periods)
      const letters = lettersPart.replace(/[.\s,]+/g, '').toLowerCase();
      const lastWordLower = lastWord.toLowerCase();

      // Check if letters spell the last word (exact match)
      if (lastWordLower === letters) {
        console.log(`[CPA Fast] Detected name spelling: "${lastWord}" spelled as "${lettersPart}" - removing spelling`);
        return fullPrefix;  // Return without the spelling
      }

      // FUZZY MATCH: Handle imperfect spelling from STT (e.g., "Green" spelled as "g r e n")
      // If letters are close enough to last word (within 1-2 chars and starts the same), consider it spelling
      const lenDiff = Math.abs(lastWordLower.length - letters.length);
      const startsMatch = lastWordLower.startsWith(letters.slice(0, 2)) || letters.startsWith(lastWordLower.slice(0, 2));
      const similarEnough = lenDiff <= 2 && startsMatch && letters.length >= 3;

      if (similarEnough) {
        console.log(`[CPA Fast] Detected fuzzy name spelling: "${lastWord}" ~= "${letters}" (from "${lettersPart}") - removing spelling`);
        return fullPrefix;  // Return without the spelling
      }
    }

    return text;  // No spelling detected, return as-is
  };

  // Helper to extract name from speech (used in multiple places)
  const extractName = (text) => {
    // FIRST: Strip name spelling suffix if present
    // "my name is saqib, s a q i b" → "my name is saqib"
    text = stripNameSpelling(text);

    // Clean up the text - remove spelling artifacts (single letters with spaces/periods)
    // "Abdul was he? A b d u l w. A h. E. E d." → "Abdul was he"
    let cleanedText = text.replace(/[\s,]+[a-z][\s,.\?!]+/gi, ' ').trim();
    cleanedText = cleanedText.replace(/[\s,]+[a-z]$/gi, '').trim();  // Also at end
    cleanedText = cleanedText.replace(/[.?!,]+/g, ' ').replace(/\s+/g, ' ').trim();

    console.log(`[CPA Fast] extractName: original="${text.substring(0, 50)}", cleaned="${cleanedText.substring(0, 50)}"`);

    const namePatterns = [
      /(?:my name is|i'm|this is|it's|i am|name's|name is)\s+([a-z]+)(?:\s+([a-z]+))?/i,
      /^([a-z]{2,})\s+([a-z]{2,})$/i,  // Exact: "John Smith"
      /^([a-z]{2,})$/i,  // Exact: Just "John"
      // NEW: Match first two words even with junk after (e.g., "Abdul was he" → "Abdul")
      /^([a-z]{2,})(?:\s+([a-z]{2,}))?/i
    ];

    for (const pattern of namePatterns) {
      const match = cleanedText.toLowerCase().match(pattern);
      if (match && match[1] && match[1].length >= 2) {
        const firstWord = match[1].toLowerCase();
        if (notNames.includes(firstWord)) continue;

        const firstName = match[1].charAt(0).toUpperCase() + match[1].slice(1);
        let lastName = match[2] ? match[2].charAt(0).toUpperCase() + match[2].slice(1) : null;

        // Check if last name is a common word (including "was", "he", etc from STT mishearing)
        const commonWords = [...notNames, 'was', 'he', 'she', 'the', 'a', 'an', 'at', 'is', 'are', 'be', 'to', 'of'];
        if (lastName && commonWords.includes(match[2].toLowerCase())) {
          console.log(`[CPA Fast] Ignoring common word as last name: "${lastName}"`);
          lastName = null;
        }

        // FIX: Ignore single-letter "last names" - likely start of spelling (e.g., "Saqib S" from "Saqib S A Q I B")
        if (lastName && lastName.length === 1) {
          console.log(`[CPA Fast] Ignoring single-letter last name "${lastName}" - likely spelling artifact`);
          lastName = null;
        }

        // FIX: Ignore last name if it equals first name (user repeated name, e.g., "Saqib Saqib")
        if (lastName && lastName.toLowerCase() === firstName.toLowerCase()) {
          console.log(`[CPA Fast] Ignoring duplicate name "${lastName}" - user repeated first name`);
          lastName = null;
        }

        // FIX: Fuzzy duplicate detection - when user says name then spells it, STT may transcribe
        // the spelling as a similar-sounding word: "Sakib S-A-K-I-B" -> "sakib shakib"
        // Check if lastName sounds like a spelled version of firstName
        if (lastName) {
          const f = firstName.toLowerCase();
          const l = lastName.toLowerCase();
          const lenDiff = Math.abs(f.length - l.length);
          const startsWithSame = f.substring(0, 2) === l.substring(0, 2);
          const firstLettersSame = f[0] === l[0];
          const shortestLen = Math.min(f.length, l.length);

          // Count matching characters
          let matchCount = 0;
          for (let i = 0; i < shortestLen; i++) {
            if (f[i] === l[i]) matchCount++;
          }
          const matchRatio = matchCount / shortestLen;

          // If names are very similar (same start, similar length, high match ratio) - likely spelling
          const isFuzzyDuplicate = firstLettersSame && lenDiff <= 2 && (startsWithSame || matchRatio >= 0.6);

          if (isFuzzyDuplicate) {
            console.log(`[CPA Fast] Fuzzy duplicate detected: "${firstName}" ≈ "${lastName}" - likely user spelled name`);
            lastName = null;
          }
        }

        return { firstName, lastName };
      }
    }
    return null;
  };

  // ============================================================
  // PRIORITY -1: SPEAK WITH NAMED PERSON / EMPLOYEE
  // Must run before name extraction so "I'm here to speak with Mr. X"
  // doesn't get parsed as a name introduction
  // ============================================================
  if (/\b(here\s*to\s*speak|here\s*to\s*talk|here\s*to\s*chat)\b/i.test(lower) ||
      /\b(speak|talk)\s*(to|with)\s*(mr|mrs|ms|dr|miss|sir)\.?\s+\w+/i.test(lower)) {
    console.log(`[CPA Fast] User wants to speak with named employee - no one available`);
    return {
      reply: "No one is available currently. Our office hours are Monday through Friday, 10 AM to 6 PM. Would you like to leave a message or make an appointment?",
      mode: "general",
      intent: "appointment",
      collected_data: {}
    };
  }

  // ============================================================
  // PRIORITY 0: PROACTIVE NAME EXTRACTION (any step)
  // If user says "my name is X" or "this is X", extract it now
  // ============================================================

  if (!collectedData.first_name) {
    // Strip name spelling before matching: "my name is saqib, s a q i b" → "my name is saqib"
    const cleanedLower = stripNameSpelling(lower);

    // Only match explicit name introductions like "my name is X" or "this is X calling"
    const explicitNameMatch = cleanedLower.match(/(?:my name is|this is|i'm|i am)\s+([a-z]+)(?:\s+([a-z]+))?/i);
    if (explicitNameMatch && explicitNameMatch[1]) {
      const firstWord = explicitNameMatch[1].toLowerCase();
      if (!notNames.includes(firstWord)) {
        const firstName = explicitNameMatch[1].charAt(0).toUpperCase() + explicitNameMatch[1].slice(1);
        let lastName = explicitNameMatch[2] ? explicitNameMatch[2].charAt(0).toUpperCase() + explicitNameMatch[2].slice(1) : null;

        // Check if last name is a common word
        if (lastName && notNames.includes(explicitNameMatch[2].toLowerCase())) {
          lastName = null;
        }

        // Fuzzy duplicate detection - "Sakib Shakib" when user says then spells name
        if (lastName) {
          const f = firstName.toLowerCase();
          const l = lastName.toLowerCase();
          const lenDiff = Math.abs(f.length - l.length);
          const firstLettersSame = f[0] === l[0];
          const startsWithSame = f.substring(0, 2) === l.substring(0, 2);
          const shortestLen = Math.min(f.length, l.length);
          let matchCount = 0;
          for (let i = 0; i < shortestLen; i++) {
            if (f[i] === l[i]) matchCount++;
          }
          const matchRatio = matchCount / shortestLen;
          const isFuzzyDuplicate = firstLettersSame && lenDiff <= 2 && (startsWithSame || matchRatio >= 0.6);
          if (isFuzzyDuplicate || f === l) {
            console.log(`[CPA Fast] Proactive: Fuzzy duplicate "${firstName}" ≈ "${lastName}" - using just first name`);
            lastName = null;
          }
        }

        // Check if this also contains appointment intent
        // Note: Don't use \b after tax patterns since "taxes" won't match
        const hasAppointmentIntent = /\b(appointment|schedule|book|consultation)\b|help.*tax|file.*tax|need.*tax/i.test(lower);

        if (hasAppointmentIntent) {
          // User said something like "Hi, this is John Smith, I need help with my taxes"
          // Offer earliest slot directly
          if (flow.earliestSlot) {
            const slot = flow.earliestSlot;
            const date = parseSlotDate(slot);
            const isoDateTime = buildSlotISODateTime(slot);
            const dateStr = date.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
            const timeStr = date.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });

            return {
              reply: `Hi ${firstName}! The earliest available appointment is ${dateStr} at ${timeStr}. Does that work for you?`,
              mode: "general",
              intent: "appointment",
              collected_data: {
                first_name: firstName,
                last_name: lastName,
                pending_slot: {
                  date: slot.date,
                  time: slot.time,
                  startTime: slot.startTime,
                  isoDateTime: isoDateTime,
                  dateStr: dateStr,
                  timeStr: timeStr
                }
              }
            };
          }
          // Fallback if no slots
          return {
            reply: `Hi ${firstName}! I'd be happy to help, but I'm not seeing any available appointments right now. Would you like to leave a message?`,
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
  // SLOT CONFIRMATION (when user gave name early, step is already collect_info)
  // This handles "yes" to slot offer when name was given in initial greeting
  // ============================================================

  if (step === 'collect_info' && !collectedData.preferred_time && flow.earliestSlot) {
    // User said yes to the offered slot
    if (/^(yes|yeah|yep|sure|okay|ok|that works|sounds good|perfect|great)\b/i.test(lower)) {
      const slot = flow.earliestSlot;
      console.log(`[CPA Fast] Slot confirmed (name given early): ${slot.date} ${slot.time}`);
      // If we don't have first name yet, ask for it
      if (!collectedData.first_name) {
        return {
          reply: "Great! Can I get your first name?",
          mode: "general",
          intent: "appointment",
          collected_data: {
            preferred_date: slot.date || null,
            preferred_time: buildSlotISODateTime(slot)
          }
        };
      }
      // If we have first name but not last name
      if (!collectedData.last_name) {
        return {
          reply: `Great! And your last name, ${collectedData.first_name}?`,
          mode: "general",
          intent: "appointment",
          collected_data: {
            preferred_date: slot.date || null,
            preferred_time: buildSlotISODateTime(slot)
          }
        };
      }
      // If we have name but not phone
      if (!collectedData.phone) {
        return {
          reply: `Great! What's the best phone number to reach you?`,
          mode: "general",
          intent: "appointment",
          collected_data: {
            preferred_date: slot.date || null,
            preferred_time: buildSlotISODateTime(slot)
          }
        };
      }
      // If we have phone but not email
      if (!collectedData.email) {
        return {
          reply: `Great! What's your email address? Please spell it slowly, letter by letter.`,
          mode: "general",
          intent: "appointment",
          collected_data: {
            preferred_date: slot.date || null,
            preferred_time: buildSlotISODateTime(slot)
          }
        };
      }
      // Otherwise proceed to intake questions
      return {
        reply: "Great! Is this your first time filing with us?",
        mode: "general",
        intent: "appointment",
        collected_data: {
          preferred_date: slot.date || null,
          preferred_time: buildSlotISODateTime(slot)
        }
      };
    }
  }

  // ============================================================
  // INTAKE QUESTIONS (asked after time confirmed, before contact info)
  // ============================================================

  // Debug: Check if we should be asking intake questions
  // NEW FLOW: Ask Q1/Q2/Q3 AFTER collecting email (first name → last name → email → Q1 → Q2 → Q3 → confirm)
  // SKIP if in message flow - these are appointment-only intake questions
  const shouldAskQ1 = !isMessageFlowActive && step === 'collect_info' && collectedData.email && !collectedData.email_pending_confirmation && collectedData.is_new_client === undefined;
  const shouldAskQ2 = !isMessageFlowActive && step === 'collect_info' && collectedData.is_new_client !== undefined && !collectedData.tax_type;
  const shouldAskQ3 = !isMessageFlowActive && step === 'collect_info' && collectedData.tax_type && !collectedData.referral_source;
  console.log(`[CPA Fast] Intake Q check - Q1: ${shouldAskQ1}, Q2: ${shouldAskQ2}, Q3: ${shouldAskQ3}`);
  // Detailed Q1 breakdown when it should be true but might not be
  if (collectedData.email && !collectedData.email_pending_confirmation && !shouldAskQ1) {
    console.log(`[CPA Fast] Q1 DEBUG - step=${step} (need collect_info), is_new_client=${collectedData.is_new_client} (need undefined)`);
  }

  // Question 1: Is this your first time filing with us?
  if (shouldAskQ1) {
    // Yes responses
    if (/^(yes|yeah|yep|first time|new|never)\b/i.test(lower)) {
      return {
        reply: "Welcome! What is the reason for your call?",
        mode: "general",
        intent: "appointment",
        collected_data: { is_new_client: true }
      };
    }
    // No responses (returning client)
    if (/^(no|nope|returning|been here|filed before|worked with you)\b/i.test(lower)) {
      return {
        reply: "Great to have you back! What is the reason for your call?",
        mode: "general",
        intent: "appointment",
        collected_data: { is_new_client: false }
      };
    }
    // FALLBACK: Re-ask the question
    console.log(`[CPA Fast] APPT FLOW - Q1 not recognized, re-asking. Input: "${lower}"`);
    return {
      reply: `I didn't catch that. Is this your first time filing with us?`,
      mode: "general",
      intent: "appointment",
      collected_data: {}
    };
  }

  // Question 2: What is the reason for your call?
  if (shouldAskQ2) {
    // Helper to store exact response (summarized if too long)
    const storeExactResponse = (response, maxLen = 50) => {
      if (response.length <= maxLen) {
        // Capitalize first letter
        return response.charAt(0).toUpperCase() + response.slice(1);
      }
      // Truncate and add ellipsis
      return response.charAt(0).toUpperCase() + response.slice(1, maxLen - 3) + '...';
    };

    // Business patterns
    if (/\b(business|company|llc|corp|self.?employed|freelance|1099)\b/i.test(lower) && !/\b(personal|individual|both)\b/i.test(lower)) {
      return {
        reply: "Got it. How did you hear about us?",
        mode: "general",
        intent: "appointment",
        collected_data: { tax_type: storeExactResponse(speech) }
      };
    }
    // Personal patterns
    if (/\b(personal|individual|just me|my own|w.?2)\b/i.test(lower) && !/\b(business|both)\b/i.test(lower)) {
      return {
        reply: "Got it. How did you hear about us?",
        mode: "general",
        intent: "appointment",
        collected_data: { tax_type: storeExactResponse(speech) }
      };
    }
    // Both patterns
    if (/\b(both|and|business.*personal|personal.*business)\b/i.test(lower)) {
      return {
        reply: "Got it. How did you hear about us?",
        mode: "general",
        intent: "appointment",
        collected_data: { tax_type: storeExactResponse(speech) }
      };
    }
    // Any other response - store exactly what they said
    if (lower.length > 2 && lower.length < 200) {
      return {
        reply: "Got it. How did you hear about us?",
        mode: "general",
        intent: "appointment",
        collected_data: { tax_type: storeExactResponse(speech) }
      };
    }
    // FALLBACK: Re-ask the question
    console.log(`[CPA Fast] APPT FLOW - Q2 not recognized, re-asking. Input: "${lower}"`);
    return {
      reply: `I didn't catch that. What is the reason for your call?`,
      mode: "general",
      intent: "appointment",
      collected_data: {}
    };
  }

  // Question 3: How did you hear about us?
  if (shouldAskQ3) {
    // Common referral sources
    const referralPatterns = [
      { pattern: /\b(google|search|online|internet|website)\b/i, source: 'Google/Online' },
      { pattern: /\b(friend|family|someone|referred|referral|recommendation|colleague|coworker)\b/i, source: 'Referral' },
      { pattern: /\b(yelp|reviews?)\b/i, source: 'Yelp/Reviews' },
      { pattern: /\b(facebook|instagram|social media|tiktok)\b/i, source: 'Social Media' },
      { pattern: /\b(drive by|driving|saw|sign|walked)\b/i, source: 'Drive-by/Sign' },
      { pattern: /\b(called before|previous|returning|been here)\b/i, source: 'Previous Client' }
    ];

    // Helper function to build confirmation message
    const buildConfirmationReply = () => {
      // Build appointment time string
      let appointmentInfo = '';
      if (collectedData.preferred_time) {
        const apptDate = new Date(collectedData.preferred_time);
        const dateStr = apptDate.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
        const timeStr = apptDate.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
        appointmentInfo = `${dateStr} at ${timeStr}`;
      }
      return `Thanks! So that's ${collectedData.first_name} ${collectedData.last_name}, ${collectedData.email}, for ${appointmentInfo}. Is that correct?`;
    };

    for (const { pattern, source } of referralPatterns) {
      if (pattern.test(lower)) {
        return {
          reply: buildConfirmationReply(),
          mode: "general",
          intent: "appointment",
          collected_data: { referral_source: source }
        };
      }
    }

    // If they said something but we couldn't categorize it, use their response
    if (lower.length > 2 && lower.length < 100) {
      // Capitalize first letter
      const source = speech.charAt(0).toUpperCase() + speech.slice(1);
      return {
        reply: buildConfirmationReply(),
        mode: "general",
        intent: "appointment",
        collected_data: { referral_source: source }
      };
    }

    // FALLBACK: Re-ask the question
    console.log(`[CPA Fast] APPT FLOW - Q3 not recognized, re-asking. Input: "${lower}"`);
    return {
      reply: `I didn't catch that. How did you hear about us?`,
      mode: "general",
      intent: "appointment",
      collected_data: {}
    };
  }

  // ============================================================
  // PRIORITY 1: DATA COLLECTION (when in collect_info step)
  // NEW FLOW: first name → last name → email → Q1 → Q2 → Q3 → confirm
  // SKIP if in message flow - let message handlers at Priority 6 handle it
  // ============================================================

  // We need first name - ask after slot is confirmed (preferred_time is set)
  if (!isMessageFlowActive && step === 'collect_info' && collectedData.preferred_time && !collectedData.first_name) {
    const extracted = extractName(lower);

    if (extracted) {
      // FIX: Check if first and last name are the same (user said name twice like "Nadia Nadia")
      // In this case, only keep the first name and ask for last name
      const firstNameLower = extracted.firstName?.toLowerCase();
      const lastNameLower = extracted.lastName?.toLowerCase();
      const isDuplicateName = extracted.lastName && firstNameLower === lastNameLower;

      if (extracted.lastName && !isDuplicateName) {
        // Got two DIFFERENT names - ask for phone next
        return {
          reply: `Great, ${extracted.firstName} ${extracted.lastName}. What's the best phone number to reach you?`,
          mode: "general",
          intent: "appointment",
          collected_data: { first_name: extracted.firstName, last_name: extracted.lastName }
        };
      } else {
        // Only got first name (or duplicate name like "Nadia Nadia") - ask for last name
        if (isDuplicateName) {
          console.log(`[CPA Fast] Detected duplicate name "${extracted.firstName}" - asking for last name`);
        }
        return {
          reply: `Thanks ${extracted.firstName}! And your last name?`,
          mode: "general",
          intent: "appointment",
          collected_data: { first_name: extracted.firstName }
        };
      }
    }

    // FALLBACK: Re-ask for first name instead of letting OpenAI take over
    // This prevents OpenAI from generating incorrect responses
    console.log(`[CPA Fast] APPT FLOW - first name not recognized, re-asking. Input: "${lower}"`);
    return {
      reply: `I didn't catch that. What's your first name?`,
      mode: "general",
      intent: "appointment",
      collected_data: {}
    };
  }

  // We have first name but need last name (SKIP if in message flow)
  if (!isMessageFlowActive && step === 'collect_info' && collectedData.first_name && !collectedData.last_name) {
    // First, strip any name spelling from the input
    // "Shams s h a m s" -> "Shams", "Green g r e n" -> "Green"
    const strippedLower = stripNameSpelling(lower);
    console.log(`[CPA Fast] APPT FLOW last name - original: "${lower}", after strip: "${strippedLower}"`);

    // Match single or multi-word last names (e.g., "Smith", "Van Der Berg", "Scams shams")
    const lastNameMatch = strippedLower.match(/^([a-z]{2,}(?:\s+[a-z]{2,})*)$/i);
    const notNames = ['yes', 'no', 'hi', 'hello', 'sure', 'okay', 'yeah', 'ok', 'thanks', 'thank', 'please'];

    if (lastNameMatch) {
      // Check that none of the words are common non-name words
      let words = lastNameMatch[1].split(/\s+/);
      const isValid = !words.some(w => notNames.includes(w.toLowerCase()));

      if (isValid) {
        // DUPLICATE DETECTION: "Khan Khan" -> "Khan" (user repeated the name)
        if (words.length === 2 && words[0].toLowerCase() === words[1].toLowerCase()) {
          console.log(`[CPA Fast] APPT FLOW - ignoring duplicate last name "${words[0]}"`);
          words = [words[0]];
        }

        // Capitalize each word in the last name
        const lastName = words.map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
        // Got last name - ask for phone next
        return {
          reply: `Thanks ${collectedData.first_name} ${lastName}! What's the best phone number to reach you?`,
          mode: "general",
          intent: "appointment",
          collected_data: { last_name: lastName }
        };
      }
    }

    // SAFEGUARD: If user gave a phone number instead of last name, redirect them
    // This prevents skipping the last name step
    const digitsOnly = lower.replace(/[^0-9]/g, '');
    if (digitsOnly.length >= 7) {
      console.log(`[CPA Fast] User gave phone number (${digitsOnly}) but we need last name first`);
      return {
        reply: `Before we get your phone number, I need your last name. What's your last name?`,
        mode: "general",
        intent: "appointment",
        collected_data: {}
      };
    }

    // FALLBACK: Re-ask for last name instead of letting OpenAI take over
    console.log(`[CPA Fast] APPT FLOW - last name not recognized, re-asking. Input: "${lower}"`);
    return {
      reply: `I didn't catch that. What's your last name?`,
      mode: "general",
      intent: "appointment",
      collected_data: {}
    };
  }

  // Helper to format phone number for TTS confirmation
  // Read each digit individually to prevent TTS from saying "nine hundred twenty nine"
  // "9293786762" -> "9, 2, 9... 3, 7, 8... 6, 7, 6, 2"
  const formatPhoneForConfirmation = (phone) => {
    if (phone.length === 10) {
      // Split into area code, prefix, line with pauses between groups
      const area = phone.substring(0, 3).split('').join(', ');
      const prefix = phone.substring(3, 6).split('').join(', ');
      const line = phone.substring(6).split('').join(', ');
      return `${area}... ${prefix}... ${line}`;
    }
    // Fallback: read digit by digit with commas
    return phone.split('').join(', ');
  };

  // Handle phone confirmation response (YES/NO) (SKIP if in message flow)
  if (!isMessageFlowActive && step === 'collect_info' && collectedData.phone_pending_confirmation && collectedData.pending_phone) {
    // User is confirming or rejecting the phone number we read back
    // Expanded patterns for yes/no
    if (/^(yes|yeah|yep|yup|correct|right|that's right|that's correct|exactly|perfect|sounds right|that's it|uh huh|mm hmm|affirmative)\b/i.test(lower)) {
      // Confirmed - set the phone and move to email
      console.log(`[CPA Fast] Phone confirmed: ${collectedData.pending_phone}`);
      return {
        reply: `Great! What's your email address? Please spell it slowly, letter by letter.`,
        mode: "general",
        intent: "appointment",
        collected_data: {
          phone: collectedData.pending_phone,
          phone_pending_confirmation: null,
          pending_phone: null
        }
      };
    } else if (/^(no|nope|nah|wrong|incorrect|that's wrong|not right|that's not|not correct)\b/i.test(lower)) {
      // Rejected - ask for phone again
      console.log(`[CPA Fast] Phone rejected, asking again`);
      return {
        reply: `No problem. Please say your 10-digit phone number again, nice and slow.`,
        mode: "general",
        intent: "appointment",
        collected_data: {
          phone_pending_confirmation: null,
          pending_phone: null
        }
      };
    }

    // Check if they're giving a new phone number
    const numberWords = {
      'zero': '0', 'one': '1', 'two': '2', 'three': '3', 'four': '4',
      'five': '5', 'six': '6', 'seven': '7', 'eight': '8', 'nine': '9',
      'oh': '0', 'o': '0'
    };
    let speechWithDigits = lower;
    for (const [word, digit] of Object.entries(numberWords)) {
      speechWithDigits = speechWithDigits.replace(new RegExp(`\\b${word}\\b`, 'gi'), digit);
    }
    const phoneDigits = speechWithDigits.replace(/[^0-9]/g, '');

    if (phoneDigits.length === 10 || (phoneDigits.length === 11 && phoneDigits.startsWith('1'))) {
      // They gave a corrected phone number - update pending_phone and ask to confirm again
      const formattedPhone = phoneDigits.length === 11 ? phoneDigits.substring(1) : phoneDigits;
      const phoneForTTS = formatPhoneForConfirmation(formattedPhone);
      console.log(`[CPA Fast] User provided corrected phone during confirmation: ${formattedPhone}`);
      return {
        reply: `I got ${phoneForTTS}. Is that correct?`,
        mode: "general",
        intent: "appointment",
        collected_data: {
          pending_phone: formattedPhone,
          phone_pending_confirmation: true
        }
      };
    }

    // Unclear response - ask for confirmation again
    console.log(`[CPA Fast] Unclear phone confirmation response: "${lower}"`);
    const phoneForTTS = formatPhoneForConfirmation(collectedData.pending_phone);
    return {
      reply: `I have ${phoneForTTS}. Is that correct?`,
      mode: "general",
      intent: "appointment",
      collected_data: {}  // Keep existing pending_phone and phone_pending_confirmation
    };
  }

  // We have first and last name but need phone (SKIP if in message flow)
  if (!isMessageFlowActive && step === 'collect_info' && collectedData.first_name && collectedData.last_name && !collectedData.phone) {
    // CORRECTION DETECTION: User says "No, last name is X" to fix their last name
    const lastNameCorrectionMatch = lower.match(/^(?:no+[,.\s]*)+(?:my\s+)?last\s*name\s*(?:is|was)?\s+(.+)/i);
    if (lastNameCorrectionMatch) {
      let newLastName = lastNameCorrectionMatch[1].trim();
      // Strip any name spelling
      newLastName = stripNameSpelling(newLastName);
      // Clean up punctuation
      newLastName = newLastName.replace(/[.,!?]+$/, '').trim();
      // Extract just the name words
      const nameWords = newLastName.match(/^([a-z]+(?:\s+[a-z]+)?)/i);
      if (nameWords) {
        const lastName = nameWords[1].split(/\s+/).map(w =>
          w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
        ).join(' ');
        console.log(`[CPA Fast] APPT FLOW - last name correction detected: "${lower}" -> "${lastName}"`);
        return {
          reply: `Got it, ${collectedData.first_name} ${lastName}. What's the best phone number to reach you?`,
          mode: "general",
          intent: "appointment",
          collected_data: { last_name: lastName }
        };
      }
    }

    // Extract phone number from speech
    // Handle "this one" / "this number" - caller's number (handled in voice.js)
    // Handle digits spoken naturally
    let phoneDigits = lower.replace(/[^0-9]/g, '');

    // Also handle spelled out numbers
    const numberWords = {
      'zero': '0', 'one': '1', 'two': '2', 'three': '3', 'four': '4',
      'five': '5', 'six': '6', 'seven': '7', 'eight': '8', 'nine': '9',
      'oh': '0', 'o': '0'
    };

    let speechWithDigits = lower;
    for (const [word, digit] of Object.entries(numberWords)) {
      speechWithDigits = speechWithDigits.replace(new RegExp(`\\b${word}\\b`, 'gi'), digit);
    }
    phoneDigits = speechWithDigits.replace(/[^0-9]/g, '');

    // Valid US phone number is 10 digits
    if (phoneDigits.length === 10) {
      const formattedPhone = phoneDigits;
      const phoneForTTS = formatPhoneForConfirmation(formattedPhone);
      return {
        reply: `I got ${phoneForTTS}. Is that correct?`,
        mode: "general",
        intent: "appointment",
        collected_data: {
          pending_phone: formattedPhone,
          phone_pending_confirmation: true
        }
      };
    } else if (phoneDigits.length === 11 && phoneDigits.startsWith('1')) {
      // 11 digits starting with 1 (US country code)
      const formattedPhone = phoneDigits.substring(1);
      const phoneForTTS = formatPhoneForConfirmation(formattedPhone);
      return {
        reply: `I got ${phoneForTTS}. Is that correct?`,
        mode: "general",
        intent: "appointment",
        collected_data: {
          pending_phone: formattedPhone,
          phone_pending_confirmation: true
        }
      };
    } else if (phoneDigits.length > 0 && phoneDigits.length < 10) {
      // Partial phone number - ask again with clearer message
      return {
        reply: `I only got ${phoneDigits.length} digits. Could you say your 10-digit phone number again, nice and slow?`,
        mode: "general",
        intent: "appointment",
        collected_data: {}
      };
    }

    // Handle "someone else will call" / "we're done" patterns
    // e.g., "I'll have my client call you", "we're all good", "that's all I needed"
    if (/\b(have (them|my|the|someone|somebody|client|friend|spouse|wife|husband) call|they will call|all good|all set|that's (all|it)|we're good|i'm good|nevermind|never mind|no (thanks|thank you)|forget it|changed my mind)\b/i.test(lower)) {
      console.log(`[CPA Fast] Caller indicated someone else will call or they're done`);
      return {
        reply: "No problem! We look forward to hearing from them. Have a great day!",
        mode: "general",
        intent: "goodbye",
        collected_data: {}
      };
    }

    // SMOOTHNESS FIX: Don't fall through to OpenAI for unclear speech while expecting phone
    // This prevents "I didn't get that" responses from OpenAI when there's noise/mumbling
    // Instead, gently re-prompt for the phone number
    const trimmedLower = lower.trim();

    // If it's very short unclear speech (likely noise/mumbling), silently re-prompt
    if (trimmedLower.length <= 3) {
      console.log(`[CPA Fast] Ignoring short unclear speech "${trimmedLower}" while waiting for phone`);
      return {
        reply: `What's the best phone number to reach you?`,
        mode: "general",
        intent: "appointment",
        collected_data: {}
      };
    }

    // For longer unclear speech, acknowledge and ask again
    console.log(`[CPA Fast] Got unclear speech "${trimmedLower}" while waiting for phone, re-prompting`);
    return {
      reply: `Sorry, I need your phone number. Could you say your 10-digit phone number?`,
      mode: "general",
      intent: "appointment",
      collected_data: {}
    };
  }

  // Helper to format email for natural phone confirmation
  // Uses PHONETIC letter names so TTS reads each letter clearly
  // e.g., "saqib" -> "ess, ay, cue, eye, bee" (not "S. A. Q. I. B." which TTS reads as abbreviation)
  const formatEmailForConfirmation = (email) => {
    const [username, domain] = email.split('@');
    if (!domain) return { fullEmail: email, spelling: null };

    const [domainName, ...tldParts] = domain.split('.');
    const tld = tldParts.join('.');

    // Letter pronunciations for TTS - use capital letters directly
    // Changed 'ay' to 'A' because ElevenLabs was pronouncing 'ay' as 'I'
    const letterNames = {
      'a': 'A', 'b': 'B', 'c': 'C', 'd': 'D', 'e': 'E',
      'f': 'F', 'g': 'G', 'h': 'H', 'i': 'I', 'j': 'J',
      'k': 'K', 'l': 'L', 'm': 'M', 'n': 'N', 'o': 'O',
      'p': 'P', 'q': 'Q', 'r': 'R', 's': 'S', 't': 'T',
      'u': 'U', 'v': 'V', 'w': 'W', 'x': 'X', 'y': 'Y', 'z': 'Z'
    };

    // Number words for clarity
    const numberWords = {
      '0': 'zero', '1': 'one', '2': 'two', '3': 'three', '4': 'four',
      '5': 'five', '6': 'six', '7': 'seven', '8': 'eight', '9': 'nine'
    };

    // Common TLDs
    const tldMap = { 'com': 'dot com', 'net': 'dot net', 'org': 'dot org', 'edu': 'dot edu', 'gov': 'dot gov' };
    const tldPart = tldMap[tld] || `dot ${tld}`;

    // Full email said naturally: "john42 at gmail dot com"
    const fullEmail = `${username} at ${domainName} ${tldPart}`;

    // Spell out username using phonetic letter names with commas for TTS pauses
    // e.g., "john42" -> "jay, oh, aitch, en, four, two"
    const spelledParts = [];

    for (const char of username.toLowerCase()) {
      if (/[0-9]/.test(char)) {
        spelledParts.push(numberWords[char]);
      } else if (/[a-z]/.test(char)) {
        spelledParts.push(letterNames[char] || char);
      } else if (char === '.') {
        spelledParts.push('dot');
      } else if (char === '-') {
        spelledParts.push('dash');
      } else if (char === '_') {
        spelledParts.push('underscore');
      }
    }

    // Join with commas for natural TTS pauses between each letter
    const spelling = spelledParts.join(', ');

    return { fullEmail, spelling };
  };

  // Handle username-only correction (user said the domain was correct, only username is wrong)
  if (collectedData.email_username_only) {
    // FIRST: Check if user provided a full email (with @ or domain keywords)
    // If so, parse it directly and ask for confirmation
    const hasFullEmail = /[@]/.test(lower) || /\b(at\s+\w+\s+dot|gmail|yahoo|outlook|hotmail|icloud|aol)\b/i.test(lower);
    if (hasFullEmail) {
      console.log(`[CPA Fast] Full email provided in username_only mode, parsing directly`);

      // Collapse spaced single letters before extracting email
      // "s a q i b s h a m s 8@gmail.com" -> "saqibshams8@gmail.com"
      let collapsed = lower;
      const atIndex = collapsed.indexOf('@');
      if (atIndex > 0) {
        let username = collapsed.substring(0, atIndex);
        let domain = collapsed.substring(atIndex);
        // Collapse spaced single letters in username
        username = username.replace(/\b([a-z0-9])\s+(?=[a-z0-9]\b)/gi, '$1').replace(/\s+/g, '');
        domain = domain.replace(/\s+/g, '');
        collapsed = username + domain;
      }

      const emailMatch = collapsed.match(/([a-z0-9][a-z0-9._+-]*@[a-z0-9.-]+\.[a-z]{2,})/i);
      if (emailMatch) {
        const extractedEmail = emailMatch[1].toLowerCase();
        console.log(`[CPA Fast] Extracted email: "${extractedEmail}" (collapsed from: "${lower}")`);
        const confirmation = formatEmailForConfirmation(extractedEmail);
        return {
          reply: `I have ${confirmation.spelling}. Is that correct?`,
          mode: "general",
          intent: "appointment",
          collected_data: { email: extractedEmail, email_pending_confirmation: true, email_username_only: false, email_domain_only: false }
        };
      }
      // Couldn't extract clean email - let it fall through to try other parsing
    } else if (collectedData.email_pending_confirmation && /^(yes|yeah|yep|yup|correct|that's right|right)\b/i.test(lower)) {
      // User is confirming a previously built email - let it through to confirmation handler
      console.log(`[CPA Fast] Confirmation detected in username_only mode, passing to confirmation handler`);
      // Don't return - let it fall through to email_pending_confirmation check
    } else {
      // Check for confirmation patterns first - user might be confirming something else
      // "yes", "yeah", "no" etc. should NOT be treated as usernames
      if (/^(yes|yeah|yep|yup|sure|ok|okay|no|nope|nah|correct|wrong|right)\b/i.test(lower)) {
        console.log(`[CPA Fast] Ignoring confirmation word "${lower}" in email_username_only mode`);
        return {
          reply: "I'm waiting for you to spell the part before the 'at' sign. Please spell it slowly, letter by letter.",
          mode: "general",
          intent: "appointment",
          collected_data: { email_username_only: true }
        };
      }

      // User is providing just the username part
      let username = lower.trim()
        .replace(/\s+/g, '')
        .replace(/\bat\b.*$/gi, ''); // Remove anything after "at" if they said it

      if (username.length >= 2 && /^[a-z0-9._-]+$/i.test(username)) {
        // Combine with saved domain or default to gmail
        const previousDomain = collectedData.email_domain || (collectedData.email ? collectedData.email.split('@')[1] : 'gmail.com');
        const fullEmail = `${username}@${previousDomain}`;
        const confirmation = formatEmailForConfirmation(fullEmail);

        // Get domain part for spoken confirmation
        const domainPart = fullEmail.split('@')[1];
        const domainSpoken = domainPart.replace('.', ' dot ');

        return {
          reply: `I have ${confirmation.spelling}, at ${domainSpoken}. Is that correct?`,
          mode: "general",
          intent: "appointment",
          collected_data: { email: fullEmail, email_pending_confirmation: true, email_username_only: false }
        };
      }
    }
  }

  // Handle domain-only correction (user said the username was correct, only domain is wrong)
  if (collectedData.email_domain_only && collectedData.email_username) {
    // FIRST: Check if user provided a full email - parse it directly
    // Collapse spaced single letters before extracting email
    let collapsed = lower;
    const atIndex = collapsed.indexOf('@');
    if (atIndex > 0) {
      let username = collapsed.substring(0, atIndex);
      let domain = collapsed.substring(atIndex);
      username = username.replace(/\b([a-z0-9])\s+(?=[a-z0-9]\b)/gi, '$1').replace(/\s+/g, '');
      domain = domain.replace(/\s+/g, '');
      collapsed = username + domain;
    }

    const emailMatch = collapsed.match(/([a-z0-9][a-z0-9._+-]*@[a-z0-9.-]+\.[a-z]{2,})/i);
    if (emailMatch) {
      const extractedEmail = emailMatch[1].toLowerCase();
      console.log(`[CPA Fast] Full email provided in domain_only mode: "${extractedEmail}"`);
      const confirmation = formatEmailForConfirmation(extractedEmail);
      return {
        reply: `I have ${confirmation.spelling}. Is that correct?`,
        mode: "general",
        intent: "appointment",
        collected_data: { email: extractedEmail, email_pending_confirmation: true, email_domain_only: false, email_username: null }
      };
    }

    // Check if user is confirming a pending email
    if (collectedData.email_pending_confirmation && /^(yes|yeah|yep|yup|correct|that's right|right)\b/i.test(lower)) {
      console.log(`[CPA Fast] Confirmation detected in domain_only mode, passing to confirmation handler`);
      // Don't return - let it fall through to email_pending_confirmation check below
    } else if (/^(yes|yeah|yep|yup|sure|ok|okay|no|nope|nah|correct|wrong|right)\b/i.test(lower)) {
      console.log(`[CPA Fast] Ignoring confirmation word "${lower}" in email_domain_only mode`);
      return {
        reply: "I'm waiting for the domain part after the 'at' sign. For example, gmail dot com, or yahoo dot com.",
        mode: "general",
        intent: "appointment",
        collected_data: { email_domain_only: true, email_username: collectedData.email_username }
      };
    } else {
      // User is providing just the domain part
      let domain = lower.trim()
        .replace(/\bat\s*/gi, '')
        .replace(/\bdot\s*/gi, '.')
        .replace(/\s+/g, '');

      // Add .com if they just said a domain name
      if (!domain.includes('.')) {
        domain = domain + '.com';
      }

      if (domain.length >= 4 && domain.includes('.')) {
        const fullEmail = `${collectedData.email_username}@${domain}`;
        const confirmation = formatEmailForConfirmation(fullEmail);

        // Get domain part for spoken confirmation
        const domainSpoken = domain.replace('.', ' dot ');

        return {
          reply: `I have ${confirmation.spelling}, at ${domainSpoken}. Is that correct?`,
          mode: "general",
          intent: "appointment",
          collected_data: { email: fullEmail, email_pending_confirmation: true, email_domain_only: false, email_username: null }
        };
      }
    }
  }

  // We have name and phone but need email (NEW FLOW: first name → last name → phone → email → intake questions) (SKIP if in message flow)
  if (!isMessageFlowActive && step === 'collect_info' && collectedData.first_name && collectedData.last_name && collectedData.phone && !collectedData.email) {
    let normalizedEmail = lower.trim();

    // Step 0: Handle spelled-out email with @ or domain
    // Input like "e s a q i b s h a m s 8@gmail.com" should become "saqibshams8@gmail.com"
    if (/@/.test(normalizedEmail) || /\b(at|gmail|yahoo|outlook|hotmail)\b/i.test(normalizedEmail)) {
      // First, collapse single-letter sequences (TTS echo + user spelling)
      // "e s a q i b s h a m s 8@gmail.com" -> "esaqibshams 8@gmail.com" -> "saqibshams8@gmail.com"

      // Split by @ to handle username and domain separately
      const atIndex = normalizedEmail.indexOf('@');
      let username = atIndex > 0 ? normalizedEmail.substring(0, atIndex) : normalizedEmail;
      let domainPart = atIndex > 0 ? normalizedEmail.substring(atIndex) : '';

      // Collapse spaced single letters in username: "e s a q i b s h a m s 8" -> "esaqibshams8"
      // Pattern: single letter followed by space(s), repeated
      username = username.replace(/\b([a-z0-9])\s+(?=[a-z0-9]\b)/gi, '$1');

      // Remove any remaining spaces in username
      username = username.replace(/\s+/g, '');

      // Clean domain part too
      domainPart = domainPart.replace(/\s+/g, '');

      const collapsedEmail = username + domainPart;

      // Now try to extract a valid email from the collapsed string
      const fullEmailMatch = collapsedEmail.match(/([a-z0-9][a-z0-9._+-]*@[a-z0-9.-]+\.[a-z]{2,})/i);
      if (fullEmailMatch) {
        const extractedEmail = fullEmailMatch[1].toLowerCase();
        console.log(`[CPA Fast] Collapsed and extracted email: "${extractedEmail}" (original: "${normalizedEmail}")`);

        // Skip all the spelling parsing - we have a full email
        const confirmation = formatEmailForConfirmation(extractedEmail);
        return {
          reply: `I have ${confirmation.spelling}. Is that correct?`,
          mode: "general",
          intent: "appointment",
          collected_data: { email: extractedEmail, email_pending_confirmation: true, email_username_only: false, email_domain_only: false }
        };
      }
    }

    // Step 1: Handle common speech patterns and STT mishearings
    normalizedEmail = normalizedEmail
      // "at sign" or "at symbol" -> @
      .replace(/\bat\s*(sign|symbol)\b/gi, '@')
      // CRITICAL: "add" is commonly misheard as "at" - fix this
      .replace(/\badd\s+gmail\b/gi, 'at gmail')
      .replace(/\badd\s+yahoo\b/gi, 'at yahoo')
      .replace(/\badd\s+outlook\b/gi, 'at outlook')
      .replace(/\badd\s+hotmail\b/gi, 'at hotmail')
      .replace(/\badd\s+icloud\b/gi, 'at icloud')
      .replace(/\badd\b/gi, 'at')  // Generic fallback
      // "dot com" as one phrase
      .replace(/\bdot\s*com\b/gi, '.com')
      .replace(/\bdot\s*net\b/gi, '.net')
      .replace(/\bdot\s*org\b/gi, '.org')
      // Common domains said as words
      .replace(/\bg\s*mail\b/gi, 'gmail')
      .replace(/\byahoo\b/gi, 'yahoo')
      .replace(/\boutlook\b/gi, 'outlook')
      .replace(/\bhot\s*mail\b/gi, 'hotmail')
      .replace(/\bi\s*cloud\b/gi, 'icloud');

    // Step 1.5: Cleanup STT-inserted punctuation when spelling email
    // STT often inserts periods/commas when user spells: "s, a  Q.  I b.  S.  H a m s.  8" -> "saqibshams8"
    //
    // Key insight: STT artifacts have SPACES around them, legitimate periods (gmail.com) don't
    // - STT artifact: "Q.  I" or "b.  S" (period followed by space)
    // - Legitimate: "gmail.com" (no space around period)

    // First, remove all commas (almost never valid in email, always STT artifact)
    normalizedEmail = normalizedEmail.replace(/,/g, ' ');

    // Remove periods that are followed by whitespace (STT artifact pattern)
    // "Q. I" "b. S" "s. 8" -> "Q I" "b S" "s 8"
    // But preserve "gmail.com" (period with no following space)
    normalizedEmail = normalizedEmail.replace(/\.(\s+)/gi, '$1');

    // Remove trailing periods at end
    normalizedEmail = normalizedEmail.replace(/\.+$/g, '');

    // Remove periods between characters where there's a space on either side
    // "a. b" -> "a b" but NOT "a.b" (preserves gmail.com)
    normalizedEmail = normalizedEmail.replace(/([a-z0-9])\s+\.\s*([a-z0-9])/gi, '$1 $2');
    normalizedEmail = normalizedEmail.replace(/([a-z0-9])\s*\.\s+([a-z0-9])/gi, '$1 $2');

    // Normalize multiple spaces to single space
    normalizedEmail = normalizedEmail.replace(/\s+/g, ' ').trim();

    // Step 2: Convert number words to digits (including common misheard words)
    const numberWords = {
      // Standard number words
      'zero': '0', 'one': '1', 'two': '2', 'three': '3', 'four': '4',
      'five': '5', 'six': '6', 'seven': '7', 'eight': '8', 'nine': '9',
      // Common misheard variations
      'oh': '0', 'o': '0',           // "oh" often means zero
      'won': '1',                     // "won" sounds like "one"
      'to': '2', 'too': '2',          // "to/too" sounds like "two"
      'tree': '3', 'free': '3',       // "tree/free" sounds like "three"
      'for': '4', 'fore': '4',        // "for/fore" sounds like "four"
      'sex': '6',                     // "sex" sounds like "six"
      'ate': '8', 'ait': '8',         // "ate" sounds like "eight"
      'niner': '9'                    // Military/phonetic "niner"
    };
    for (const [word, digit] of Object.entries(numberWords)) {
      normalizedEmail = normalizedEmail.replace(new RegExp(`\\b${word}\\b`, 'gi'), digit);
    }

    // Step 2.1: Fix common STT letter confusions
    // "sh" before "at" or "@" usually means "8" (eight sounds like "sh" + "t")
    normalizedEmail = normalizedEmail.replace(/\bs\s*h\s+at\b/gi, '8 at');
    normalizedEmail = normalizedEmail.replace(/\bs\s*h\s*@/gi, '8@');
    // "s h" at end of username portion (before domain) likely means "8"
    normalizedEmail = normalizedEmail.replace(/\bs\s+h\s+(at|gmail|yahoo|outlook|hotmail|icloud)\b/gi, '8 $1');

    // Step 2.5: Handle phonetic alphabet ("A as in Apple" -> "a", "B as in Bob" -> "b")
    const phoneticPatterns = [
      // Common phonetic alphabet patterns
      { pattern: /\ba(?:\s+(?:as\s+in|like|for)\s+)?(?:alpha|apple|adam|ant)\b/gi, letter: 'a' },
      { pattern: /\bb(?:\s+(?:as\s+in|like|for)\s+)?(?:bravo|bob|boy|ball)\b/gi, letter: 'b' },
      { pattern: /\bc(?:\s+(?:as\s+in|like|for)\s+)?(?:charlie|cat|car)\b/gi, letter: 'c' },
      { pattern: /\bd(?:\s+(?:as\s+in|like|for)\s+)?(?:delta|david|dog|dan)\b/gi, letter: 'd' },
      { pattern: /\be(?:\s+(?:as\s+in|like|for)\s+)?(?:echo|edward|egg)\b/gi, letter: 'e' },
      { pattern: /\bf(?:\s+(?:as\s+in|like|for)\s+)?(?:foxtrot|frank|fox)\b/gi, letter: 'f' },
      { pattern: /\bg(?:\s+(?:as\s+in|like|for)\s+)?(?:golf|george|go)\b/gi, letter: 'g' },
      { pattern: /\bh(?:\s+(?:as\s+in|like|for)\s+)?(?:hotel|henry|hat)\b/gi, letter: 'h' },
      { pattern: /\bi(?:\s+(?:as\s+in|like|for)\s+)?(?:india|igloo|ice)\b/gi, letter: 'i' },
      { pattern: /\bj(?:\s+(?:as\s+in|like|for)\s+)?(?:juliet|john|jack)\b/gi, letter: 'j' },
      { pattern: /\bk(?:\s+(?:as\s+in|like|for)\s+)?(?:kilo|king|kate)\b/gi, letter: 'k' },
      { pattern: /\bl(?:\s+(?:as\s+in|like|for)\s+)?(?:lima|larry|lion)\b/gi, letter: 'l' },
      { pattern: /\bm(?:\s+(?:as\s+in|like|for)\s+)?(?:mike|mary|man)\b/gi, letter: 'm' },
      { pattern: /\bn(?:\s+(?:as\s+in|like|for)\s+)?(?:november|nancy|no)\b/gi, letter: 'n' },
      { pattern: /\bo(?:\s+(?:as\s+in|like|for)\s+)?(?:oscar|orange)\b/gi, letter: 'o' },
      { pattern: /\bp(?:\s+(?:as\s+in|like|for)\s+)?(?:papa|paul|peter)\b/gi, letter: 'p' },
      { pattern: /\bq(?:\s+(?:as\s+in|like|for)\s+)?(?:quebec|queen)\b/gi, letter: 'q' },
      { pattern: /\br(?:\s+(?:as\s+in|like|for)\s+)?(?:romeo|robert|roger)\b/gi, letter: 'r' },
      { pattern: /\bs(?:\s+(?:as\s+in|like|for)\s+)?(?:sierra|sam|sugar)\b/gi, letter: 's' },
      { pattern: /\bt(?:\s+(?:as\s+in|like|for)\s+)?(?:tango|tom|tiger)\b/gi, letter: 't' },
      { pattern: /\bu(?:\s+(?:as\s+in|like|for)\s+)?(?:uniform|uncle)\b/gi, letter: 'u' },
      { pattern: /\bv(?:\s+(?:as\s+in|like|for)\s+)?(?:victor|victory)\b/gi, letter: 'v' },
      { pattern: /\bw(?:\s+(?:as\s+in|like|for)\s+)?(?:whiskey|william|water)\b/gi, letter: 'w' },
      { pattern: /\bx(?:\s+(?:as\s+in|like|for)\s+)?(?:xray|x-ray)\b/gi, letter: 'x' },
      { pattern: /\by(?:\s+(?:as\s+in|like|for)\s+)?(?:yankee|yellow|yes)\b/gi, letter: 'y' },
      { pattern: /\bz(?:\s+(?:as\s+in|like|for)\s+)?(?:zulu|zebra|zero)\b/gi, letter: 'z' }
    ];

    for (const { pattern, letter } of phoneticPatterns) {
      normalizedEmail = normalizedEmail.replace(pattern, letter);
    }

    // Also handle standalone phonetic words without the letter prefix
    // e.g., "alpha bravo" -> "ab"
    const standalonePhonetic = {
      'alpha': 'a', 'bravo': 'b', 'charlie': 'c', 'delta': 'd', 'echo': 'e',
      'foxtrot': 'f', 'golf': 'g', 'hotel': 'h', 'india': 'i', 'juliet': 'j',
      'kilo': 'k', 'lima': 'l', 'mike': 'm', 'november': 'n', 'oscar': 'o',
      'papa': 'p', 'quebec': 'q', 'romeo': 'r', 'sierra': 's', 'tango': 't',
      'uniform': 'u', 'victor': 'v', 'whiskey': 'w', 'xray': 'x', 'x-ray': 'x',
      'yankee': 'y', 'zulu': 'z'
    };

    for (const [word, letter] of Object.entries(standalonePhonetic)) {
      normalizedEmail = normalizedEmail.replace(new RegExp(`\\b${word}\\b`, 'gi'), letter);
    }

    // Step 3: Handle dash-separated letters (from confirmation read-back)
    // "j-o-h-n-at-gmail-dot-com" -> "john@gmail.com"
    normalizedEmail = normalizedEmail
      .replace(/-at-/gi, '@')
      .replace(/-dot-/gi, '.');

    // Remove remaining dashes between single chars: "j-o-h-n" -> "john"
    let prev = '';
    while (prev !== normalizedEmail) {
      prev = normalizedEmail;
      normalizedEmail = normalizedEmail.replace(/([a-z0-9])-([a-z0-9])/gi, '$1$2');
    }

    // Step 4: Handle spelled-out letters with spaces
    // Protect "at" and common words first
    normalizedEmail = normalizedEmail
      .replace(/\bat\b/gi, '___AT___')
      .replace(/\bdot\b/gi, '___DOT___')
      .replace(/\bgmail\b/gi, '___GMAIL___')
      .replace(/\byahoo\b/gi, '___YAHOO___')
      .replace(/\boutlook\b/gi, '___OUTLOOK___')
      .replace(/\bhotmail\b/gi, '___HOTMAIL___')
      .replace(/\bicloud\b/gi, '___ICLOUD___');

    // Remove spaces between single letters: "j o h n" -> "john"
    prev = '';
    while (prev !== normalizedEmail) {
      prev = normalizedEmail;
      normalizedEmail = normalizedEmail.replace(/\b([a-z0-9])\s+([a-z0-9])\b/gi, '$1$2');
    }

    // Restore placeholders
    normalizedEmail = normalizedEmail
      .replace(/___AT___/g, '@')
      .replace(/___DOT___/g, '.')
      .replace(/___GMAIL___/g, 'gmail')
      .replace(/___YAHOO___/g, 'yahoo')
      .replace(/___OUTLOOK___/g, 'outlook')
      .replace(/___HOTMAIL___/g, 'hotmail')
      .replace(/___ICLOUD___/g, 'icloud');

    // Step 5: Remove remaining spaces and clean up
    normalizedEmail = normalizedEmail.replace(/\s+/g, '');

    // Step 6: Try to extract a valid email
    const emailMatch = normalizedEmail.match(/([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z]{2,})/i);
    if (emailMatch) {
      const email = emailMatch[1].toLowerCase();
      const confirmation = formatEmailForConfirmation(email);

      // Spell out each letter of the username only (no double confirmation)
      // e.g., "john@gmail.com" -> "I have J. O. H. N., at gmail dot com. Is that correct?"
      // e.g., "john42@gmail.com" -> "I have J. O. H. N. four two, at gmail dot com. Is that correct?"
      const emailDomain = email.split('@')[1];
      const domainSpoken = emailDomain.replace('.', ' dot ');

      return {
        reply: `I have ${confirmation.spelling}, at ${domainSpoken}. Is that correct?`,
        mode: "general",
        intent: "appointment",
        collected_data: { email: email, email_pending_confirmation: true }
      };
    }

    // FALLBACK: Re-ask for email instead of letting OpenAI take over
    console.log(`[CPA Fast] APPT FLOW - email not recognized, re-asking. Input: "${lower}"`);
    return {
      reply: `I didn't catch that. What's your email address? You can spell it out letter by letter.`,
      mode: "general",
      intent: "appointment",
      collected_data: {}
    };
  }

  // ============================================================
  // PRIORITY 1.5: EMAIL CONFIRMATION (after email captured, before full confirmation)
  // ============================================================

  if (collectedData.email && collectedData.email_pending_confirmation) {
    // Yes to email confirmation -> proceed to intake questions (Q1: new/returning client)
    // NEW FLOW: first name → last name → phone → email → Q1 → Q2 → Q3 → confirm
    if (/^(yes|yeah|yep|correct|that's right|right|that's correct|yup)\b/i.test(lower)) {
      return {
        reply: `Perfect! Just a few quick questions. Is this your first time filing with us?`,
        mode: "general",
        intent: "appointment",
        collected_data: { email_pending_confirmation: false }  // Clear the flag, proceed to Q1
      };
    }

    // No to email confirmation -> track attempts and ask which part is wrong
    if (/^(no|nope|that's not right|wrong|incorrect|not correct)\b/i.test(lower)) {
      const emailAttempts = (collectedData.email_attempts || 0) + 1;

      // After 3 failed attempts, offer to skip email
      if (emailAttempts >= 3) {
        return {
          reply: "I'm having trouble getting your email right. Would you like to continue without it? We can contact you by phone instead.",
          mode: "general",
          intent: "appointment",
          collected_data: { email_attempts: emailAttempts, email_skip_offered: true, email_pending_confirmation: false }
        };
      }

      return {
        reply: "I apologize. Is it the part before the 'at' sign that's wrong, or the domain after it?",
        mode: "general",
        intent: "appointment",
        collected_data: { email_correction_mode: true, email_attempts: emailAttempts }
      };
    }

    // Handle user response to "skip email" offer
    if (collectedData.email_skip_offered) {
      if (/^(yes|yeah|sure|okay|ok|that's fine|fine|continue)\b/i.test(lower)) {
        // User wants to skip email - use placeholder and proceed to intake questions (Q1)
        return {
          reply: `No problem! Just a few quick questions. Is this your first time filing with us?`,
          mode: "general",
          intent: "appointment",
          collected_data: { email: 'not_provided@placeholder.com', email_pending_confirmation: false, email_skip_offered: false }
        };
      } else if (/^(no|try again|one more|let me try)\b/i.test(lower)) {
        // User wants to try email again - clear all email-related flags for clean restart
        return {
          reply: "Okay, let's try once more. Please spell your email address slowly, letter by letter.",
          mode: "general",
          intent: "appointment",
          collected_data: {
            email: null,
            email_pending_confirmation: false,
            email_skip_offered: false,
            email_attempts: 0,
            email_correction_mode: null,
            email_username_only: null,
            email_domain_only: null,
            email_username: null,
            email_domain: null
          }
        };
      }
    }

    // Handle correction mode - user specifies which part is wrong
    if (collectedData.email_correction_mode) {
      const mentionsBefore = /\b(before|first|name|username|beginning|start)\b/i.test(lower);
      const mentionsAfter = /\b(after|domain|at|gmail|yahoo|end|second)\b/i.test(lower);
      const mentionsBoth = /\b(both|all|whole|everything|whole thing|entire)\b/i.test(lower);

      // Check if user is just spelling their email directly (bypass the "before/after" question)
      const hasEmailChars = /[@.]/.test(lower) || /\b(at|dot|gmail|yahoo|outlook|hotmail)\b/i.test(lower);

      if (hasEmailChars) {
        // User is spelling their email directly - let the email parsing handle it
        // Clear correction mode so it goes through normal email parsing
        console.log(`[CPA Fast] User started spelling email in correction mode, switching to normal email parsing`);
        // Don't return here - let it fall through to email parsing below
      } else if (mentionsBoth) {
        // Both parts wrong - ask for full email again
        return {
          reply: "No problem. Please spell your full email address slowly, letter by letter.",
          mode: "general",
          intent: "appointment",
          collected_data: { email: null, email_pending_confirmation: false, email_correction_mode: false, email_username_only: null, email_domain_only: null, email_username: null, email_domain: null }
        };
      } else if (mentionsBefore) {
        // Save the domain so we can use it when user provides new username
        const currentDomain = collectedData.email ? collectedData.email.split('@')[1] : null;
        return {
          reply: "No problem. What's the part before the 'at' sign? Please spell it slowly.",
          mode: "general",
          intent: "appointment",
          collected_data: { email: null, email_pending_confirmation: false, email_correction_mode: false, email_username_only: true, email_domain: currentDomain }
        };
      } else if (mentionsAfter) {
        // Keep the username, just ask for domain
        const currentUsername = collectedData.email ? collectedData.email.split('@')[0] : '';
        return {
          reply: "Got it. What's the correct email domain? For example, gmail dot com or yahoo dot com.",
          mode: "general",
          intent: "appointment",
          collected_data: { email_pending_confirmation: false, email_correction_mode: false, email_domain_only: true, email_username: currentUsername }
        };
      } else {
        // Unclear - offer to start fresh with full email
        return {
          reply: "Let's start fresh. Please spell your full email address slowly, letter by letter.",
          mode: "general",
          intent: "appointment",
          collected_data: { email: null, email_pending_confirmation: false, email_correction_mode: false }
        };
      }
    }
  }

  // ============================================================
  // PRIORITY 2: CONFIRMATION (when we have all data and intake questions answered)
  // NEW FLOW: first name → last name → email → Q1 → Q2 → Q3 → confirm
  // ============================================================

  if (collectedData.first_name && collectedData.last_name && collectedData.email && !collectedData.email_pending_confirmation && collectedData.referral_source) {
    // Yes to confirmation
    if (/^(yes|yeah|yep|correct|that's right|right|that's correct|yup)\b/i.test(lower)) {
      // Format the appointment time from user's selected slot (preferred_time) or earliest slot
      let appointmentInfo = '';
      let confirmData = { confirmed: true };

      if (collectedData.preferred_time) {
        const apptDate = new Date(collectedData.preferred_time);
        const dateStr = apptDate.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
        const timeStr = apptDate.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
        appointmentInfo = ` for ${dateStr} at ${timeStr}`;
        // preferred_time already set, just confirm
      } else if (flow.earliestSlot) {
        // CRITICAL: Also SET the preferred_time, not just display it!
        const slot = flow.earliestSlot;
        const apptDate = parseSlotDate(slot);
        const dateStr = apptDate.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
        const timeStr = apptDate.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
        appointmentInfo = ` for ${dateStr} at ${timeStr}`;
        // SET the preferred_time from earliestSlot
        confirmData.preferred_date = slot.date || null;
        confirmData.preferred_time = buildSlotISODateTime(slot);
        console.log(`[CPA Fast] Setting preferred_time from earliestSlot at confirmation: ${confirmData.preferred_time}`);
      }
      return {
        reply: `Perfect! Your appointment${appointmentInfo} is booked. You'll receive a confirmation shortly. Thanks for calling Ahad and Co!`,
        mode: "general",
        intent: "appointment",
        collected_data: confirmData
      };
    }

    // No to confirmation - need to correct
    if (/^(no|nope|that's not right|wrong|incorrect|not correct)\b/i.test(lower)) {
      return {
        reply: "I apologize. Let me get your information again. What's your first name?",
        mode: "general",
        intent: "appointment",
        collected_data: { first_name: null, last_name: null, email: null, is_new_client: null, tax_type: null, referral_source: null }  // Reset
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

  // IMPORTANT: Skip initial flow handlers when in message flow
  // Otherwise "help with taxes" in user's message would trigger appointment booking!
  if ((step === 'initial' || step === 'check_availability') && !isMessageFlowActive) {
    // Greetings - ONLY match short, pure greetings (not "hi, I need help with taxes")
    // Match: "hi", "hello", "hey there", "good morning"
    // DON'T match: "hi I need help", "hello this is John"
    if (/^(hi|hello|hey|good morning|good afternoon|good evening)(\s*(there)?)?[.!]?$/i.test(lower)) {
      // CRITICAL: Don't repeat the greeting if already given
      // The greeting is given once at the start - don't repeat it
      if (session?.greetingGiven) {
        return {
          reply: "How can I help you today?",
          mode: "general",
          intent: "appointment",
          collected_data: {}
        };
      }
      return {
        reply: "Thanks for calling Ahad and Co CPA firm. How can I help you today?",
        mode: "general",
        intent: "appointment",
        collected_data: {}
      };
    }

    // "Talk to someone" / "speak to staff" / "speak to a human" - all get "No one is available" response
    // Escalation (call transfer) is only for "manager" / "supervisor" (handled by detectManualEscalation in voice.js)
    if (/\b(talk|speak|chat)\s*(to|with)\s*(an?\s+)?(someone|somebody|staff|person|people|human|agent|representative|accountant|cpa)\b/i.test(lower) ||
        /\b(real\s*person|human\s*being|live\s*agent)\b/i.test(lower) ||
        /\b(can\s*i\s*speak|can\s*i\s*talk|is\s*anyone\s*available|is\s*anybody\s*there)\b/i.test(lower) ||
        /\b(like\s*to\s*speak|like\s*to\s*talk|want\s*to\s*speak|want\s*to\s*talk)\b/i.test(lower) ||
        /\b(speak|talk)\s*(to|with)\s*a\s*(hud|heart|hood|hub)\b/i.test(lower) ||
        /\b(here\s*to\s*speak|here\s*to\s*talk|here\s*to\s*chat)\b/i.test(lower) ||
        /\b(speak|talk)\s*(to|with)\s*(mr|mrs|ms|dr|miss|sir)\.?\s+\w+/i.test(lower)) {
      console.log(`[CPA Fast] User wants to talk to someone - offering message or appointment`);
      return {
        reply: "No one is available currently. Our office hours are Monday through Friday, 10 AM to 6 PM. Would you like to leave a message or make an appointment?",
        mode: "general",
        intent: "appointment",
        collected_data: {}
      };
    }

    // Earliest/soonest/first available appointment request - offer the earliest slot directly
    if (/\b(earliest|soonest|first\s*available|next\s*available)\b/i.test(lower) && flow.earliestSlot) {
      const slot = flow.earliestSlot;
      const date = parseSlotDate(slot);
      const isoDateTime = buildSlotISODateTime(slot);
      const dateStr = date.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
      const timeStr = date.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });

      console.log(`[CPA Fast] User asked for earliest - offering ${dateStr} at ${timeStr} (pending confirmation)`);

      // IMPORTANT: Use pending_slot instead of preferred_time
      // This prevents Q1 handler from matching "Yes" as a Q1 answer
      // preferred_time is only set when user CONFIRMS the slot
      return {
        reply: `The earliest available appointment is ${dateStr} at ${timeStr}. Does that work for you?`,
        mode: "general",
        intent: "appointment",
        collected_data: {
          pending_slot: {
            date: slot.date,
            time: slot.time,
            startTime: slot.startTime,
            isoDateTime: isoDateTime,
            dateStr: dateStr,
            timeStr: timeStr
          }
        }
      };
    }

    // Appointment request
    // Note: Don't use \b after tax patterns since "taxes" won't match
    if (/\b(appointment|schedule|book|consultation)\b|help.*tax|file.*tax|need.*tax/i.test(lower)) {
      console.log(`[CPA Fast] Appointment request detected: "${lower}"`);
      console.log(`[CPA Fast] flow.earliestSlot: ${flow.earliestSlot ? JSON.stringify(flow.earliestSlot) : 'NULL'}`);
      console.log(`[CPA Fast] flow.slotsLoaded: ${flow.slotsLoaded}, flow.availabilityChecked: ${flow.availabilityChecked}`);

      // Check if user mentioned a specific date/time
      const mentionedSpecificTime = /\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday|this week|next week|\d{1,2}\s*(am|pm))\b/i.test(lower);

      if (mentionedSpecificTime && flow.availableSlots && flow.availableSlots.length > 0) {
        // User mentioned a specific time - try to match it (handled below in day/time section)
        // Let the day/time matching logic handle this
        console.log(`[CPA Fast] User mentioned specific time, deferring to day/time matcher`);
        return null;
      }

      // General appointment request - offer earliest slot directly
      if (flow.earliestSlot) {
        const slot = flow.earliestSlot;
        const date = parseSlotDate(slot);
        const isoDateTime = buildSlotISODateTime(slot);
        const dateStr = date.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
        const timeStr = date.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });

        console.log(`[CPA Fast] Appointment request - offering earliest: ${dateStr} at ${timeStr}`);

        return {
          reply: `I'd be happy to help! The earliest available appointment is ${dateStr} at ${timeStr}. Does that work for you?`,
          mode: "general",
          intent: "appointment",
          collected_data: {
            pending_slot: {
              date: slot.date,
              time: slot.time,
              startTime: slot.startTime,
              isoDateTime: isoDateTime,
              dateStr: dateStr,
              timeStr: timeStr
            }
          }
        };
      }

      // Fallback if no slots available
      return {
        reply: "I'd be happy to schedule a consultation, but I'm not seeing any available appointments right now. Would you like to leave a message instead?",
        mode: "general",
        intent: "appointment",
        collected_data: {}
      };
    }

    // Yes to offered slot - FIRST check for pending_slot (user confirming an offered slot)
    // This MUST come before any Q1 handling to prevent "Yes" being matched as Q1 answer
    if (/^(yes|yeah|yep|sure|okay|ok|that works|sounds good|perfect|great)\b/i.test(lower)) {
      // CRITICAL: Check pending_slot FIRST - user confirming an offered slot
      // This prevents the Q1 handler from matching "Yes" as "yes I'm a new client"
      if (collectedData.pending_slot && !collectedData.preferred_time) {
        const slot = collectedData.pending_slot;
        console.log(`[CPA Fast] User confirmed pending slot: ${slot.dateStr} at ${slot.timeStr}`);
        return {
          reply: "Great! Can I get your first name?",
          mode: "general",
          intent: "appointment",
          collected_data: {
            preferred_date: slot.date || null,
            preferred_time: slot.isoDateTime || buildSlotISODateTime(slot),
            pending_slot: null  // Clear the pending slot - it's now confirmed
          }
        };
      }

      // If we already have a preferred time (slot already confirmed), Q1 was already asked
      // This means "Yes" is answering Q1 - let Q1 handler below process it
      if (collectedData.preferred_time) {
        // Let the Q1 handler below process this
        // Don't return here - fall through to Q1 handling
      } else if (flow.earliestSlot) {
        // No pending_slot and no preferred_time - offer earliest and set as pending
        const slot = flow.earliestSlot;
        const date = parseSlotDate(slot);
        const isoDateTime = buildSlotISODateTime(slot);
        const dateStr = date.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
        const timeStr = date.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });

        return {
          reply: `The earliest available appointment is ${dateStr} at ${timeStr}. Does that work for you?`,
          mode: "general",
          intent: "appointment",
          collected_data: {
            pending_slot: {
              date: slot.date,
              time: slot.time,
              startTime: slot.startTime,
              isoDateTime: isoDateTime,
              dateStr: dateStr,
              timeStr: timeStr
            }
          }
        };
      }
    }

    // User asking for OTHER options / alternatives
    // Handles: "any other time", "something else", "different time", "what else", "other options"
    if (/\b(other|else|different|another|alternative|more options?|besides|instead)\b/i.test(lower) ||
        /\bwhat else\b/i.test(lower) ||
        /\bnot (that|this|wednesday|monday|tuesday|thursday|friday|10|11|12|1|2|3|4|5)\b/i.test(lower)) {

      if (flow.availableSlots && flow.availableSlots.length > 0) {
        // Get current preferred time to skip it
        const currentPreferred = collectedData.preferred_time;
        let currentPreferredDate = null;
        if (currentPreferred && currentPreferred.includes('T')) {
          currentPreferredDate = new Date(currentPreferred);
        }

        // Filter out the currently offered slot and get alternatives
        let alternatives = flow.availableSlots.filter(slot => {
          const slotDate = parseSlotDate(slot);

          // Skip invalid dates
          if (isNaN(slotDate.getTime())) return false;

          // Skip the currently offered slot (if we know it)
          if (currentPreferredDate) {
            const sameTime = slotDate.getTime() === currentPreferredDate.getTime();
            if (sameTime) return false;
          }

          return true;
        });

        // Group by day and get variety - show slots from different days
        const slotsByDay = {};
        for (const slot of alternatives) {
          const slotDate = parseSlotDate(slot);
          const dayKey = slotDate.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long' });
          if (!slotsByDay[dayKey]) {
            slotsByDay[dayKey] = [];
          }
          slotsByDay[dayKey].push(slot);
        }

        // Pick 1-2 slots from each of the first 3 different days
        const diverseSlots = [];
        const dayKeys = Object.keys(slotsByDay);
        for (let i = 0; i < Math.min(3, dayKeys.length); i++) {
          const daySlots = slotsByDay[dayKeys[i]];
          // Add first slot from each day
          diverseSlots.push(daySlots[0]);
          // Add a later slot if available (to show range)
          if (daySlots.length > 2) {
            diverseSlots.push(daySlots[Math.floor(daySlots.length / 2)]);
          }
        }

        if (diverseSlots.length > 0) {
          // Format alternatives nicely
          const optionsList = diverseSlots.slice(0, 5).map(slot => {
            const slotDate = parseSlotDate(slot);
            const dateStr = slotDate.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
            const timeStr = slotDate.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
            return `${dateStr} at ${timeStr}`;
          });

          return {
            reply: `Here are some other options: ${optionsList.join(', ')}. Which one works for you?`,
            mode: "general",
            intent: "appointment",
            collected_data: {
              _offered_slots: diverseSlots.slice(0, 5).map(s => ({
                date: s.date,
                time: s.time,
                startTime: s.startTime
              })),
              preferred_time: null, // Clear previous suggestion
              preferred_date: null
            }
          };
        }
      }

      // No alternatives available
      return {
        reply: "I'm sorry, those are all the available times I have. Would any of them work, or would you prefer to leave a message for the office?",
        mode: "general",
        intent: "appointment",
        collected_data: {}
      };
    }

    // Check if user is selecting from previously offered alternatives
    // This handles: "10:30" or "the 10:30" after AI offered "I have openings at 10:00 AM, 10:15 AM, 10:30 AM"
    if (collectedData._offered_slots && collectedData._offered_slots.length > 0) {
      // User might say just a time like "10:30", "the 10:30 one", "10:30 works"
      const timeSelectMatch = lower.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\b/i);
      if (timeSelectMatch) {
        let hour = parseInt(timeSelectMatch[1], 10);
        const minutes = timeSelectMatch[2] ? parseInt(timeSelectMatch[2], 10) : 0;
        const ampm = timeSelectMatch[3]?.toLowerCase();

        // Convert to 24-hour format
        if (ampm === 'pm' && hour < 12) hour += 12;
        if (ampm === 'am' && hour === 12) hour = 0;
        // If no am/pm and hour is 1-6, assume PM (business hours)
        if (!ampm && hour >= 1 && hour <= 6) hour += 12;

        // Find matching slot from offered alternatives
        const matchingSlot = collectedData._offered_slots.find(slot => {
          const slotDate = parseSlotDate(slot);
          const slotHour = slotDate.getHours();
          const slotMinutes = slotDate.getMinutes();
          return slotHour === hour && slotMinutes === minutes;
        });

        if (matchingSlot) {
          const dateForDisplay = parseSlotDate(matchingSlot);
          const isoDateTime = buildSlotISODateTime(matchingSlot);
          const dateStr = dateForDisplay.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
          const timeStr = dateForDisplay.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });

          return {
            reply: `Perfect, ${dateStr} at ${timeStr}. Can I get your first name?`,
            mode: "general",
            intent: "appointment",
            collected_data: {
              preferred_date: matchingSlot.date || null,
              preferred_time: isoDateTime,
              _offered_slots: null,  // Clear the offered slots
              _offered_day: null
            }
          };
        }
      }
    }

    // Day/time mentioned - check against GHL availability
    // Include specific date patterns like "February 16", "Feb 16", "2/16", "the 16th"
    const datePatternMatch = /\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday|this week|next week|morning|afternoon|\d{1,2}\s*(am|pm)?)\b/i.test(lower) ||
      /\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\s+\d{1,2}/i.test(lower) ||
      /\b\d{1,2}\/\d{1,2}/i.test(lower) ||
      /\bthe\s+\d{1,2}(st|nd|rd|th)\b/i.test(lower);

    if (datePatternMatch) {
      // If we have GHL availability, check if requested time is available
      if (flow.availableSlots && flow.availableSlots.length > 0) {
        // Parse requested day
        const dayMatch = lower.match(/\b(today|tomorrow|monday|tuesday|wednesday|thursday|friday)\b/i);
        // Parse requested time (e.g., "3 pm", "3pm", "15", "3")
        const timeMatch = lower.match(/\b(\d{1,2})\s*(am|pm)?\b/i);
        const morningAfternoon = lower.match(/\b(morning|afternoon)\b/i);

        // Parse specific date (February 16, Feb 16, 2/16, the 16th)
        const monthNames = {
          'january': 0, 'jan': 0, 'february': 1, 'feb': 1, 'march': 2, 'mar': 2,
          'april': 3, 'apr': 3, 'may': 4, 'june': 5, 'jun': 5, 'july': 6, 'jul': 6,
          'august': 7, 'aug': 7, 'september': 8, 'sep': 8, 'october': 9, 'oct': 9,
          'november': 10, 'nov': 10, 'december': 11, 'dec': 11
        };

        let requestedDay = null;
        let requestedHour = null;
        let requestedSpecificDate = null; // YYYY-MM-DD format for exact date matching

        // Try to parse specific date patterns
        // Pattern 1: "February 16", "Feb 16", "february 16th"
        const monthDayMatch = lower.match(/\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\s+(\d{1,2})(?:st|nd|rd|th)?\b/i);
        // Pattern 2: "2/16", "02/16"
        const slashDateMatch = lower.match(/\b(\d{1,2})\/(\d{1,2})\b/);
        // Pattern 3: "the 16th", "the 16"
        const theNthMatch = lower.match(/\bthe\s+(\d{1,2})(?:st|nd|rd|th)?\b/i);

        const now = new Date();
        const currentYear = now.getFullYear();

        if (monthDayMatch) {
          const monthName = monthDayMatch[1].toLowerCase();
          const day = parseInt(monthDayMatch[2], 10);
          const month = monthNames[monthName];
          if (month !== undefined && day >= 1 && day <= 31) {
            // Build date - use current year or next year if month has passed
            let year = currentYear;
            const testDate = new Date(year, month, day);
            if (testDate < now) {
              year = currentYear + 1; // Date is in the past, use next year
            }
            requestedSpecificDate = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            console.log(`[CPA Fast] Parsed specific date: "${monthDayMatch[0]}" -> ${requestedSpecificDate}`);
          }
        } else if (slashDateMatch) {
          const month = parseInt(slashDateMatch[1], 10) - 1; // 0-indexed
          const day = parseInt(slashDateMatch[2], 10);
          if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
            let year = currentYear;
            const testDate = new Date(year, month, day);
            if (testDate < now) {
              year = currentYear + 1;
            }
            requestedSpecificDate = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            console.log(`[CPA Fast] Parsed specific date: "${slashDateMatch[0]}" -> ${requestedSpecificDate}`);
          }
        } else if (theNthMatch) {
          // "the 16th" - assume current or next month
          const day = parseInt(theNthMatch[1], 10);
          if (day >= 1 && day <= 31) {
            // Find the next occurrence of this day
            let testDate = new Date(now.getFullYear(), now.getMonth(), day);
            if (testDate < now) {
              // Day has passed this month, try next month
              testDate = new Date(now.getFullYear(), now.getMonth() + 1, day);
            }
            requestedSpecificDate = testDate.toISOString().split('T')[0];
            console.log(`[CPA Fast] Parsed specific date: "${theNthMatch[0]}" -> ${requestedSpecificDate}`);
          }
        }

        // Determine the day (day of week)
        if (requestedSpecificDate) {
          // We have a specific date, get its day of week
          const specificDate = new Date(requestedSpecificDate + 'T12:00:00');
          requestedDay = specificDate.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long' }).toLowerCase();
          console.log(`[CPA Fast] Specific date ${requestedSpecificDate} is a ${requestedDay}`);
        } else if (dayMatch) {
          const dayWord = dayMatch[1].toLowerCase();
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
        if (timeMatch && !monthDayMatch && !slashDateMatch) {
          // Only parse as time if it's not part of a date pattern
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

        // Search for matching slots
        let matchingSlots = [];
        for (const slot of flow.availableSlots) {
          const slotDate = parseSlotDate(slot);
          const slotDateStr = slot.date || slotDate.toISOString().split('T')[0]; // YYYY-MM-DD
          const slotDay = slotDate.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long' }).toLowerCase();
          const slotHour = parseInt(slotDate.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', hour12: false }), 10);

          // Check if specific date matches (exact date match)
          const specificDateMatches = !requestedSpecificDate || slotDateStr === requestedSpecificDate;
          // Check if day matches (if specified and no specific date)
          const dayMatches = requestedSpecificDate ? specificDateMatches : (!requestedDay || slotDay === requestedDay);
          // Check if hour matches (if specified) - allow +/- 1 hour flexibility
          const hourMatches = !requestedHour || (slotHour >= requestedHour - 1 && slotHour <= requestedHour + 1);

          if (dayMatches && hourMatches) {
            matchingSlots.push(slot);
          }
        }

        const matchingSlot = matchingSlots[0]; // Take first match

        if (matchingSlot) {
          // Found a matching slot - offer it with pending_slot pattern
          const dateForDisplay = parseSlotDate(matchingSlot);
          const isoDateTime = buildSlotISODateTime(matchingSlot);

          const dateStr = dateForDisplay.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
          const timeStr = dateForDisplay.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });

          console.log(`[CPA Fast] Offering matched slot: ${dateStr} at ${timeStr} (pending confirmation)`);

          // IMPORTANT: Use pending_slot, NOT preferred_time
          // preferred_time is only set when user CONFIRMS the slot
          return {
            reply: `I have an opening on ${dateStr} at ${timeStr}. Would that work for you?`,
            mode: "general",
            intent: "appointment",
            collected_data: {
              pending_slot: {
                date: matchingSlot.date,
                time: matchingSlot.time,
                startTime: matchingSlot.startTime,
                isoDateTime: isoDateTime,
                dateStr: dateStr,
                timeStr: timeStr
              }
            }
          };
        } else {
          // No matching slot - find available times on the requested day or suggest alternatives
          let alternativeSlots = [];

          // If they requested a specific date, filter by that exact date first
          if (requestedSpecificDate) {
            alternativeSlots = flow.availableSlots.filter(slot => {
              const slotDateStr = slot.date || parseSlotDate(slot).toISOString().split('T')[0];
              return slotDateStr === requestedSpecificDate;
            }).slice(0, 5); // Get up to 5 slots on that specific date
            console.log(`[CPA Fast] Found ${alternativeSlots.length} slots on specific date ${requestedSpecificDate}`);
          }

          // If no specific date or no slots on specific date, try day of week
          if (alternativeSlots.length === 0 && requestedDay) {
            alternativeSlots = flow.availableSlots.filter(slot => {
              const slotDate = parseSlotDate(slot);
              const slotDay = slotDate.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long' }).toLowerCase();
              return slotDay === requestedDay;
            }).slice(0, 3); // Get up to 3 slots on that day
          }

          if (alternativeSlots.length > 0) {
            // Offer times on the day/date they requested
            const firstSlotDate = parseSlotDate(alternativeSlots[0]);
            let dayLabel;
            if (requestedSpecificDate) {
              // Use full date for specific date requests
              dayLabel = firstSlotDate.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
            } else {
              dayLabel = requestedDay.charAt(0).toUpperCase() + requestedDay.slice(1);
            }
            const times = alternativeSlots.map(slot => {
              return parseSlotDate(slot).toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });
            });

            // Save the alternatives so we can match when user selects one
            return {
              reply: `On ${dayLabel} I have openings at ${times.join(', ')}. Which time works for you?`,
              mode: "general",
              intent: "appointment",
              collected_data: {
                _offered_day: requestedDay,
                _offered_date: requestedSpecificDate,
                _offered_slots: alternativeSlots.map(s => ({
                  date: s.date,
                  time: s.time,
                  startTime: s.startTime
                }))
              }
            };
          } else {
            // No slots on requested day/date - suggest nearest available
            const slot = flow.earliestSlot;
            const date = parseSlotDate(slot);
            const isoDateTime = buildSlotISODateTime(slot);
            const dateStr = date.toLocaleDateString('en-US', { timeZone: 'America/New_York', weekday: 'long', month: 'long', day: 'numeric' });
            const timeStr = date.toLocaleTimeString('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: '2-digit' });

            // Build appropriate "no availability" message
            let noAvailMsg;
            if (requestedSpecificDate) {
              const requestedDateObj = new Date(requestedSpecificDate + 'T12:00:00');
              const requestedDateStr = requestedDateObj.toLocaleDateString('en-US', { month: 'long', day: 'numeric' });
              noAvailMsg = `I'm sorry, we're fully booked on ${requestedDateStr}. The next opening is ${dateStr} at ${timeStr}. Would that work?`;
            } else {
              noAvailMsg = `I'm sorry, we don't have availability then. The next opening is ${dateStr} at ${timeStr}. Would that work?`;
            }

            // Save as pending_slot so "yes" confirmation works properly
            console.log(`[CPA Fast] Offering alternative slot: ${dateStr} at ${timeStr} (pending confirmation)`);

            return {
              reply: noAvailMsg,
              mode: "general",
              intent: "appointment",
              collected_data: {
                pending_slot: {
                  date: slot.date,
                  time: slot.time,
                  startTime: slot.startTime,
                  isoDateTime: isoDateTime,
                  dateStr: dateStr,
                  timeStr: timeStr
                }
              }
            };
          }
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

    // No / decline to offered slot
    if (/^(no|nope|not right now|not today|maybe later|i'm good|no thanks)\b/i.test(lower)) {
      // Check if they're declining an offered slot
      if (collectedData.pending_slot) {
        // They don't want the offered slot - ask what day/time works for them
        return {
          reply: "No problem! What day and time would work better for you?",
          mode: "general",
          intent: "appointment",
          collected_data: { pending_slot: null }  // Clear the declined slot
        };
      }
      // General decline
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

  // Be careful with "thanks" - it could be TTS echo of AI greeting "Thanks for calling..."
  // Only match if it's a clear goodbye, not "thanks for calling" which is the AI's own greeting
  const isGoodbye = /^(goodbye|bye|that's all|have a good|take care)\b/i.test(lower) ||
    /^thank(s| you)\b(?! for calling)/i.test(lower);  // "thanks" or "thank you" but NOT "thanks for calling"

  if (isGoodbye) {
    return {
      reply: "Thanks for calling Ahad and Co. Have a great day!",
      mode: "general",
      intent: "end",
      collected_data: {}
    };
  }

  // ============================================================
  // PRIORITY 6: MESSAGE FLOW - Step-by-step info collection
  // Flow: first_name → last_name → phone → email → record message
  // ============================================================

  // Check if we're in message flow - use multiple indicators since session may not persist perfectly
  const messageFlow = session?.cpaMessageFlow || {};
  const messageData = messageFlow.collectedData || {};

  // More robust message flow detection - check multiple indicators
  const hasMessageSpecificData = messageData.msg_is_new_client !== undefined ||
    messageData.msg_reason ||
    messageData.msg_referral ||
    messageData.awaiting_message ||
    messageData.message_content ||
    messageData.message_captured;

  const isInMessageFlow = session?.cpaIntent === 'message' ||
    messageFlow.step ||
    hasMessageSpecificData ||
    // If we have name/phone/email in message flow but no appointment data, assume message flow
    (messageData.first_name && !session?.cpaAppointmentFlow?.collectedData?.first_name);

  // Debug logging for message flow state
  console.log(`[CPA Fast] Message flow check - cpaIntent: ${session?.cpaIntent}, flowStep: ${messageFlow.step}, hasSpecificData: ${hasMessageSpecificData}, isInMessageFlow: ${isInMessageFlow}`);
  if (isInMessageFlow) {
    console.log(`[CPA Fast] MESSAGE FLOW - first_name=${messageData.first_name || 'null'}, last_name=${messageData.last_name || 'null'}, phone=${messageData.phone || 'null'}, email=${messageData.email || 'null'}, msg_referral=${messageData.msg_referral || 'null'}, awaiting=${messageData.awaiting_message || false}, captured=${messageData.message_captured || false}`);
  }

  // TRIGGER: User wants to leave a message
  if (/\b(leave.*message|take.*message|voice ?mail)\b/i.test(lower) ||
      (/\bmessage\b/i.test(lower) && !isInMessageFlow)) {
    // Initialize message flow in session
    if (!session.cpaMessageFlow) {
      session.cpaMessageFlow = {
        step: 'collect_info',
        collectedData: {},
        ghlContactId: null
      };
    }
    session.cpaIntent = 'message';
    return {
      reply: "I'd be happy to take a message. Can I get your first name?",
      mode: "message",
      intent: "message",
      collected_data: {}
    };
  }

  // MESSAGE FLOW: Collect first name
  if (isInMessageFlow && !messageData.first_name) {
    const extracted = extractName(lower);

    if (extracted) {
      const firstNameLower = extracted.firstName?.toLowerCase();
      const lastNameLower = extracted.lastName?.toLowerCase();
      const isDuplicateName = extracted.lastName && firstNameLower === lastNameLower;

      if (extracted.lastName && !isDuplicateName) {
        // Got both names
        return {
          reply: `Thanks ${extracted.firstName} ${extracted.lastName}. What's the best phone number to reach you?`,
          mode: "message",
          intent: "message",
          collected_data: { first_name: extracted.firstName, last_name: extracted.lastName }
        };
      } else {
        // Only first name
        return {
          reply: `Thanks ${extracted.firstName}! And your last name?`,
          mode: "message",
          intent: "message",
          collected_data: { first_name: extracted.firstName }
        };
      }
    }

    // FALLBACK: Re-ask for first name instead of letting OpenAI take over
    console.log(`[CPA Fast] MESSAGE FLOW - first name not recognized, re-asking. Input: "${lower}"`);
    return {
      reply: `I didn't catch that. What's your first name?`,
      mode: "message",
      intent: "message",
      collected_data: {}
    };
  }

  // MESSAGE FLOW: Collect last name
  if (isInMessageFlow && messageData.first_name && !messageData.last_name) {
    // First, strip any name spelling from the input
    // "Green g r e n" -> "Green", "Shams s h a m s" -> "Shams"
    const strippedLower = stripNameSpelling(lower);
    console.log(`[CPA Fast] MESSAGE FLOW last name - original: "${lower}", after strip: "${strippedLower}"`);

    const notNames = ['yes', 'no', 'hi', 'hello', 'sure', 'okay', 'yeah', 'ok', 'thanks', 'thank', 'please', 'my', 'is', 'it', 'its', 'name', 'last'];

    // PRIORITY 1: Extract last name from "my last name is X" or "it's X" patterns
    // "my last name is troy" -> "troy"
    // "it's shams" -> "shams"
    const explicitLastName = strippedLower.match(/(?:my\s+)?(?:last\s+)?name\s+is\s+([a-z]+)/i) ||
                             strippedLower.match(/^it'?s\s+([a-z]+)$/i);
    if (explicitLastName) {
      const lastName = explicitLastName[1].charAt(0).toUpperCase() + explicitLastName[1].slice(1).toLowerCase();
      if (!notNames.includes(lastName.toLowerCase())) {
        console.log(`[CPA Fast] MESSAGE FLOW - extracted last name from phrase: "${lastName}"`);
        return {
          reply: `Great, ${messageData.first_name} ${lastName}. What's the best phone number to reach you?`,
          mode: "message",
          intent: "message",
          collected_data: { last_name: lastName }
        };
      }
    }

    // PRIORITY 2: Simple name match - just the name itself
    const lastNameMatch = strippedLower.match(/^([a-z]{2,}(?:\s+[a-z]{2,})?)$/i);

    if (lastNameMatch) {
      let words = lastNameMatch[1].split(/\s+/);
      // Filter out common filler words
      let cleanWords = words.filter(w => !notNames.includes(w.toLowerCase()));

      // DUPLICATE DETECTION: "Khan Khan" -> "Khan" (user repeated the name)
      if (cleanWords.length === 2 && cleanWords[0].toLowerCase() === cleanWords[1].toLowerCase()) {
        console.log(`[CPA Fast] MESSAGE FLOW - ignoring duplicate last name "${cleanWords[0]}"`);
        cleanWords = [cleanWords[0]];
      }

      if (cleanWords.length > 0 && cleanWords.length <= 2) {
        const lastName = cleanWords.map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()).join(' ');
        return {
          reply: `Great, ${messageData.first_name} ${lastName}. What's the best phone number to reach you?`,
          mode: "message",
          intent: "message",
          collected_data: { last_name: lastName }
        };
      }
    }

    // Check if user gave phone number instead
    const digitsOnly = lower.replace(/[^0-9]/g, '');
    if (digitsOnly.length >= 7) {
      return {
        reply: `Before we get your phone number, I need your last name. What's your last name?`,
        mode: "message",
        intent: "message",
        collected_data: {}
      };
    }

    // FALLBACK: Re-ask for last name instead of letting OpenAI take over
    console.log(`[CPA Fast] MESSAGE FLOW - last name not recognized, re-asking. Input: "${lower}"`);
    return {
      reply: `I didn't catch that. What's your last name?`,
      mode: "message",
      intent: "message",
      collected_data: {}
    };
  }

  // MESSAGE FLOW: Collect phone number
  if (isInMessageFlow && messageData.last_name && !messageData.phone) {
    // CORRECTION DETECTION: User says "No, last name is X" to fix their last name
    // Pattern: starts with "no" + "last name is" + name
    const lastNameCorrectionMatch = lower.match(/^(?:no+[,.\s]*)+(?:my\s+)?last\s*name\s*(?:is|was)?\s+(.+)/i);
    if (lastNameCorrectionMatch) {
      let newLastName = lastNameCorrectionMatch[1].trim();
      // Strip any name spelling: "Haq h a q" -> "Haq"
      newLastName = stripNameSpelling(newLastName);
      // Clean up punctuation
      newLastName = newLastName.replace(/[.,!?]+$/, '').trim();
      // Extract just the name words (in case there's extra text)
      const nameWords = newLastName.match(/^([a-z]+(?:\s+[a-z]+)?)/i);
      if (nameWords) {
        const lastName = nameWords[1].split(/\s+/).map(w =>
          w.charAt(0).toUpperCase() + w.slice(1).toLowerCase()
        ).join(' ');
        console.log(`[CPA Fast] MESSAGE FLOW - last name correction detected: "${lower}" -> "${lastName}"`);
        return {
          reply: `Got it, ${messageData.first_name} ${lastName}. What's the best phone number to reach you?`,
          mode: "message",
          intent: "message",
          collected_data: { last_name: lastName }
        };
      }
    }

    // Extract phone number
    const digitsOnly = lower.replace(/[^0-9]/g, '');

    if (digitsOnly.length >= 10) {
      const phone = digitsOnly.slice(-10);
      const formatted = `(${phone.slice(0,3)}) ${phone.slice(3,6)}-${phone.slice(6)}`;
      return {
        reply: `Got it, ${formatted}. And your email address? You can spell it out letter by letter.`,
        mode: "message",
        intent: "message",
        collected_data: { phone: phone }
      };
    }

    // Handle spoken phone numbers
    const spokenDigits = parseSpokenPhoneNumber(lower);
    if (spokenDigits && spokenDigits.length >= 10) {
      const phone = spokenDigits.slice(-10);
      const formatted = `(${phone.slice(0,3)}) ${phone.slice(3,6)}-${phone.slice(6)}`;
      return {
        reply: `Got it, ${formatted}. And your email address? You can spell it out letter by letter.`,
        mode: "message",
        intent: "message",
        collected_data: { phone: phone }
      };
    }

    // If they say skip or no email
    if (/\b(skip|no email|don't have|none)\b/i.test(lower)) {
      return {
        reply: `No problem. Go ahead and leave your message now. Say "done" when you're finished.`,
        mode: "message",
        intent: "message",
        collected_data: { email: 'skipped', awaiting_message: true }
      };
    }

    // FALLBACK: Re-ask for phone number instead of letting OpenAI take over
    // This prevents OpenAI from generating "leave your message" prematurely
    console.log(`[CPA Fast] MESSAGE FLOW - phone not recognized, re-asking. Input: "${lower}"`);
    return {
      reply: `I didn't catch that. What's your phone number? You can say the digits one at a time.`,
      mode: "message",
      intent: "message",
      collected_data: {}
    };
  }

  // MESSAGE FLOW: Collect email (use Deepgram for better transcription)
  if (isInMessageFlow && messageData.phone && !messageData.email) {
    // Skip email if user says so - go directly to message prompt
    if (/\b(skip|no email|don't have|none)\b/i.test(lower) && lower.length < 20) {
      return {
        reply: `No problem. Go ahead and leave your message now. Say "done" when you're finished.`,
        mode: "message",
        intent: "message",
        collected_data: { email: 'skipped', awaiting_message: true }
      };
    }

    // Check for Deepgram transcript (better quality for spelled email)
    const deepgramTranscript = session?.deepgramEmailTranscript;
    const transcriptToUse = deepgramTranscript || lower;

    // ALWAYS use normalizeEmail - it handles both spelled-out ("a q i b at gmail dot com")
    // AND regular emails ("saqib@gmail.com"). The direct regex was incorrectly
    // matching partial emails like "8@gmail.com" from "a q i b s h a m s 8@gmail.com"
    if (transcriptToUse.includes('at') || transcriptToUse.includes('@') || /\b(dot|period|gmail|yahoo|outlook|hotmail|icloud)\b/i.test(transcriptToUse)) {
      // Strip leading TTS echo/misrecognition - ONLY vowels at start
      // "e o S a q I b shams8@gmail.com" -> "S a q I b shams8@gmail.com"
      // "i i faeedins.ter@gmail.com" -> "faeedins.ter@gmail.com"
      // The "e o" comes from: AI saying "email" bleeding over, OR Deepgram mishearing
      // CRITICAL: Only strip VOWELS (a,e,i,o,u) - consonants are likely part of the email!
      // "s a e e d" should NOT have "s" stripped - it's the first letter of the username
      let collapsed = transcriptToUse;
      let strippedLetters = [];

      // Strip up to 3 leading VOWELS only (common TTS echo: "e", "i", "o", "a")
      // Examples: "e saqib@gmail.com" -> "saqib@gmail.com"
      //           "i i test@gmail.com" -> "test@gmail.com"
      // But: "s a e e d@gmail.com" keeps "s" (consonant = part of email)
      for (let i = 0; i < 3; i++) {
        // Only match leading vowels followed by space
        const echoMatch = collapsed.match(/^([aeiouAEIOU])\s+/);
        if (echoMatch) {
          strippedLetters.push(echoMatch[1]);
          collapsed = collapsed.substring(echoMatch[0].length);
        } else {
          break; // Not a vowel or no space after, stop stripping
        }
      }

      if (strippedLetters.length > 0) {
        console.log(`[CPA Fast] MESSAGE FLOW - stripped leading TTS echo vowels "${strippedLetters.join(' ')}": "${transcriptToUse}" -> "${collapsed}"`);
      }

      // Collapse spaced single letters before normalizing email
      // "s a q i b s h a m s 8@gmail.com" -> "saqibshams8@gmail.com"
      const atIndex = collapsed.indexOf('@');
      if (atIndex > 0) {
        let username = collapsed.substring(0, atIndex);
        let domain = collapsed.substring(atIndex);
        // Collapse single letters with spaces: "s a q i b" -> "saqib"
        username = username.replace(/\b([a-z0-9])\s+(?=[a-z0-9]\b)/gi, '$1');
        username = username.replace(/\s+/g, '');
        domain = domain.replace(/\s+/g, '');
        collapsed = username + domain;
      } else {
        // No @ found yet, collapse all spaced single letters
        collapsed = collapsed.replace(/\b([a-z0-9])\s+(?=[a-z0-9]\b)/gi, '$1');
      }

      const normalizedEmail = normalizeEmail(collapsed);
      if (normalizedEmail && normalizedEmail.includes('@')) {
        console.log(`[CPA Fast] Message flow - normalized email: "${transcriptToUse}" -> "${normalizedEmail}"`);
        // SIMPLIFIED: Skip intake questions, go directly to message prompt
        return {
          reply: `Got it, ${normalizedEmail}. Go ahead and leave your message now. Say "done" when you're finished.`,
          mode: "message",
          intent: "message",
          collected_data: { email: normalizedEmail, awaiting_message: true },
          use_deepgram_for_email: false  // Don't need Deepgram for message
        };
      }
    }

    // FALLBACK: Re-ask for email instead of letting OpenAI take over
    // This prevents OpenAI from generating "leave your message" prematurely
    console.log(`[CPA Fast] MESSAGE FLOW - email not recognized, re-asking. Input: "${lower}"`);
    return {
      reply: `I didn't catch that. What's your email address? You can spell it out letter by letter if that helps.`,
      mode: "message",
      intent: "message",
      collected_data: {},
      use_deepgram_for_email: true  // Keep trying with Deepgram
    };
  }

  // CONTEXT-BASED FALLBACK: Detect message flow from conversation history
  // If AI's last message asked "first time contacting" and user responds yes/no, handle it
  const messages = session?.messages || [];
  const lastAIMessage = messages.filter(m => m.role === 'assistant').slice(-1)[0]?.content?.toLowerCase() || '';
  const askedFirstTimeQuestion = lastAIMessage.includes('first time contacting') || lastAIMessage.includes('first time filing');

  if (askedFirstTimeQuestion && !messageData.msg_is_new_client) {
    console.log(`[CPA Fast] CONTEXT FALLBACK: Detected "first time" question in last AI message`);
    if (/\b(yes|yeah|yep|yup|ok|okay|sure|alright|correct|first\s*time|new|never|it is|i am)\b/i.test(lower)) {
      return {
        reply: "Welcome! What is the reason for your call today?",
        mode: "message",
        intent: "message",
        collected_data: { msg_is_new_client: true }
      };
    }
    if (/\b(no|nope|nah|not\s*really|returning|been\s*here|contacted|called|existing|already|have\s*before|again|back)\b/i.test(lower)) {
      return {
        reply: "Great to hear from you again! What is the reason for your call today?",
        mode: "message",
        intent: "message",
        collected_data: { msg_is_new_client: false }
      };
    }
  }

  // MESSAGE FLOW Q1: Is this your first time contacting us?
  if (isInMessageFlow && messageData.email && messageData.msg_is_new_client === undefined) {
    // Yes responses - match anywhere in string (user might say "yes it is" or "this is my first time")
    if (/\b(yes|yeah|yep|yup|ok|okay|sure|alright|correct|first\s*time|new\s*(here|client|customer)?|never|it is|i am)\b/i.test(lower)) {
      return {
        reply: "Welcome! What is the reason for your call today?",
        mode: "message",
        intent: "message",
        collected_data: { msg_is_new_client: true }
      };
    }
    // No responses (returning contact) - match anywhere
    if (/\b(no|nope|nah|not\s*really|returning|been\s*here|contacted\s*before|called\s*before|existing|already|have\s*before|again|back)\b/i.test(lower)) {
      return {
        reply: "Great to hear from you again! What is the reason for your call today?",
        mode: "message",
        intent: "message",
        collected_data: { msg_is_new_client: false }
      };
    }
    // Handle unclear short responses - ask again
    if (lower.length < 20) {
      return {
        reply: "Sorry, I didn't catch that. Is this your first time contacting Ahad and Co?",
        mode: "message",
        intent: "message",
        collected_data: {}
      };
    }
    // Long response that doesn't match yes/no - assume new client and move on
    // (They might have already started explaining their reason for calling)
    console.log(`[CPA Fast] Long response to new client question - assuming first time: "${speech.substring(0, 50)}..."`);
    return {
      reply: "Got it. What is the reason for your call today?",
      mode: "message",
      intent: "message",
      collected_data: { msg_is_new_client: true }
    };
  }

  // CONTEXT FALLBACK: If AI just asked "reason for your call" - assume message flow Q2
  const askedReasonQuestion = lastAIMessage.includes('reason for your call') || lastAIMessage.includes('reason for calling');
  if (askedReasonQuestion && !messageData.msg_reason && lower.length > 2 && lower.length < 300) {
    console.log(`[CPA Fast] CONTEXT FALLBACK: Detected "reason for call" question in last AI message`);
    const reason = speech.charAt(0).toUpperCase() + speech.slice(1);
    return {
      reply: "Got it. How did you hear about us?",
      mode: "message",
      intent: "message",
      collected_data: { msg_reason: reason.substring(0, 200) }
    };
  }

  // CONTEXT FALLBACK: If AI just asked "how did you hear about us" - assume message flow Q3
  const askedReferralQuestion = lastAIMessage.includes('how did you hear about us') || lastAIMessage.includes('hear about us');
  if (askedReferralQuestion && !messageData.msg_referral) {
    console.log(`[CPA Fast] CONTEXT FALLBACK: Detected "how did you hear" question in last AI message`);
    // Common referral sources
    const referralPatterns = [
      { pattern: /\b(google|search|online|internet|website)\b/i, source: 'Google/Online' },
      { pattern: /\b(yelp)\b/i, source: 'Yelp' },
      { pattern: /\b(friend|family|relative|referral|someone|coworker|colleague)\b/i, source: 'Referral' },
      { pattern: /\b(facebook|instagram|social media|tiktok)\b/i, source: 'Social Media' },
      { pattern: /\b(drive|drove|driving|walked|walk|sign|saw)\b/i, source: 'Drove/Walked By' },
      { pattern: /\b(repeat|returning|before|last year)\b/i, source: 'Returning Client' }
    ];
    for (const { pattern, source } of referralPatterns) {
      if (pattern.test(lower)) {
        return {
          reply: `Great! Now you can leave your message. Go ahead, I'm listening.`,
          mode: "message",
          intent: "message",
          collected_data: { msg_referral: source, awaiting_message: true }
        };
      }
    }
    // Any other response, store and continue
    if (lower.length > 1) {
      const referral = lower.length < 100 ? speech.charAt(0).toUpperCase() + speech.slice(1) : 'not provided';
      return {
        reply: `Got it! Now you can leave your message. Go ahead, I'm listening.`,
        mode: "message",
        intent: "message",
        collected_data: { msg_referral: referral.substring(0, 100), awaiting_message: true }
      };
    }
  }

  // CONTEXT FALLBACK: If AI said "go ahead, I'm listening" - capture the message
  const askedForMessage = lastAIMessage.includes("go ahead") && (lastAIMessage.includes("listening") || lastAIMessage.includes("message"));
  if (askedForMessage && lower.length > 20 && !messageData.message_captured) {
    console.log(`[CPA Fast] CONTEXT FALLBACK: Detected "go ahead, listening" in last AI message - capturing message`);
    return {
      reply: `Got your message. Someone will contact you soon. Thanks for calling Ahad and Co!`,
      mode: "message",
      intent: "message",
      collected_data: {
        message_content: speech,
        message_captured: true
      }
    };
  }

  // MESSAGE FLOW Q2: What is the reason for your call?
  if (isInMessageFlow && messageData.msg_is_new_client !== undefined && !messageData.msg_reason) {
    // Store their reason and ask how they heard about us
    if (lower.length > 2 && lower.length < 300) {
      const reason = speech.charAt(0).toUpperCase() + speech.slice(1);
      return {
        reply: "Got it. How did you hear about us?",
        mode: "message",
        intent: "message",
        collected_data: { msg_reason: reason.substring(0, 200) }
      };
    }
    // FALLBACK: Re-ask
    console.log(`[CPA Fast] MESSAGE FLOW - Q2 not recognized, re-asking. Input: "${lower}"`);
    return {
      reply: `I didn't catch that. What is the reason for your call?`,
      mode: "message",
      intent: "message",
      collected_data: {}
    };
  }

  // MESSAGE FLOW Q3: How did you hear about us?
  if (isInMessageFlow && messageData.msg_reason && !messageData.msg_referral) {
    // Common referral sources
    const referralPatterns = [
      { pattern: /\b(google|search|online|internet|website)\b/i, source: 'Google/Online' },
      { pattern: /\b(yelp)\b/i, source: 'Yelp' },
      { pattern: /\b(friend|family|relative|referral|someone|coworker|colleague)\b/i, source: 'Referral' },
      { pattern: /\b(facebook|instagram|social media|tiktok)\b/i, source: 'Social Media' },
      { pattern: /\b(drive|drove|driving|walked|walk|sign|saw)\b/i, source: 'Drove/Walked By' },
      { pattern: /\b(repeat|returning|before|last year)\b/i, source: 'Returning Client' }
    ];

    for (const { pattern, source } of referralPatterns) {
      if (pattern.test(lower)) {
        return {
          reply: `Great! Now you can leave your message. Go ahead, I'm listening.`,
          mode: "message",
          intent: "message",
          collected_data: { msg_referral: source, awaiting_message: true }
        };
      }
    }

    // If no pattern matched but response is short, store as referral and prompt for message
    if (lower.length > 1 && lower.length < 100) {
      const referral = speech.charAt(0).toUpperCase() + speech.slice(1);
      return {
        reply: `Got it! Now you can leave your message. Go ahead, I'm listening.`,
        mode: "message",
        intent: "message",
        collected_data: { msg_referral: referral.substring(0, 100), awaiting_message: true }
      };
    }

    // If response is >= 100 chars, user probably started their message already
    // Treat it as the message and skip the referral question
    if (lower.length >= 100) {
      console.log(`[CPA Fast] Long response to referral question - treating as message: "${speech.substring(0, 50)}..."`);
      return {
        reply: `Got your message. Someone will contact you soon. Thanks for calling Ahad and Co!`,
        mode: "message",
        intent: "message",
        collected_data: {
          msg_referral: 'not provided',
          awaiting_message: true,
          message_content: speech,
          message_captured: true
        }
      };
    }

    // FALLBACK: Re-ask
    console.log(`[CPA Fast] MESSAGE FLOW - Q3 not recognized, re-asking. Input: "${lower}"`);
    return {
      reply: `I didn't catch that. How did you hear about us?`,
      mode: "message",
      intent: "message",
      collected_data: {}
    };
  }

  // MESSAGE FLOW: Awaiting message - capture whatever they say
  // awaiting_message is set after Q3 (referral) is answered
  // FALLBACK 1: Check if msg_referral is set (Q3 answered)
  // FALLBACK 2: Check if ANY intake question was answered AND we have all contact info
  // This handles session persistence issues where some fields don't persist between requests
  const hasContactInfo = messageData.first_name && messageData.phone && messageData.email;
  const hasAnyIntake = messageData.msg_is_new_client !== undefined || messageData.msg_reason || messageData.msg_referral;
  const isLongMessage = lower.length > 50; // Long message after all info collected is likely the actual message

  const shouldCaptureMessage = messageData.awaiting_message ||
    (messageData.msg_referral && !messageData.message_content) ||
    (hasContactInfo && hasAnyIntake && isLongMessage && !messageData.message_content);

  console.log(`[CPA Fast] Message capture check - awaiting: ${messageData.awaiting_message}, referral: ${messageData.msg_referral}, hasContact: ${hasContactInfo}, hasIntake: ${hasAnyIntake}, longMsg: ${isLongMessage}, shouldCapture: ${shouldCaptureMessage}`);

  if (isInMessageFlow && shouldCaptureMessage && !messageData.message_content) {
    // Check for end-of-message phrases: "that's it", "that's all", "I'm done", etc.
    const endMessagePattern = /\b(that'?s\s*(it|all)|i'?m\s*done|done|finished|end\s*message|that\s*is\s*(it|all))\s*[.!]?$/i;
    const isEndMessage = endMessagePattern.test(lower);

    // If they just say "that's it" without any message content, prompt them
    if (isEndMessage && lower.replace(endMessagePattern, '').trim().length < 5) {
      return {
        reply: `I didn't catch your message. Could you please tell me what you'd like us to know?`,
        mode: "message",
        intent: "message",
        collected_data: {},
        silent: false
      };
    }

    // Don't capture very short responses that might be confirmations
    if (lower.length > 5 && !/^(yes|no|ok|okay|sure|yeah|yep|got it)$/i.test(lower)) {
      // Remove the end-message phrase from the content if present
      let messageContent = speech;
      if (isEndMessage) {
        messageContent = speech.replace(/\s*(that'?s\s*(it|all)|i'?m\s*done|done|finished|end\s*message|that\s*is\s*(it|all))\s*[.!]?$/i, '').trim();
      }

      console.log(`[CPA Fast] Captured message content: "${messageContent.substring(0, 100)}..."${isEndMessage ? ' (user said done)' : ''}`);
      return {
        reply: `Got your message. Someone will contact you soon. Thanks for calling Ahad and Co!`,
        mode: "message",
        intent: "message",
        collected_data: {
          message_content: messageContent,
          message_captured: true
        }
      };
    }
    // If they're confirming, just wait for the actual message
    return {
      reply: `Go ahead, I'm listening.`,
      mode: "message",
      intent: "message",
      collected_data: {},
      silent: false
    };
  }

  // MESSAGE FLOW: Message captured - end call
  if (isInMessageFlow && messageData.message_captured) {
    return {
      reply: `Thanks for calling. Goodbye!`,
      mode: "message",
      intent: "end",
      collected_data: { confirmed: true }
    };
  }

  // FINAL CATCH-ALL: If we're in message flow with all contact info and got a long message,
  // capture it as the message even if session state is incomplete (handles session persistence issues)
  if (isInMessageFlow && messageData.first_name && messageData.phone && lower.length > 30 && !messageData.message_content) {
    // Make sure it's not just a short confirmation or intake answer
    if (!/^(yes|no|ok|okay|sure|yeah|yep|got it|google|tiktok|instagram|facebook|friend|referral|returning|new|first time)\b/i.test(lower)) {
      console.log(`[CPA Fast] CATCH-ALL: Capturing long message in message flow: "${speech.substring(0, 50)}..."`);
      return {
        reply: `Got your message. Someone will contact you soon. Thanks for calling Ahad and Co!`,
        mode: "message",
        intent: "message",
        collected_data: {
          message_content: speech,
          message_captured: true
        }
      };
    }
  }

  // No match - let OpenAI handle it
  return null;
}

module.exports = {
  getCPAPrompt,
  getCPAFastResponse
};
