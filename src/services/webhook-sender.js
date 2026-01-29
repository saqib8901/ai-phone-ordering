/**
 * N8N Webhook Sender Service
 *
 * Sends notifications to tenant-specific N8N webhooks for:
 * - Appointment bookings
 * - Message left by callers
 * - Other custom events
 */

const axios = require('axios');
const dbMulti = require('../lib/database-multitenant');

/**
 * Validate webhook URL format
 * @param {string} url - URL to validate
 * @returns {boolean} - True if valid
 */
function validateWebhookUrl(url) {
  if (!url || typeof url !== 'string') {
    return false;
  }

  try {
    const parsedUrl = new URL(url);
    return parsedUrl.protocol === 'http:' || parsedUrl.protocol === 'https:';
  } catch (err) {
    return false;
  }
}

/**
 * Send webhook with retry logic
 * @param {string} url - Webhook URL
 * @param {object} payload - Data to send
 * @param {number} maxRetries - Maximum retry attempts (default 3)
 * @returns {Promise<object>} - Response data
 */
async function sendWebhookWithRetry(url, payload, maxRetries = 3) {
  let lastError;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      console.log(`[Webhook Sender] Attempt ${attempt}/${maxRetries} to ${url}`);

      const response = await axios.post(url, payload, {
        timeout: 10000, // 10 second timeout
        headers: {
          'Content-Type': 'application/json',
          'User-Agent': 'AI-Phone-Ordering-System/1.0'
        }
      });

      console.log(`[Webhook Sender] ✅ Success (${response.status})`);

      return {
        success: true,
        status: response.status,
        data: response.data,
        attempt
      };

    } catch (err) {
      lastError = err;
      console.error(`[Webhook Sender] ❌ Attempt ${attempt} failed:`, err.message);

      // Don't retry on 4xx errors (client errors - bad request, auth failed, etc.)
      if (err.response && err.response.status >= 400 && err.response.status < 500) {
        console.log(`[Webhook Sender] Client error (${err.response.status}), not retrying`);
        break;
      }

      // Wait before retry (exponential backoff: 1s, 2s, 4s)
      if (attempt < maxRetries) {
        const waitTime = Math.pow(2, attempt - 1) * 1000;
        console.log(`[Webhook Sender] Waiting ${waitTime}ms before retry...`);
        await new Promise(resolve => setTimeout(resolve, waitTime));
      }
    }
  }

  // All retries failed
  return {
    success: false,
    error: lastError.message,
    errorDetails: lastError.response ? {
      status: lastError.response.status,
      data: lastError.response.data
    } : null
  };
}

/**
 * Send webhook notification to tenant's N8N endpoint
 * @param {number} tenantId - Tenant ID
 * @param {string} eventType - Event type ('appointment_booked', 'message_left', etc.)
 * @param {object} payload - Event data
 * @returns {Promise<object>} - Result object
 */
async function sendWebhook(tenantId, eventType, payload) {
  console.log(`[Webhook Sender] Preparing ${eventType} webhook for tenant ${tenantId}`);

  try {
    // Get tenant settings
    const settings = dbMulti.getTenantSettings(tenantId);

    if (!settings) {
      console.error(`[Webhook Sender] ❌ Tenant ${tenantId} not found`);
      return {
        success: false,
        error: 'Tenant not found'
      };
    }

    // Check if webhooks are enabled
    if (!settings.n8n_webhook_enabled) {
      console.log(`[Webhook Sender] ⏭️  Webhooks disabled for tenant ${tenantId}, skipping`);
      return {
        success: true,
        skipped: true,
        reason: 'Webhooks disabled for this tenant'
      };
    }

    // Check if webhook URL is configured
    if (!settings.n8n_webhook_url) {
      console.error(`[Webhook Sender] ❌ No webhook URL configured for tenant ${tenantId}`);
      return {
        success: false,
        error: 'No webhook URL configured'
      };
    }

    // Validate URL
    if (!validateWebhookUrl(settings.n8n_webhook_url)) {
      console.error(`[Webhook Sender] ❌ Invalid webhook URL for tenant ${tenantId}`);
      return {
        success: false,
        error: 'Invalid webhook URL'
      };
    }

    // Prepare webhook payload
    const webhookPayload = {
      type: eventType,
      tenant_id: tenantId,
      timestamp: new Date().toISOString(),
      data: payload
    };

    console.log(`[Webhook Sender] Sending ${eventType} to ${settings.n8n_webhook_url}`);

    // Send webhook with retry
    const result = await sendWebhookWithRetry(settings.n8n_webhook_url, webhookPayload);

    return result;

  } catch (err) {
    console.error(`[Webhook Sender] ❌ Unexpected error:`, err.message);
    return {
      success: false,
      error: err.message
    };
  }
}

/**
 * Send appointment booked notification
 * @param {number} tenantId - Tenant ID
 * @param {object} appointmentData - Appointment details
 * @param {string} callSid - Twilio call SID
 * @param {string} transcriptSummary - Optional conversation summary
 * @returns {Promise<object>} - Result
 */
async function sendAppointmentBooked(tenantId, appointmentData, callSid, transcriptSummary = '') {
  const payload = {
    appointment: appointmentData,
    call_sid: callSid,
    transcript_summary: transcriptSummary
  };

  return await sendWebhook(tenantId, 'appointment_booked', payload);
}

/**
 * Send message left notification
 * @param {number} tenantId - Tenant ID
 * @param {object} messageData - Message details
 * @param {string} callSid - Twilio call SID
 * @param {string} transcriptSummary - Optional conversation summary
 * @returns {Promise<object>} - Result
 */
async function sendMessageLeft(tenantId, messageData, callSid, transcriptSummary = '') {
  const payload = {
    message: messageData,
    call_sid: callSid,
    transcript_summary: transcriptSummary
  };

  return await sendWebhook(tenantId, 'message_left', payload);
}

module.exports = {
  sendWebhook,
  sendAppointmentBooked,
  sendMessageLeft,
  validateWebhookUrl
};
