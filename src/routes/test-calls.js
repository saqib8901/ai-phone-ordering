// src/routes/test-calls.js
// API routes for test call management

const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const dbMulti = require('../lib/database-multitenant');
const twilio = require('twilio');

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const baseUrl = process.env.BASE_URL || 'http://localhost:3000';

let twilioClient = null;
// Only initialize Twilio if credentials are properly configured
if (accountSid && authToken && accountSid.startsWith('AC')) {
  try {
    twilioClient = twilio(accountSid, authToken);
  } catch (err) {
    console.error('[Test Calls] Failed to initialize Twilio client:', err.message);
  }
}

/**
 * POST /api/test-calls/initiate
 * Initiate a test call to verify AI agent
 * Requires authentication
 */
router.post('/test-calls/initiate', requireAuth, async (req, res) => {
  try {
    const { phoneNumber } = req.body;
    const tenantId = req.user.tenantId;

    // Validate user has a tenant
    if (!tenantId) {
      return res.status(400).json({ error: 'No tenant associated with user' });
    }

    // Get tenant details
    const tenant = dbMulti.getTenant(tenantId);
    if (!tenant) {
      return res.status(404).json({ error: 'Tenant not found' });
    }

    // Validate tenant has phone number assigned
    if (!tenant.twilio_phone_number) {
      return res.status(400).json({
        error: 'No phone number assigned yet. Please wait for admin approval.'
      });
    }

    // Validate tenant has agent template selected
    if (!tenant.agent_template_key) {
      return res.status(400).json({
        error: 'Please select an AI agent type first'
      });
    }

    // Validate phone number format (E.164)
    if (!phoneNumber || !/^\+[1-9]\d{1,14}$/.test(phoneNumber)) {
      return res.status(400).json({
        error: 'Invalid phone number format. Use E.164 format: +1234567890'
      });
    }

    // Check if Twilio is configured
    if (!twilioClient) {
      return res.status(503).json({
        error: 'Twilio not configured. Please contact support.'
      });
    }

    console.log(`[Test Call] Initiating test call from ${tenant.twilio_phone_number} to ${phoneNumber}`);

    // Initiate outbound call via Twilio with test flag
    const call = await twilioClient.calls.create({
      to: phoneNumber,
      from: tenant.twilio_phone_number,
      url: `${baseUrl}/twilio/voice?test=true`,
      statusCallback: `${baseUrl}/twilio/status`,
      statusCallbackMethod: 'POST',
      statusCallbackEvent: ['completed'],
      timeout: 30 // Ring for 30 seconds before giving up
    });

    console.log(`[Test Call] Created test call ${call.sid} for tenant ${tenantId}`);

    // Log activity
    dbMulti.logActivity({
      tenantId,
      userId: req.user.id,
      action: 'test_call_initiated',
      resourceType: 'call',
      resourceId: null,
      details: `Initiated test call to ${phoneNumber}`,
      ipAddress: req.ip
    });

    res.json({
      success: true,
      callSid: call.sid,
      message: 'Test call initiated. You should receive a call shortly.'
    });
  } catch (error) {
    console.error('[Test Call] Error:', error);

    // Handle Twilio-specific errors
    if (error.code) {
      return res.status(400).json({
        error: `Twilio error: ${error.message}`,
        code: error.code
      });
    }

    res.status(500).json({ error: 'Failed to initiate test call' });
  }
});

/**
 * GET /api/test-calls
 * Get test call history for the authenticated tenant
 * Requires authentication
 */
