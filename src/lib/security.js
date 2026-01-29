/**
 * Security and Guardrails Module
 *
 * Detects inappropriate content, malicious activity, and enforces safety rules
 */

const db = require('./database');

/**
 * Check for inappropriate content in user input
 * @param {string} userInput - User's message
 * @returns {object} - {violated: boolean, reason: string|null}
 */
function checkGuardrails(userInput) {
  if (!userInput || typeof userInput !== 'string') {
    return { violated: false };
  }

  const lowerInput = userInput.toLowerCase();

  // Inappropriate topics (sex, politics, religion)
  const inappropriateKeywords = [
    // Sexual content
    'sex', 'sexual', 'porn', 'nude', 'naked', 'fuck', 'dick', 'cock', 'pussy',
    'ass', 'boob', 'tit', 'breast', 'penis', 'vagina', 'anal', 'orgasm', 'masturbat',

    // Political content
    'trump', 'biden', 'democrat', 'republican', 'liberal', 'conservative',
    'election', 'vote', 'politician', 'congress', 'senate',

    // Religious content (when used in inappropriate context)
    'god damn', 'goddamn', 'jesus christ', 'holy shit', 'go to hell'
  ];

  for (const keyword of inappropriateKeywords) {
    if (lowerInput.includes(keyword)) {
      console.log(`[Security] Guardrail violated: inappropriate keyword "${keyword}"`);
      return {
        violated: true,
        reason: 'inappropriate_topic',
        keyword
      };
    }
  }

  // Harassment/abuse
  const abusiveKeywords = [
    'kill yourself', 'kys', 'retard', 'faggot', 'nigger', 'bitch',
    'cunt', 'whore', 'slut', 'stupid', 'idiot', 'dumb'
  ];

  for (const keyword of abusiveKeywords) {
    if (lowerInput.includes(keyword)) {
      console.log(`[Security] Guardrail violated: abusive keyword "${keyword}"`);
      return {
        violated: true,
        reason: 'harassment',
        keyword
      };
    }
  }

  return { violated: false };
}

/**
 * Detect malicious activity from a caller
 * @param {string} phone - Caller's phone number
 * @param {number} tenantId - Tenant ID
 * @param {number} timeWindow - Time window in seconds (default 3600 = 1 hour)
 * @returns {object} - {malicious: boolean, reason: string|null, details: object}
 */
function detectMaliciousActivity(phone, tenantId, timeWindow = 3600) {
  if (!phone) {
    return { malicious: false };
  }

  const cutoffTime = Date.now() - (timeWindow * 1000);

  // Check for repeated calls in time window
  const recentCalls = db.prepare(`
    SELECT COUNT(*) as count, MAX(created_at) as last_call
    FROM call_logs
    WHERE customer_phone = ?
      AND tenant_id = ?
      AND created_at > ?
  `).get(phone, tenantId, cutoffTime);

  if (recentCalls.count > 5) {
    console.log(`[Security] Malicious activity detected: ${recentCalls.count} calls in ${timeWindow}s from ${phone}`);
    return {
      malicious: true,
      reason: 'excessive_calls',
      details: {
        callCount: recentCalls.count,
        timeWindow: timeWindow,
        lastCall: recentCalls.last_call
      }
    };
  }

  // Check for duplicate appointment submissions
  try {
    const duplicateAppointments = db.prepare(`
      SELECT COUNT(*) as count
      FROM appointment_requests
      WHERE patient_phone = ?
        AND tenant_id = ?
        AND created_at > ?
    `).get(phone, tenantId, cutoffTime);

    if (duplicateAppointments.count > 3) {
      console.log(`[Security] Malicious activity detected: ${duplicateAppointments.count} appointment requests in ${timeWindow}s from ${phone}`);
      return {
        malicious: true,
        reason: 'excessive_appointments',
        details: {
          appointmentCount: duplicateAppointments.count,
          timeWindow: timeWindow
        }
      };
    }
  } catch (err) {
    // appointment_requests table might not exist for all tenants
    console.log('[Security] Could not check duplicate appointments:', err.message);
  }

  // Check for short duration calls (possible spam/robocalls)
  const shortCalls = db.prepare(`
    SELECT COUNT(*) as count
    FROM call_logs
    WHERE customer_phone = ?
      AND tenant_id = ?
      AND created_at > ?
      AND duration < 10
  `).get(phone, tenantId, cutoffTime);

  if (shortCalls.count > 3) {
    console.log(`[Security] Possible spam activity: ${shortCalls.count} short calls (<10s) from ${phone}`);
    return {
      malicious: true,
      reason: 'excessive_short_calls',
      details: {
        shortCallCount: shortCalls.count,
        timeWindow: timeWindow
      }
    };
  }

  return { malicious: false };
}

