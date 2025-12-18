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
    langKey: DEFAULT_LANG_KEY,
    languageConfirmed: false,
    greetedReturning: false,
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