router.get('/test-calls', requireAuth, (req, res) => {
  try {
    const tenantId = req.user.tenantId;

    // Validate user has a tenant
    if (!tenantId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Get all calls for this tenant
    const allCalls = dbMulti.getCallLogsByTenant(tenantId);

    // Filter to only test calls
    const testCalls = allCalls
      .filter(call => call.is_test_call === 1)
      .map(call => ({
        id: call.id,
        callSid: call.call_sid,
        customerPhone: call.customer_phone,
        duration: call.duration_seconds,
        confidenceScore: call.avg_confidence ? Math.round(call.avg_confidence * 100) : null,
        transcript: call.transcript,
        status: call.escalation_reason ? 'escalated' : 'completed',
        agentTemplateUsed: call.agent_template_used,
        createdAt: call.created_at
      }))
      .sort((a, b) => b.createdAt - a.createdAt); // Most recent first

    console.log(`[Test Calls] Returned ${testCalls.length} test calls for tenant ${tenantId}`);

    res.json({ calls: testCalls });
  } catch (error) {
    console.error('[Test Calls] Error:', error);
    res.status(500).json({ error: 'Failed to get test calls' });
  }
});

/**
 * GET /api/test-calls/:callSid
 * Get detailed information about a specific test call
 * Requires authentication
 */
router.get('/test-calls/:callSid', requireAuth, (req, res) => {
  try {
    const { callSid } = req.params;
    const tenantId = req.user.tenantId;

    if (!tenantId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Get all calls for this tenant
    const allCalls = dbMulti.getCallLogsByTenant(tenantId);
    const call = allCalls.find(c => c.call_sid === callSid && c.is_test_call === 1);

    if (!call) {
      return res.status(404).json({ error: 'Test call not found' });
    }

    res.json({
      call: {
        id: call.id,
        callSid: call.call_sid,
        customerPhone: call.customer_phone,
        duration: call.duration_seconds,
        confidenceScore: call.avg_confidence ? Math.round(call.avg_confidence * 100) : null,
        transcript: call.transcript,
        transcriptArray: call.transcript ? call.transcript.split('\n') : [],
        status: call.escalation_reason ? 'escalated' : 'completed',
        escalationReason: call.escalation_reason,
        agentTemplateUsed: call.agent_template_used,
        lowConfidenceCount: call.low_confidence_count,
        createdAt: call.created_at
      }
    });
  } catch (error) {
    console.error('[Test Calls] Error:', error);
    res.status(500).json({ error: 'Failed to get test call details' });
  }
});

/**
 * POST /api/tenants/:id/go-live
 * Mark tenant as live (disable test mode)
 * Requires at least 1 successful test call
 * Requires authentication
 */
router.post('/tenants/:id/go-live', requireAuth, (req, res) => {
  try {
    const tenantId = parseInt(req.params.id);

    // Authorization check
    if (req.user.role !== 'admin' && req.user.tenantId !== tenantId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Get tenant
    const tenant = dbMulti.getTenant(tenantId);
    if (!tenant) {
      return res.status(404).json({ error: 'Tenant not found' });
    }

    // Validation: Check phone number assigned
    if (!tenant.twilio_phone_number) {
      return res.status(400).json({
        error: 'Phone number not assigned. Please wait for admin approval.'
      });
    }

    // Validation: Check agent template selected
    if (!tenant.agent_template_key) {
      return res.status(400).json({
        error: 'Please select an AI agent type first'
      });
    }

    // Validation: Check test calls completed
    if (tenant.test_calls_completed < 1) {
      return res.status(400).json({
        error: 'Please complete at least 1 test call before going live'
      });
    }

    // Check if already live
    if (tenant.test_mode_enabled === 0) {
      return res.status(400).json({
        error: 'Tenant is already live',
        goLiveAt: tenant.go_live_at
      });
    }

    // Mark as live
    dbMulti.updateTenantGoLive(tenantId);
    console.log(`[Go Live] Tenant ${tenantId} is now live`);

    // Log activity
    dbMulti.logActivity({
      tenantId,
      userId: req.user.id,
      action: 'tenant_went_live',
      resourceType: 'tenant',
      resourceId: tenantId,
      details: 'Tenant marked as live - test mode disabled',
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: 'Congratulations! Your AI receptionist is now live.',
      goLiveAt: Date.now()
    });
  } catch (error) {
    console.error('[Go Live] Error:', error);
    res.status(500).json({ error: 'Failed to go live' });
  }
});

module.exports = router;
