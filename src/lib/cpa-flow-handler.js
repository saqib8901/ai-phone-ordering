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
const callLogger = require('../services/call-logger');

/**
 * Normalize email from speech-to-text
 * Handles spelled-out letters: "J O H N at G M A I L dot C O M" -> "john@gmail.com"
 * Also handles: "test one at gmail dot com" -> "test1@gmail.com"
 * @param {string} rawEmail - Raw email string from speech
 * @returns {string|null} - Normalized email or null if invalid
 */
function normalizeEmail(rawEmail) {
  if (!rawEmail || typeof rawEmail !== 'string') return null;

  let normalized = rawEmail.toLowerCase().trim();

  // STEP -1: Strip leading TTS artifacts BEFORE pre-extraction
  // "i i faeedins.ter@gmail.com. i" -> "faeedins.ter@gmail.com. i"
  // "it's s a e e d" -> "s a e e d" (user started with "it's" before spelling)
  // "e it's s a" -> "s a" (TTS echo + it's)

  // Strip "it's" or "its" at start (common when user starts spelling)
  normalized = normalized.replace(/^(e\s+)?it'?s\s+/i, '');

  // Strip leading TTS echo letters (single vowels from "email", "address")
  // Pattern: 1-3 single letters separated by spaces at the very start
  const leadingEchoMatch = normalized.match(/^((?:[aeiou]\s+){1,3})([a-z0-9])/i);
  if (leadingEchoMatch) {
    const echoLetters = leadingEchoMatch[1].trim();
    normalized = normalized.substring(leadingEchoMatch[1].length);
    console.log(`[CPA Flow] Stripped leading TTS echo "${echoLetters}" from email input`);
  }

  // Also strip trailing TTS echo: ". i" or ". e" at end
  normalized = normalized.replace(/[.\s]+[aeiou]$/i, '');

  // STEP 0: Try to extract a valid email pattern (after TTS echo cleanup)
  // PRIORITY 1: Look for a clean email WITHOUT dots in username first
  // This avoids matching "saeedinstere.saeedinster@gmail.com" when "saeedinster@gmail.com" exists
  // CRITICAL: Use negative lookbehind (?<![a-zA-Z0-9.]) to prevent matching partial emails
  // e.g., "saqibshams.8@gmail.com" should NOT match "8@gmail.com"
  const cleanEmailMatch = normalized.match(/(?<![a-zA-Z0-9.])([a-zA-Z0-9][a-zA-Z0-9_-]*@[a-zA-Z0-9._-]+\.[a-zA-Z]{2,})\b/i);
  if (cleanEmailMatch) {
    const extracted = cleanEmailMatch[1].toLowerCase();
    console.log(`[CPA Flow] Pre-extracted clean email: "${rawEmail}" -> "${extracted}"`);
    return extracted;
  }

  // PRIORITY 2: Look for email with dots (like john.doe@gmail.com)
  const dottedEmailMatch = normalized.match(/([a-zA-Z0-9][a-zA-Z0-9._-]*@[a-zA-Z0-9._-]+\.[a-zA-Z]{2,})/i);
  if (dottedEmailMatch) {
    let extracted = dottedEmailMatch[1].toLowerCase();
    const atIdx = extracted.indexOf('@');
    if (atIdx > 0) {
      let username = extracted.substring(0, atIdx);
      const domain = extracted.substring(atIdx);

      // Check for duplicate pattern: "saeedinstere.saeedinster" -> just use second part
      // This happens when spelled letters get concatenated with the actual email
      const dotParts = username.split('.');
      if (dotParts.length === 2) {
        let [part1, part2] = dotParts;

        // Strip leading single vowel from part2 (TTS echo like "e" from "email")
        // "saeedinsteri.esaeedinster" -> part2 "esaeedinster" -> "saeedinster"
        const part2Clean = part2.replace(/^[aeiou](?=[a-z]{3,})/i, '');

        // If part2 (cleaned) looks like a subset of part1 (common in STT duplicates), use part2
        if (part1.includes(part2Clean.substring(0, Math.min(5, part2Clean.length)))) {
          console.log(`[CPA Flow] Detected duplicate pattern "${username}" -> using "${part2Clean}"`);
          username = part2Clean;
        }
        // If parts are similar length and first few chars match, use the cleaner one
        else if (Math.abs(part1.length - part2Clean.length) <= 3 && part1.substring(0, 3) === part2Clean.substring(0, 3)) {
          console.log(`[CPA Flow] Detected similar parts "${username}" -> using "${part2Clean}"`);
          username = part2Clean;
        }
        // Check if part1 without trailing letters matches part2 (spelled letters + email)
        // "saeedinsteri" vs "saeedinster" - part1 has extra trailing letter
        else if (part1.length > part2Clean.length && part1.startsWith(part2Clean.substring(0, 4))) {
          console.log(`[CPA Flow] Detected trailing letter pattern "${username}" -> using "${part2Clean}"`);
          username = part2Clean;
        }
      }

      // Remove leading/trailing periods from username
      username = username.replace(/^\.+|\.+$/g, '');
      // Remove periods that follow a single letter at the start (STT artifact)
      username = username.replace(/^([a-z])\.(?=[a-z]{2,})/i, '$1');
      extracted = username + domain;
    }
    if (extracted.includes('@') && extracted.includes('.')) {
      console.log(`[CPA Flow] Pre-extracted dotted email: "${rawEmail}" -> "${extracted}"`);
      return extracted;
    }
  }

  // Step 0: Clean up STT-inserted punctuation from spelled letters
  // STT often adds periods/commas when user spells: "s, a Q. I b. S." -> "saqibs"
  //
  // Key insight: STT artifacts have SPACES around them, legitimate periods (gmail.com) don't

  // Remove all commas (almost never valid in email, always STT artifact)
  normalized = normalized.replace(/,/g, ' ');

  // Remove periods that are followed by whitespace (STT artifact pattern)
  // "Q. I" "b. S" "s. 8" -> "Q I" "b S" "s 8"
  // But preserve "gmail.com" (period with no following space)
  normalized = normalized.replace(/\.(\s+)/gi, '$1');

  // Remove trailing periods at end
  normalized = normalized.replace(/\.+$/g, '');

  // Remove periods between characters where there's a space on either side
  // "a. b" -> "a b" but NOT "a.b" (preserves gmail.com)
  normalized = normalized.replace(/([a-z0-9])\s+\.\s*([a-z0-9])/gi, '$1 $2');
  normalized = normalized.replace(/([a-z0-9])\s*\.\s+([a-z0-9])/gi, '$1 $2');

  // Normalize multiple spaces
  normalized = normalized.replace(/\s+/g, ' ').trim();

  // Step 0.5: Fix common STT mishearings BEFORE protecting "at"
  // "add" is commonly misheard as "at"
  normalized = normalized
    .replace(/\badd\s+gmail\b/gi, 'at gmail')
    .replace(/\badd\s+yahoo\b/gi, 'at yahoo')
    .replace(/\badd\s+outlook\b/gi, 'at outlook')
    .replace(/\badd\s+hotmail\b/gi, 'at hotmail')
    .replace(/\badd\s+icloud\b/gi, 'at icloud')
    .replace(/\badd\b/gi, 'at');

  // "sh" before "at" usually means "8" (eight)
  normalized = normalized.replace(/\bs\s*h\s+at\b/gi, '8 at');
  normalized = normalized.replace(/\bs\s+h\s+(gmail|yahoo|outlook|hotmail|icloud)\b/gi, '8 $1');

  // Step 1: Protect "at" and "dot" words with placeholders
  // Handle both with and without dashes: "at", "-at-", "-at", "at-"
  normalized = normalized
    .replace(/-at-/gi, '___AT___')
    .replace(/\bat\b/gi, '___AT___')
    .replace(/-dot-/gi, '___DOT___')
    .replace(/\bdot\b/gi, '___DOT___');

  // Step 2: Remove dashes between single letters (spelled-out email with dashes)
  // "b-m-w-s-o-o-n" -> "bmwsoon"
  let prev = '';
  while (prev !== normalized) {
    prev = normalized;
    normalized = normalized.replace(/([a-z0-9])-([a-z0-9])/gi, '$1$2');
  }

  // Step 2.5: De-duplicate consecutive identical single letters (STT echo artifact)
  // "h h" -> "h" (same letter spoken once but transcribed twice)
  // But keep "h a h" (different letters)
  // Use backreference to match same letter repeated with space
  prev = '';
  while (prev !== normalized) {
    prev = normalized;
    normalized = normalized.replace(/\b([a-z])\s+\1\b/gi, '$1');
  }

  // Step 3: Remove spaces between single letters (spelled-out email with spaces)
  // "J O H N" -> "JOHN"
  prev = '';
  while (prev !== normalized) {
    prev = normalized;
    normalized = normalized.replace(/\b([a-z])\s+([a-z])\b/gi, '$1$2');
  }

  // Step 4: Restore placeholders as @ and .
  normalized = normalized
    .replace(/___AT___/g, '@')
    .replace(/___DOT___/g, '.');

  // Step 5: Convert number words to digits (including common misheard words)
  normalized = normalized
    // Standard number words
    .replace(/\bzero\b/gi, '0')
    .replace(/\bone\b/gi, '1')
    .replace(/\btwo\b/gi, '2')
    .replace(/\bthree\b/gi, '3')
    .replace(/\bfour\b/gi, '4')
    .replace(/\bfive\b/gi, '5')
    .replace(/\bsix\b/gi, '6')
    .replace(/\bseven\b/gi, '7')
    .replace(/\beight\b/gi, '8')
    .replace(/\bnine\b/gi, '9')
    // Common misheard variations
    .replace(/\boh\b/gi, '0')       // "oh" often means zero
    .replace(/\bwon\b/gi, '1')      // "won" sounds like "one"
    .replace(/\bto\b/gi, '2')       // "to" sounds like "two" (careful - might affect "at")
    .replace(/\btoo\b/gi, '2')      // "too" sounds like "two"
    .replace(/\btree\b/gi, '3')     // "tree" sounds like "three"
    .replace(/\bfor\b/gi, '4')      // "for" sounds like "four"
    .replace(/\bfore\b/gi, '4')     // "fore" sounds like "four"
    .replace(/\bate\b/gi, '8')      // "ate" sounds like "eight"
    .replace(/\bait\b/gi, '8')      // "ait" sounds like "eight"
    .replace(/\bniner\b/gi, '9');   // Military/phonetic "niner"

  // Step 6: Remove remaining spaces
  normalized = normalized.replace(/\s+/g, '');

  // Validate it looks like an email
  const emailMatch = normalized.match(/^[a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z]{2,}$/);
  if (emailMatch) {
    console.log(`[CPA Flow] Normalized email: "${rawEmail}" -> "${normalized}"`);
    return normalized;
  }

  // Try to extract just the email part if there's extra text
  const extractedEmail = normalized.match(/([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z]{2,})/);
  if (extractedEmail) {
    console.log(`[CPA Flow] Extracted email: "${rawEmail}" -> "${extractedEmail[1]}"`);
    return extractedEmail[1];
  }

  // Not a valid email - return null so placeholder is used
  console.log(`[CPA Flow] Email normalization failed: "${rawEmail}" -> "${normalized}" (invalid format)`);
  return null;
}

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

  // Clear previous slot data before re-fetching (important for retry logic)
  flow.earliestSlot = null;
  flow.availableSlots = [];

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
        // IMPORTANT: Use startTime with timezone offset first (e.g., "2026-02-18T11:00:00-05:00")
        // This preserves the Eastern timezone. Using date+time without offset treats it as UTC!
        let slotTime;
        if (slot.startTime && slot.startTime.includes('T')) {
          // startTime has full ISO format with timezone - use it directly
          slotTime = new Date(slot.startTime);
        } else if (slot.date && slot.time) {
          // Fallback: Build from date+time, but add Eastern timezone offset
          const timeMatch = slot.time.match(/^(\d{2}:\d{2})/);
          const cleanTime = timeMatch ? timeMatch[1] : slot.time.substring(0, 5);
          // Check if time already has timezone (e.g., "11:00:00-05:00")
          const tzMatch = slot.time.match(/([+-]\d{2}:\d{2})$/);
          // Default to EST (-05:00) - safer than incorrect DST calculation
          // GHL slots should always come with timezone from gohighlevel-client.js
          const tzOffset = tzMatch ? tzMatch[1] : '-05:00';
          slotTime = new Date(`${slot.date}T${cleanTime}:00${tzOffset}`);
        } else {
          slotTime = new Date(slot.startTime || slot.time || new Date());
        }

        // Validate the date parsed correctly
        if (isNaN(slotTime.getTime())) {
          console.log(`[CPA Flow] Invalid slot date, skipping:`, JSON.stringify(slot));
          return false;
        }

        const withinHours = isWithinBusinessHours(session.tenantId, slotTime);
        if (!withinHours) {
          console.log(`[CPA Flow] Filtering out slot at ${slotTime.toISOString()} - outside business hours`);
        }
        return withinHours;
      });

      flow.availableSlots = filteredSlots;
      flow.availabilityChecked = true;
      flow.slotsLoaded = true;  // Flag for lazy-load optimization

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
      flow.slotsLoaded = true;  // Mark as loaded (even if skipped)
    }
  } catch (err) {
    console.error('[CPA Flow] Calendar check failed:', err.message);
    flow.availabilityChecked = true;
    flow.slotsLoaded = true;  // Mark as loaded (even on error)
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

  // Handle correction - ONLY when user explicitly says no/wrong to confirmation
  // The AI must explicitly set ALL fields to null (indicating full reset request)
  // Single null values just mean that field wasn't mentioned in this utterance
  const isExplicitCorrection = newData.first_name === null &&
      newData.last_name === null &&
      newData.phone === null &&
      newData.email === null &&
      flow.collectedData.first_name;  // Only reset if we had data to reset

  if (isExplicitCorrection) {
    console.log('[CPA Flow] Explicit correction detected - resetting collected data');
    flow.collectedData = {};
    flow.step = 'collect_info';
    return false;
  }

  // Merge new data - ONLY non-null, non-empty values
  Object.keys(newData).forEach(key => {
    let val = newData[key];
    if (val !== null && val !== '' && val !== undefined) {
      // Normalize email if it's being set (handles spelled-out emails)
      if (key === 'email' && typeof val === 'string') {
        val = normalizeEmail(val);
      }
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
  const hasTimeSlot = data.preferred_time || flow.earliestSlot;

  // Update step - need name and phone before booking
  // Email is optional - we'll use a placeholder if not provided (bookAppointment handles this)
  // Time slot is optional - we'll use a default if not available
  if (isConfirmed && hasName && hasPhone) {
    if (!hasTimeSlot) {
      console.log('[CPA Flow] No time slot available, will use default time for booking');
    }
    if (!hasEmail) {
      console.log('[CPA Flow] No valid email, will use placeholder for booking');
    }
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

  // If preferred_time is not set, try earliestSlot, then use default
  if (!data.preferred_time) {
    if (flow.earliestSlot) {
      console.log('[CPA Flow] preferred_time not set, using earliestSlot');
      const slot = flow.earliestSlot;
      if (slot.startTime) {
        data.preferred_time = slot.startTime;
        data.preferred_date = slot.date || slot.startTime.split('T')[0];
      } else if (slot.date && slot.time) {
        // Build ISO datetime from date + time
        const timeMatch = slot.time.match(/^(\d{2}:\d{2})/);
        const cleanTime = timeMatch ? timeMatch[1] : slot.time.substring(0, 5);
        data.preferred_time = `${slot.date}T${cleanTime}:00`;
        data.preferred_date = slot.date;
      }
      console.log(`[CPA Flow] Set preferred_time from earliestSlot: ${data.preferred_time}`);
    } else {
      // No slot available - use next business day at 10 AM as default
      console.log('[CPA Flow] No earliestSlot available, using default time (next business day 10 AM)');
      const now = new Date();
      let nextBusinessDay = new Date(now);

      // Find next business day (Mon-Fri)
      do {
        nextBusinessDay.setDate(nextBusinessDay.getDate() + 1);
      } while (nextBusinessDay.getDay() === 0 || nextBusinessDay.getDay() === 6); // Skip weekends

      const year = nextBusinessDay.getFullYear();
      const month = String(nextBusinessDay.getMonth() + 1).padStart(2, '0');
      const day = String(nextBusinessDay.getDate()).padStart(2, '0');

      // Determine timezone offset (EST/EDT)
      const monthNum = nextBusinessDay.getMonth();
      const isDST = monthNum >= 2 && monthNum <= 10; // March-November
      const tzOffset = isDST ? '-04:00' : '-05:00';

      data.preferred_date = `${year}-${month}-${day}`;
      data.preferred_time = `${year}-${month}-${day}T10:00:00${tzOffset}`;
      console.log(`[CPA Flow] Set default preferred_time: ${data.preferred_time}`);
    }
  }

  try {
    const lastName = data.last_name || '';
    const fullName = `${data.first_name} ${lastName}`.trim();
    const callReason = data.call_reason || 'Tax Consultation';
    const referralSource = data.referral_source || 'Phone Call';

    // Validate email format before using it
    // Must be a valid email or we use placeholder (GHL rejects invalid emails)
    const isValidEmail = (email) => {
      if (!email || typeof email !== 'string') return false;
      return /^[a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z]{2,}$/.test(email.trim());
    };

    let email = 'not_provided@placeholder.com';
    if (data.email && isValidEmail(data.email)) {
      email = data.email.trim().toLowerCase();
    } else if (data.email) {
      console.log(`[CPA Flow] Invalid email format, using placeholder: "${data.email}"`);
    }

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

    // Sync to GHL - track success/failure
    let ghlSyncSucceeded = false;
    let ghlSyncError = null;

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

          // Store calendarId in appointmentFlow for potential retry
          if (session.appointmentFlow && calendarId) {
            session.appointmentFlow.calendarId = calendarId;
          }

          // Build intake answers object for appointment notes
          const intakeAnswers = {};
          if (data.is_new_client !== undefined) {
            intakeAnswers.is_new_client = data.is_new_client ? 'Yes' : 'No';
          }
          if (data.tax_type) {
            intakeAnswers.tax_type = data.tax_type;
          }
          if (data.referral_source) {
            intakeAnswers.referral_source = data.referral_source;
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
            // NOTE: Custom fields removed - intake answers now go to appointment notes
          });

          console.log(`[CPA Flow] GHL contact synced: ${contactResult.contactId}`);

          // Store contactId in appointmentFlow so call-end sync can reuse it
          // This prevents creating duplicate contacts
          if (session.appointmentFlow && contactResult.contactId) {
            session.appointmentFlow.ghlContactId = contactResult.contactId;
            session.appointmentFlow.patientName = fullName;
            session.appointmentFlow.patientPhone = data.phone;
            console.log(`[CPA Flow] Stored GHL contactId for call-end sync: ${contactResult.contactId}`);
          }

          // Only sync appointment if calendarId is configured
          if (calendarId) {
            // Log exactly what we're sending to GHL
            console.log(`[CPA Flow] Appointment data being sent to GHL:`);
            console.log(`[CPA Flow]   preferredDate: ${data.preferred_date}`);
            console.log(`[CPA Flow]   preferredTime: ${data.preferred_time}`);
            console.log(`[CPA Flow]   serviceType: ${callReason}`);

            // Get transcript - prefer callLogger (more reliable), then session.messages
            // callLogger captures ALL messages including the greeting
            let transcript = [];

            // Debug: Check both sources
            const sessionMsgCount = session.messages ? session.messages.length : 0;
            console.log(`[CPA Flow] session.messages count: ${sessionMsgCount}`);

            const callData = callLogger.getActiveCall(callSid);
            const callLoggerMsgCount = callData?.transcript?.length || 0;
            console.log(`[CPA Flow] callLogger transcript count: ${callLoggerMsgCount}`);

            // Use the source with more messages (callLogger usually has complete transcript)
            // Deep clone to prevent reference issues
            if (callLoggerMsgCount >= sessionMsgCount && callLoggerMsgCount > 0) {
              transcript = JSON.parse(JSON.stringify(callData.transcript));
              console.log(`[CPA Flow] Using callLogger transcript (${transcript.length} messages, deep cloned)`);
            } else if (sessionMsgCount > 0) {
              transcript = JSON.parse(JSON.stringify(session.messages));
              console.log(`[CPA Flow] Using session.messages (${transcript.length} messages, deep cloned)`);
            }

            // Debug: Log first 3 messages to see structure with full content details
            if (transcript.length > 0) {
              console.log(`[CPA Flow] Transcript preview (${transcript.length} total messages):`);
              transcript.slice(0, 3).forEach((msg, i) => {
                console.log(`[CPA Flow]   [${i}] role="${msg.role}", contentType=${typeof msg.content}, contentLength=${msg.content?.length}`);
                const preview = msg.content ? msg.content.substring(0, 100) : '(no content)';
                console.log(`[CPA Flow]   [${i}] content: "${preview}${msg.content?.length > 100 ? '...' : ''}"`);
              });
            } else {
              console.log(`[CPA Flow] WARNING: No transcript messages available!`);
            }

            // Debug: Log intake answers
            console.log(`[CPA Flow] Intake answers:`, JSON.stringify(intakeAnswers));

            // Try to sync appointment with retry logic for slot conflicts
            let appointmentSynced = false;
            let retryCount = 0;
            const maxRetries = 3;
            const failedSlots = new Set(); // Track all failed slot times

            while (!appointmentSynced && retryCount <= maxRetries) {
              try {
                console.log(`[CPA Flow] Booking attempt ${retryCount + 1}/${maxRetries + 1} with slot: ${data.preferred_time}`);
                await ghlClient.syncAppointment({
                  contact: {
                    id: contactResult.contactId,
                    firstName: data.first_name,
                    lastName: lastName,
                    phone: data.phone,
                    email: email
                  },
                  appointmentData: {
                    calendarId: calendarId,
                    serviceType: callReason,
                    preferredDate: data.preferred_date,
                    preferredTime: data.preferred_time,
                    isEmergency: false,
                    isNewPatient: !data.is_returning_client,
                    intakeAnswers: intakeAnswers
                  },
                  callSid,
                  transcript: transcript
                });
                console.log('[CPA Flow] GHL appointment synced successfully');
                appointmentSynced = true;
                ghlSyncSucceeded = true;
                // Mark as synced to prevent duplicate sync at call end
                if (session.appointmentFlow) {
                  session.appointmentFlow.ghlAppointmentSynced = true;
                }
              } catch (appointmentError) {
                const errorMsg = appointmentError.message || '';

                // Check if it's a slot availability error
                if (errorMsg.includes('no longer available') || (errorMsg.includes('slot') && errorMsg.includes('unavailable'))) {
                  // Track this failed slot
                  if (data.preferred_time) {
                    failedSlots.add(data.preferred_time);
                    // Also add normalized version (without seconds/timezone variations)
                    const normalizedTime = data.preferred_time.substring(0, 16); // "YYYY-MM-DDTHH:MM"
                    failedSlots.add(normalizedTime);
                  }

                  retryCount++;
                  console.log(`[CPA Flow] Slot no longer available (attempt ${retryCount}/${maxRetries + 1})`);
                  console.log(`[CPA Flow] Failed slots so far: ${Array.from(failedSlots).join(', ')}`);

                  if (retryCount <= maxRetries) {
                    // Wait 2 seconds before retry to let GHL update its availability cache
                    console.log('[CPA Flow] Waiting 2s before retry...');
                    await new Promise(resolve => setTimeout(resolve, 2000));

                    // Re-fetch availability to get fresh slots
                    flow.availabilityChecked = false;
                    await checkCalendarAvailability(session);

                    console.log(`[CPA Flow] After re-fetch: ${flow.availableSlots?.length || 0} slots available`);

                    // Find a slot that hasn't failed yet
                    let foundNewSlot = false;
                    if (flow.availableSlots && flow.availableSlots.length > 0) {
                      for (const slot of flow.availableSlots) {
                        let slotTime = null;
                        let slotDate = null;

                        if (slot.startTime) {
                          slotTime = slot.startTime;
                          slotDate = slot.date || slot.startTime.split('T')[0];
                        } else if (slot.date && slot.time) {
                          const timeMatch = slot.time.match(/^(\d{2}:\d{2})/);
                          const cleanTime = timeMatch ? timeMatch[1] : slot.time.substring(0, 5);
                          slotTime = `${slot.date}T${cleanTime}:00`;
                          slotDate = slot.date;
                        }

                        if (slotTime) {
                          const normalizedSlotTime = slotTime.substring(0, 16);
                          // Check if this slot hasn't failed before
                          if (!failedSlots.has(slotTime) && !failedSlots.has(normalizedSlotTime)) {
                            data.preferred_time = slotTime;
                            data.preferred_date = slotDate;
                            foundNewSlot = true;
                            console.log(`[CPA Flow] Found new untried slot: ${slotTime}`);
                            break;
                          } else {
                            console.log(`[CPA Flow] Skipping already-failed slot: ${slotTime}`);
                          }
                        }
                      }
                    }

                    if (!foundNewSlot) {
                      console.log('[CPA Flow] No new untried slots available');
                      ghlSyncError = 'All available slots have been tried';
                      break;
                    }
                  } else {
                    console.log('[CPA Flow] Max retries reached for slot conflicts');
                    ghlSyncError = 'Slot conflicts - max retries reached';
                  }
                } else {
                  // Not a slot conflict error, don't retry
                  console.error('[CPA Flow] GHL appointment sync error:', errorMsg);
                  ghlSyncError = errorMsg;
                  break;
                }
              }
            }
          } else {
            console.log('[CPA Flow] Skipping GHL appointment sync - no calendarId configured');
            ghlSyncError = 'No calendar ID configured';
          }

          console.log('[CPA Flow] GHL sync complete');
        } else {
          console.log('[CPA Flow] GHL client not available');
          ghlSyncError = 'GHL client not available';
        }
      } catch (e) {
        console.error('[CPA Flow] GHL sync failed:', e.message);
        console.error('[CPA Flow] GHL sync error details:', e.stack);
        ghlSyncError = e.message;
        // Mark as synced even on failure to prevent duplicate attempts at call end
        if (session.appointmentFlow) {
          session.appointmentFlow.ghlAppointmentSynced = true;
        }
      }
    } else {
      console.log('[CPA Flow] GHL sync skipped - not enabled or not configured');
      console.log(`[CPA Flow] crm_sync_enabled: ${session.tenantSettings?.crm_sync_enabled}`);
      console.log(`[CPA Flow] crm_provider: ${session.tenantSettings?.crm_provider}`);
    }

    // Log final sync status
    if (ghlSyncSucceeded) {
      console.log('[CPA Flow] ✓ Appointment booking complete - local DB + GHL synced');
    } else {
      console.log(`[CPA Flow] ⚠ Appointment booking complete - local DB only. GHL sync failed: ${ghlSyncError || 'GHL not configured'}`);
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
      collectedData: {},
      ghlContactId: null
    };
  }

  const flow = session.cpaMessageFlow;
  const newData = aiResponse.collected_data || {};

  // Merge new data - ONLY non-null, non-empty values
  Object.keys(newData).forEach(key => {
    let val = newData[key];
    if (val !== null && val !== '' && val !== undefined) {
      // Normalize email if it's being set (handles spelled-out emails)
      if (key === 'email' && typeof val === 'string') {
        val = normalizeEmail(val);
      }
      flow.collectedData[key] = val;
    }
  });

  console.log(`[CPA Flow] Message data:`, JSON.stringify(flow.collectedData));

  const data = flow.collectedData;
  const hasName = data.first_name;
  const hasPhone = data.phone;
  const hasMessage = data.message_captured === true;
  const isConfirmed = data.confirmed === true;

  // Only complete flow when message is captured (or confirmed without message)
  // The flow is: collect info → prompt for message → capture message → save to GHL
  if ((hasMessage || isConfirmed) && hasName && hasPhone && !flow.sent) {
    try {
      const reason = data.msg_reason || data.message_content?.substring(0, 100) || 'Callback requested';
      console.log(`[CPA Flow] Sending message from ${data.first_name}: "${data.message_content?.substring(0, 50)}..."`);

      // Send webhook notification
      await webhookSender.sendMessageLeft(
        session.tenantId,
        {
          first_name: data.first_name,
          last_name: data.last_name || '',
          phone: data.phone,
          email: data.email || '',
          reason: reason,
          message: data.message_content || '',
          is_new_client: data.msg_is_new_client,
          referral_source: data.msg_referral,
          is_returning_client: isReturningClient(data.phone, session.tenantId)
        },
        callSid,
        `Message from ${data.first_name}: ${reason}`
      );

      // Create GHL contact with message/transcript (no appointment)
      if (session.tenantSettings?.crm_sync_enabled && session.tenantSettings?.crm_provider === 'gohighlevel') {
        try {
          const crmService = require('../services/crm');
          const ghlClient = crmService.getClient(session.tenantId);

          if (ghlClient) {
            console.log('[CPA Flow] Creating GHL contact for message...');

            const lastName = data.last_name || '';
            const fullName = `${data.first_name} ${lastName}`.trim();

            // Validate email
            let email = data.email;
            if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
              email = null;
            }

            // Create contact
            const contactResult = await ghlClient.syncContact({
              firstName: data.first_name,
              lastName: lastName,
              phone: data.phone,
              email: email,
              metadata: {
                source: 'phone_call',
                agentTemplate: 'cpa',
                callSid: callSid,
                messageLeft: true
              }
            });

            console.log(`[CPA Flow] GHL contact created for message: ${contactResult.contactId}`);
            flow.ghlContactId = contactResult.contactId;

            // NOTE: Do NOT set session.appointmentFlow here - this is a MESSAGE flow, not appointment
            // Setting appointmentFlow would cause CRM sync to try booking an appointment

            // Build note content with message and intake answers
            let noteContent = '📞 Message Left (No Appointment)\n\n';
            noteContent += `Name: ${fullName}\n`;
            noteContent += `Phone: ${data.phone}\n`;
            if (email) noteContent += `Email: ${email}\n`;
            noteContent += `Call SID: ${callSid}\n`;

            // Add the message content prominently
            if (data.message_content) {
              noteContent += '\n─── Message ───\n\n';
              noteContent += data.message_content;
              noteContent += '\n';
            } else if (data.reason) {
              noteContent += `Reason: ${data.reason}\n`;
            }

            // Add intake questions if collected (message flow uses msg_ prefix)
            const isNewClient = data.msg_is_new_client !== undefined ? data.msg_is_new_client : data.is_new_client;
            const reasonForCall = data.msg_reason || data.tax_type;
            const referralSource = data.msg_referral || data.referral_source;

            if (isNewClient !== undefined || reasonForCall || referralSource) {
              noteContent += '\n─── Intake Questions ───\n\n';
              if (isNewClient !== undefined) {
                noteContent += `New Client: ${isNewClient ? 'Yes' : 'No'}\n`;
              }
              if (reasonForCall) {
                noteContent += `Reason for Call: ${reasonForCall}\n`;
              }
              if (referralSource) {
                noteContent += `How They Heard About Us: ${referralSource}\n`;
              }
            }

            // Get transcript
            let transcript = [];
            const callData = callLogger.getActiveCall(callSid);
            if (callData?.transcript?.length > 0) {
              transcript = callData.transcript;
            } else if (session.messages?.length > 0) {
              transcript = session.messages;
            }

            // Add transcript to note
            if (transcript.length > 0) {
              noteContent += '\n─── Call Transcript ───\n\n';
              const formattedTranscript = transcript
                .filter(msg => msg && msg.content && typeof msg.content === 'string' && msg.content.trim().length > 0)
                .map(msg => {
                  const role = msg.role === 'assistant' ? 'AI' : 'Caller';
                  return `${role}: ${msg.content.trim()}`;
                })
                .join('\n\n');

              // Truncate if too long
              if (formattedTranscript.length > 3500) {
                noteContent += formattedTranscript.substring(0, 3500) + '\n\n[...transcript truncated...]';
              } else {
                noteContent += formattedTranscript;
              }
            }

            // Add note to contact
            try {
              await ghlClient.axios.post(`/contacts/${contactResult.contactId}/notes`, {
                body: noteContent,
                userId: ghlClient.locationId
              });
              console.log('[CPA Flow] Added message note to GHL contact');
            } catch (noteErr) {
              console.error('[CPA Flow] Failed to add note:', noteErr.message);
            }
          }
        } catch (ghlErr) {
          console.error('[CPA Flow] GHL message sync failed:', ghlErr.message);
          // Don't fail the whole flow if GHL fails
        }
      }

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
  handleInquiryFlow,
  normalizeEmail
};
