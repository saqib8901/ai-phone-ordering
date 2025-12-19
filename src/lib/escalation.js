// src/lib/escalation.js
const callLogger = require('../services/call-logger');
const { stateMachine, STATES } = require('./call-state-machine');

/**
 * Human Escalation Logic
 * Determines when to transfer calls to human agents
 */

// Escalation thresholds (configurable via env vars)
const ESCALATION_CONFIG = {
  MAX_CONFUSION_COUNT: parseInt(process.env.MAX_CONFUSION_COUNT || '3', 10),
  MAX_CLARIFICATION_COUNT: parseInt(process.env.MAX_CLARIFICATION_COUNT || '4', 10),
  MIN_CONFIDENCE_THRESHOLD: parseFloat(process.env.MIN_CONFIDENCE_THRESHOLD || '0.4'),
  ESCALATION_PHONE: process.env.ESCALATION_PHONE || null, // Human agent phone number
  ENABLE_AUTO_ESCALATION: process.env.ENABLE_AUTO_ESCALATION !== 'false'
};

/**
 * Check if call should be escalated
 * @param {string} callSid - Call SID
 * @param {Object} session - Current session
 * @returns {Object} { shouldEscalate: boolean, reason: string }
 */
function shouldEscalate(callSid, session) {
  if (!ESCALATION_CONFIG.ENABLE_AUTO_ESCALATION) {
    return { shouldEscalate: false, reason: null };
  }

  // Reason 1: Too many confusion incidents
  if (session.confusionCount >= ESCALATION_CONFIG.MAX_CONFUSION_COUNT) {
    return {
      shouldEscalate: true,
      reason: `High confusion count (${session.confusionCount})`
    };
  }

  // Reason 2: Too many clarification attempts
  if (session.clarificationAttempts >= ESCALATION_CONFIG.MAX_CLARIFICATION_COUNT) {
    return {
      shouldEscalate: true,
      reason: `Excessive clarifications (${session.clarificationAttempts})`
    };
  }

  // Reason 3: Low confidence score
  const confidence = callLogger.getCurrentConfidence(callSid);
  if (confidence < ESCALATION_CONFIG.MIN_CONFIDENCE_THRESHOLD) {
    return {
      shouldEscalate: true,
      reason: `Low confidence score (${confidence.toFixed(2)})`
    };
  }

  // Reason 4: Customer explicitly requests human
  const lastInput = session.lastUserInput?.toLowerCase() || '';
  const humanKeywords = ['human', 'person', 'representative', 'agent', 'manager', 'speak to someone'];
  if (humanKeywords.some(keyword => lastInput.includes(keyword))) {
    return {
      shouldEscalate: true,
      reason: 'Customer requested human agent'
    };
  }

  return { shouldEscalate: false, reason: null };
}

/**
 * Generate escalation TwiML
 * @param {Object} twiml - Twilio TwiML object
 * @param {string} reason - Escalation reason
 * @param {Object} options - Options (session, callSid)
 * @returns {Promise<Object>} TwiML object
 */
async function escalateCall(twiml, reason, { session, callSid }) {
  console.log(`[Escalation] Escalating call ${callSid}: ${reason}`);

  // Log escalation
  callLogger.endCall(callSid, 'escalated', session.order, true, reason);
  stateMachine.transition(callSid, STATES.ESCALATED, reason);

  if (ESCALATION_CONFIG.ESCALATION_PHONE) {
    // Transfer to human agent
    twiml.say({
      voice: 'Polly.Matthew-Neural'
    }, "Let me connect you with one of our team members who can better assist you.");

    twiml.dial({
      callerId: process.env.TWILIO_PHONE_NUMBER
    }, ESCALATION_CONFIG.ESCALATION_PHONE);

    console.log(`[Escalation] Transferring to ${ESCALATION_CONFIG.ESCALATION_PHONE}`);
  } else {
    // No escalation phone configured, apologize and end call
    twiml.say({
      voice: 'Polly.Matthew-Neural'
    }, "I apologize for the difficulty. Please call back later or visit us in person. Thank you.");

    twiml.hangup();
    console.log(`[Escalation] No escalation phone configured, ending call`);
  }

  return twiml;
}

/**
 * Get escalation warning message
 * @param {string} callSid - Call SID
 * @param {Object} session - Current session
 * @returns {string|null} Warning message or null
 */
function getEscalationWarning(callSid, session) {
  if (!ESCALATION_CONFIG.ENABLE_AUTO_ESCALATION) {
    return null;
  }

  const confusionRemaining = ESCALATION_CONFIG.MAX_CONFUSION_COUNT - session.confusionCount;
  const clarificationRemaining = ESCALATION_CONFIG.MAX_CLARIFICATION_COUNT - session.clarificationAttempts;
  const confidence = callLogger.getCurrentConfidence(callSid);

  // Warning when close to thresholds
  if (confusionRemaining === 1) {
    return "I'm having difficulty understanding. Let me try to help you differently.";
  }

  if (clarificationRemaining === 1) {
    return "Let me make sure I understand correctly.";
  }

  if (confidence < ESCALATION_CONFIG.MIN_CONFIDENCE_THRESHOLD + 0.1) {
    return "I want to make sure I get this right for you.";
  }

  return null;
}

/**
 * Check if manual escalation keyword detected
 * @param {string} userInput - User's speech input
 * @returns {boolean} True if escalation keyword found
 */
function detectManualEscalation(userInput) {
  if (!userInput) return false;

  const escalationKeywords = [
    'talk to a person',
    'speak to someone',
    'human',
    'representative',
    'agent',
    'manager',
    'supervisor',
    'real person',
    'actual person'
  ];

  const lowerInput = userInput.toLowerCase();
  return escalationKeywords.some(keyword => lowerInput.includes(keyword));
}

module.exports = {
  shouldEscalate,
  escalateCall,
  getEscalationWarning,
  detectManualEscalation,
  ESCALATION_CONFIG
};