/**
 * Check if caller should be rate limited
 * @param {string} phone - Caller's phone number
 * @param {number} tenantId - Tenant ID
 * @returns {boolean} - True if should be rate limited
 */
function shouldRateLimit(phone, tenantId) {
  const activity = detectMaliciousActivity(phone, tenantId, 3600); // 1 hour window
  return activity.malicious;
}

/**
 * Log security event
 * @param {string} eventType - Type of event (guardrail_violation, malicious_activity, etc.)
 * @param {string} callSid - Twilio call SID
 * @param {number} tenantId - Tenant ID
 * @param {object} details - Additional details
 */
function logSecurityEvent(eventType, callSid, tenantId, details) {
  try {
    console.log(`[Security] Event: ${eventType} for call ${callSid}`, details);

    // Log to database if needed (optional - could create security_events table)
    // For now, just console logging is sufficient
  } catch (err) {
    console.error('[Security] Failed to log security event:', err.message);
  }
}

/**
 * Get security summary for a caller
 * @param {string} phone - Caller's phone number
 * @param {number} tenantId - Tenant ID
 * @returns {object} - Security summary
 */
function getCallerSecuritySummary(phone, tenantId) {
  const recentActivity = detectMaliciousActivity(phone, tenantId, 3600);
  const allTimeActivity = detectMaliciousActivity(phone, tenantId, 86400 * 30); // 30 days

  // Get call history
  const callHistory = db.prepare(`
    SELECT COUNT(*) as total_calls,
           AVG(duration) as avg_duration,
           MAX(created_at) as last_call
    FROM call_logs
    WHERE customer_phone = ?
      AND tenant_id = ?
  `).get(phone, tenantId);

  return {
    phone,
    tenantId,
    recentActivity,
    allTimeActivity,
    callHistory: {
      totalCalls: callHistory.total_calls,
      averageDuration: Math.round(callHistory.avg_duration),
      lastCall: callHistory.last_call
    },
    isRateLimited: recentActivity.malicious,
    riskScore: calculateRiskScore(recentActivity, allTimeActivity, callHistory)
  };
}

/**
 * Calculate risk score for a caller (0-100)
 * @param {object} recentActivity - Recent malicious activity
 * @param {object} allTimeActivity - All-time malicious activity
 * @param {object} callHistory - Call history stats
 * @returns {number} - Risk score (0 = low risk, 100 = high risk)
 */
function calculateRiskScore(recentActivity, allTimeActivity, callHistory) {
  let score = 0;

  // Recent malicious activity (heavy weight)
  if (recentActivity.malicious) {
    if (recentActivity.reason === 'excessive_calls') {
      score += 40;
    } else if (recentActivity.reason === 'excessive_short_calls') {
      score += 30;
    } else if (recentActivity.reason === 'excessive_appointments') {
      score += 35;
    }
  }

  // All-time malicious activity (moderate weight)
  if (allTimeActivity.malicious && !recentActivity.malicious) {
    score += 20;
  }

  // Very short average call duration (possible spam)
  if (callHistory.avg_duration < 15) {
    score += 15;
  }

  // High call volume
  if (callHistory.total_calls > 10) {
    score += 10;
  }

  return Math.min(score, 100);
}

module.exports = {
  checkGuardrails,
  detectMaliciousActivity,
  shouldRateLimit,
  logSecurityEvent,
  getCallerSecuritySummary
};
