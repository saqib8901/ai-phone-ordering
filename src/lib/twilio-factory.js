// src/lib/twilio-factory.js
// Twilio client factory for per-tenant Twilio account support

const twilio = require('twilio');

// Global Twilio client (fallback for tenants without custom credentials)
const globalAccountSid = process.env.TWILIO_ACCOUNT_SID;
const globalAuthToken = process.env.TWILIO_AUTH_TOKEN;
let globalClient = null;

if (globalAccountSid && globalAuthToken && globalAccountSid.startsWith('AC')) {
  try {
    globalClient = twilio(globalAccountSid, globalAuthToken);
    console.log('[Twilio Factory] Global Twilio client initialized');
  } catch (err) {
    console.error('[Twilio Factory] Failed to initialize global client:', err.message);
  }
}

/**
 * Get Twilio client for a specific tenant
 * @param {number} tenantId - Tenant ID
 * @returns {Object|null} Twilio client instance
 */
function getTwilioClient(tenantId) {
  const dbMulti = require('./database-multitenant');

  try {
    const settings = dbMulti.getTenantSettings(tenantId);

    // Check if tenant has custom Twilio credentials
    if (settings?.use_custom_twilio &&
        settings.twilio_account_sid &&
        settings.twilio_auth_token &&
        settings.twilio_account_sid.startsWith('AC')) {

      console.log(`[Twilio Factory] Using custom Twilio account for tenant ${tenantId}`);

      try {
        return twilio(settings.twilio_account_sid, settings.twilio_auth_token);
      } catch (err) {
        console.error(`[Twilio Factory] Failed to create client for tenant ${tenantId}:`, err.message);
        console.error(`[Twilio Factory] Tenant has custom Twilio enabled but credentials failed - NOT falling back to global`);
        return null;  // Fail - don't use platform credentials when tenant has custom Twilio enabled
      }
    }

    // Use global Twilio account
    console.log(`[Twilio Factory] Using global Twilio account for tenant ${tenantId}`);
    return globalClient;
  } catch (error) {
    console.error(`[Twilio Factory] Error getting client for tenant ${tenantId}:`, error.message);
    return globalClient;
  }
}

/**
 * Get global Twilio client (for webhook validation, etc.)
 * @returns {Object|null} Global Twilio client
 */
function getGlobalTwilioClient() {
  return globalClient;
}

/**
 * Get Twilio credentials for a tenant (for API operations)
 * @param {number} tenantId - Tenant ID
 * @returns {{accountSid: string, authToken: string}|null}
 */
function getTwilioCredentials(tenantId) {
  const dbMulti = require('./database-multitenant');

  try {
    const settings = dbMulti.getTenantSettings(tenantId);

    if (settings?.use_custom_twilio &&
        settings.twilio_account_sid &&
        settings.twilio_auth_token) {
      return {
        accountSid: settings.twilio_account_sid,
        authToken: settings.twilio_auth_token
      };
    }

    // Return global credentials
    if (globalAccountSid && globalAuthToken) {
      return {
        accountSid: globalAccountSid,
        authToken: globalAuthToken
      };
    }

    return null;
  } catch (error) {
    console.error(`[Twilio Factory] Error getting credentials for tenant ${tenantId}:`, error.message);
    return null;
  }
}

module.exports = {
  getTwilioClient,
  getGlobalTwilioClient,
  getTwilioCredentials
};
