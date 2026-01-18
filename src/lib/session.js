// src/lib/session.js

const DEFAULT_LANG_KEY = 'en';

// In-memory session store
const sessions = new Map();

/**
 * Create a new session object
 * @returns {Object} New session
 */
function newSession() {
  return {
    messages: [],
    order: {
      items: [],
      method: null,
      name: null,
      phone: null,
      deliveryAddress: null,
      done: false
    },
    appointmentFlow: {
      patientName: null,
      patientPhone: null,
      serviceType: null,
      preferredDate: null,
      preferredTime: null,
      isEmergency: false,
      isNewPatient: true,
      additionalNotes: null,
      done: false
    },
    langKey: DEFAULT_LANG_KEY,
    languageConfirmed: false,
    greetedReturning: false,

    // Multi-tenant context
    tenantId: null,           // Set by voice.js after tenant lookup
    tenantName: null,         // Business name for logging
    tenantSettings: {},       // Tenant-specific settings (language, hours, API keys, etc.)
    menu: [],                 // Tenant-specific menu items

    // Test call tracking (NEW for multi-tenant platform)
    isTestCall: false,        // Flag to mark this as a test call
    testCallInitiatedBy: null, // User ID who initiated the test call

    // Conversational context memory for human-like interactions
    conversationContext: {
      topicsDiscussed: [],           // ['hours', 'delivery_zone', 'specials']
      customerPreferences: [],        // ['vegetarian', 'no_onions', 'extra_spicy']
      lastInformationalTopic: null,   // Track if we just answered a policy question
      needsFollowUp: false,           // Flag to ask "Does that help?" on next turn
      emotionalSignals: [],           // ['frustrated', 'satisfied', 'confused']
      communicationStyle: 'neutral',  // 'brief', 'chatty', 'formal'

      // NEW: Hybrid AI general conversation tracking
      generalTopicsDiscussed: [],     // ['science', 'weather', 'history']
      knowledgeDomainsUsed: [],       // ['physics', 'geography', 'cooking']
      conversationDepth: 1,           // Track depth of general discussion
      orderIntentSignaled: false      // Has user expressed intent to order?
    },

    confusionCount: 0,
    lastUserInput: null,
    clarificationAttempts: 0,
    lastAIQuestion: null,
    questionRepeatCount: 0,
    lastSeen: Date.now()
  };
}

/**
 * Get or create session
 * @param {string} callSid - Twilio call SID
 * @returns {Object} Session object
 */
function getSession(callSid) {
  let s = sessions.get(callSid);
  if (!s) {
    s = newSession();
    sessions.set(callSid, s);
  }
  s.lastSeen = Date.now();
  return s;
}

/**
 * Clear session
 * @param {string} callSid - Twilio call SID
 */
function clearSession(callSid) {
  sessions.delete(callSid);
}

/**
 * Clean up stale sessions (older than 15 minutes)
 */
function cleanupStaleSessions() {
  const now = Date.now();
  const TTL = 15 * 60 * 1000; // 15 minutes

  for (const [sid, s] of sessions) {
    if (now - s.lastSeen > TTL) {
      sessions.delete(sid);
    }
  }
}

// Run cleanup every minute
setInterval(cleanupStaleSessions, 60 * 1000);

module.exports = {
  newSession,
  getSession,
  clearSession,
  cleanupStaleSessions
};
