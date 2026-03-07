// src/routes/tenants.js
const express = require('express');
const router = express.Router();
const dbMulti = require('../lib/database-multitenant');
const db = require('../lib/database');
const { requireAuth, requireAdmin } = require('../middleware/auth');

/**
 * GET /api/tenants
 * Get all tenants (admin only)
 */
router.get('/', requireAdmin, (req, res) => {
  try {
    const tenants = dbMulti.getAllTenants();

    res.json({
      success: true,
      tenants: tenants.map(t => ({
        id: t.id,
        businessName: t.business_name,
        businessType: t.business_type,
        phoneNumber: t.phone_number,
        email: t.email,
        status: t.status,
        twilioPhoneNumber: t.twilio_phone_number,
        agentTemplateKey: t.agent_template_key,
        agentCustomPrompt: t.agent_custom_prompt,
        testModeEnabled: t.test_mode_enabled,
        testCallsCompleted: t.test_calls_completed,
        goLiveAt: t.go_live_at,
        createdAt: t.created_at,
        updatedAt: t.updated_at
      }))
    });

  } catch (error) {
    console.error('[Tenants] Get all error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * GET /api/tenants/:id
 * Get tenant by ID
 */
router.get('/:id', requireAuth, (req, res) => {
  try {
    const { id } = req.params;
    const tenant = dbMulti.getTenant(parseInt(id));

    if (!tenant) {
      return res.status(404).json({
        success: false,
        error: 'Tenant not found'
      });
    }

    // Get tenant settings
    const settings = dbMulti.getTenantSettings(tenant.id);

    // Get tenant users
    const users = dbMulti.getUsersByTenant(tenant.id);

    res.json({
      success: true,
      tenant: {
        id: tenant.id,
        businessName: tenant.business_name,
        businessType: tenant.business_type,
        phoneNumber: tenant.phone_number,
        email: tenant.email,
        status: tenant.status,
        twilioPhoneNumber: tenant.twilio_phone_number,
        agentTemplateKey: tenant.agent_template_key,
        agentCustomPrompt: tenant.agent_custom_prompt,
        testModeEnabled: tenant.test_mode_enabled,
        testCallsCompleted: tenant.test_calls_completed,
        goLiveAt: tenant.go_live_at,
        settings,
        users,
        createdAt: tenant.created_at,
        updatedAt: tenant.updated_at
      }
    });

  } catch (error) {
    console.error('[Tenants] Get tenant error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * POST /api/tenants
 * Create new tenant (admin only)
 */
router.post('/', requireAdmin, async (req, res) => {
  try {
    const { businessName, businessType, phoneNumber, email, twilioPhoneNumber, adminUser } = req.body;

    if (!businessName || !email) {
      return res.status(400).json({
        success: false,
        error: 'Business name and email required'
      });
    }

    // Create tenant
    const tenantId = dbMulti.createTenant({
      businessName,
      businessType,
      phoneNumber,
      email,
      twilioPhoneNumber
    });

    // Create admin user for this tenant if provided
    let userId = null;
    if (adminUser && adminUser.email && adminUser.password) {
      userId = await dbMulti.createUser({
        tenantId,
        email: adminUser.email,
        password: adminUser.password,
        fullName: adminUser.fullName || 'Admin',
        role: 'user'
      });
    }

    res.status(201).json({
      success: true,
      tenantId,
      userId,
      message: 'Tenant created successfully'
    });

  } catch (error) {
    console.error('[Tenants] Create tenant error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * DELETE /api/tenants/:id
 * Delete a tenant and all associated data (admin only)
 * DANGEROUS: This cascades to delete users, calls, phone requests, settings, etc.
 */
router.delete('/:id', requireAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const tenantId = parseInt(id);

    // Get tenant info before deleting (for logging)
    const tenant = dbMulti.getTenant(tenantId);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        error: 'Tenant not found'
      });
    }

    // Prevent deletion of demo tenant
    if (tenant.business_name === 'Demo Pizza Restaurant' || tenantId === 1) {
      return res.status(403).json({
        success: false,
        error: 'Cannot delete demo tenant'
      });
    }

    // Delete tenant (cascades to all related data via foreign keys)
    dbMulti.deleteTenant(tenantId);

    console.log(`[Tenants] Deleted tenant ${tenantId} (${tenant.business_name}) by admin user ${req.user.id}`);

    res.json({
      success: true,
      message: `Tenant "${tenant.business_name}" deleted successfully`
    });

  } catch (error) {
    console.error('[Tenants] Delete tenant error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * PUT /api/tenants/:id
 * Update tenant (admin only)
 */
router.put('/:id', requireAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const { businessName, businessType, phoneNumber, email, status, twilioPhoneNumber } = req.body;

    const tenant = dbMulti.getTenant(parseInt(id));
    if (!tenant) {
      return res.status(404).json({
        success: false,
        error: 'Tenant not found'
      });
    }

    dbMulti.updateTenant(parseInt(id), {
      businessName: businessName || tenant.business_name,
      businessType: businessType || tenant.business_type,
      phoneNumber: phoneNumber || tenant.phone_number,
      email: email || tenant.email,
      status: status || tenant.status,
      twilioPhoneNumber: twilioPhoneNumber || tenant.twilio_phone_number
    });

    res.json({
      success: true,
      message: 'Tenant updated successfully'
    });

  } catch (error) {
    console.error('[Tenants] Update tenant error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * GET /api/tenants/:id/stats
 * Get tenant statistics
 */
router.get('/:id/stats', requireAuth, (req, res) => {
  try {
    const { id } = req.params;
    const tenantId = parseInt(id);

    const tenant = dbMulti.getTenant(tenantId);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        error: 'Tenant not found'
      });
    }

    // Get call logs for this tenant
    const allCalls = db.db.prepare(`
      SELECT * FROM call_logs WHERE tenant_id = ? ORDER BY created_at DESC
    `).all(tenantId);

    const stats = {
      totalCalls: allCalls.length,
      completedCalls: allCalls.filter(c => c.final_status === 'completed').length,
      failedCalls: allCalls.filter(c => c.final_status === 'failed').length,
      escalatedCalls: allCalls.filter(c => c.escalated === 1).length,
      avgConfidence: allCalls.length > 0
        ? (allCalls.reduce((sum, c) => sum + (c.confidence_score || 0), 0) / allCalls.length).toFixed(2)
        : '0.00',
      avgDuration: allCalls.length > 0
        ? Math.round(allCalls.reduce((sum, c) => sum + (c.duration_seconds || 0), 0) / allCalls.length)
        : 0
    };

    // Get orders for this tenant
    const orders = db.db.prepare(`
      SELECT * FROM orders WHERE tenant_id = ?
    `).all(tenantId);

    res.json({
      success: true,
      stats: {
        ...stats,
        totalOrders: orders.length,
        successRate: stats.totalCalls > 0
          ? ((stats.completedCalls / stats.totalCalls) * 100).toFixed(1)
          : '0.0'
      }
    });

  } catch (error) {
    console.error('[Tenants] Get stats error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * GET /api/tenants/:id/calls
 * Get call logs for a specific tenant (admin or own tenant)
 */
router.get('/:id/calls', requireAuth, (req, res) => {
  try {
    const { id } = req.params;

    // Admin can view any tenant's calls; business users can only view their own
    if (req.user.role !== 'admin' && String(req.user.tenantId) !== String(id)) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    const calls = dbMulti.getCallLogsByTenant(id);
    res.json({
      success: true,
      count: calls.length,
      calls
    });
  } catch (error) {
    console.error('Error fetching tenant calls:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/tenants/:id/settings
 * Get tenant settings
 */
router.get('/:id/settings', requireAuth, (req, res) => {
  try {
    const { id } = req.params;
    const settings = dbMulti.getTenantSettings(parseInt(id));

    if (!settings) {
      return res.status(404).json({
        success: false,
        error: 'Settings not found'
      });
    }

    res.json({
      success: true,
      settings
    });

  } catch (error) {
    console.error('[Tenants] Get settings error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * PUT /api/tenants/:id/settings
 * Update tenant settings
 * Also handles agentTemplateKey if provided
 */
router.put('/:id/settings', requireAuth, (req, res) => {
  try {
    const { id } = req.params;
    const tenantId = parseInt(id);
    const settings = req.body;

    // Verify ownership: admin can update any, business users only their own
    if (req.user.role !== 'admin' && String(req.user.tenantId) !== String(tenantId)) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    // Extract fields that go to the tenants table (not tenant_settings)
    const { agentTemplateKey, agentCustomPrompt, businessName, businessAddress, ...tenantSettings } = settings;

    // If businessAddress is provided, store it inside settings_json
    if (businessAddress !== undefined) {
      const current = dbMulti.getTenantSettings(tenantId);
      let existingJson = {};
      try { existingJson = JSON.parse(current?.settings_json || '{}'); } catch { /* ignore */ }
      tenantSettings.settings_json = JSON.stringify({ ...existingJson, businessAddress });
    }

    // Validate Twilio credentials if being set
    if (tenantSettings.use_custom_twilio && tenantSettings.twilio_account_sid) {
      if (!tenantSettings.twilio_account_sid.startsWith('AC')) {
        return res.status(400).json({
          success: false,
          error: 'Invalid Twilio Account SID format (must start with AC)'
        });
      }
    }

    // Update tenant_settings (business hours, address, GHL, N8N, etc.)
    if (Object.keys(tenantSettings).length > 0) {
      dbMulti.updateTenantSettings(tenantId, tenantSettings);
    }

    // Update business name if provided (goes to tenants table)
    if (businessName) {
      const currentTenant = dbMulti.getTenant(tenantId);
      if (currentTenant) {
        dbMulti.updateTenant(tenantId, { ...currentTenant, businessName });
      }
    }

    // Update agent_custom_prompt if provided (goes to tenants table)
    if (agentCustomPrompt !== undefined) {
      const currentTenant = dbMulti.getTenant(tenantId);
      const templateKey = currentTenant?.agent_template_key || 'restaurant';
      dbMulti.updateTenantAgent(tenantId, templateKey, agentCustomPrompt);
    }

    // Update agent_template_key if provided (goes to tenants table)
    if (agentTemplateKey) {
      const agentTemplates = require('../services/agent-templates');
      const template = agentTemplates.getTemplate(agentTemplateKey);

      if (!template) {
        return res.status(400).json({
          success: false,
          error: 'Invalid agent template key'
        });
      }

      // Preserve existing custom prompt when only updating template
      const existingTenant = dbMulti.getTenant(tenantId);
      dbMulti.updateTenantAgent(tenantId, agentTemplateKey, existingTenant?.agent_custom_prompt || null);
      console.log(`[Tenants] Updated agent template to ${agentTemplateKey} for tenant ${tenantId}`);

      // Log activity
      dbMulti.logActivity({
        tenantId,
        userId: req.user.id,
        action: 'agent_template_updated',
        resourceType: 'tenant',
        resourceId: tenantId,
        details: `Changed agent template to ${agentTemplateKey}`,
        ipAddress: req.ip
      });
    }

    res.json({
      success: true,
      message: 'Settings updated successfully'
    });

  } catch (error) {
    console.error('[Tenants] Update settings error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * PUT /api/tenants/:id/phone
 * Update tenant Twilio phone number (owner/admin only)
 */
router.put('/:id/phone', requireAuth, (req, res) => {
  try {
    const { id } = req.params;
    const { twilioPhoneNumber } = req.body;
    const tenantId = parseInt(id);

    // Debug logging for authorization troubleshooting
    console.log('[DEBUG] Phone update authorization check:', {
      userRole: req.user.role,
      userTenantId: req.user.tenantId,
      userTenantIdType: typeof req.user.tenantId,
      requestTenantId: tenantId,
      requestTenantIdType: typeof tenantId,
      isAdmin: req.user.role === 'admin',
      tenantIdMatch: req.user.tenantId === tenantId,
      fullUser: req.user
    });

    // Authorization: User must be owner of this tenant OR admin
    if (req.user.role !== 'admin' && String(req.user.tenantId) !== String(tenantId)) {
      console.log('[DEBUG] Authorization DENIED - 403 returned');
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions'
      });
    }

    console.log('[DEBUG] Authorization PASSED');

    if (!twilioPhoneNumber) {
      return res.status(400).json({
        success: false,
        error: 'Twilio phone number is required'
      });
    }

    // Validate phone number format (E.164: +1234567890)
    const phoneRegex = /^\+[1-9]\d{1,14}$/;
    if (!phoneRegex.test(twilioPhoneNumber)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid phone number format. Use E.164 format (e.g., +15551234567)'
      });
    }

    const tenant = dbMulti.getTenant(tenantId);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        error: 'Tenant not found'
      });
    }

    // Check if phone number is already assigned to another tenant
    const existingTenant = dbMulti.getTenantByPhone(twilioPhoneNumber);
    if (existingTenant && existingTenant.id !== tenantId) {
      return res.status(409).json({
        success: false,
        error: 'This phone number is already assigned to another business'
      });
    }

    // Update tenant with new phone number
    dbMulti.updateTenant(tenantId, {
      businessName: tenant.business_name,
      businessType: tenant.business_type,
      phoneNumber: tenant.phone_number,
      email: tenant.email,
      status: tenant.status,
      twilioPhoneNumber
    });

    // Log activity
    dbMulti.logActivity({
      tenantId,
      userId: req.user.id,
      action: 'phone_number_updated',
      resourceType: 'tenant',
      resourceId: tenantId,
      details: JSON.stringify({
        oldNumber: tenant.twilio_phone_number,
        newNumber: twilioPhoneNumber
      }),
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: 'Phone number updated successfully',
      twilioPhoneNumber
    });

  } catch (error) {
    console.error('[Tenants] Update phone error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * PUT /api/tenants/:id/twilio-credentials
 * Update tenant Twilio credentials (admin only for security)
 */
router.put('/:id/twilio-credentials', requireAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const { useCustomTwilio, twilioAccountSid, twilioAuthToken } = req.body;
    const tenantId = parseInt(id);

    const tenant = dbMulti.getTenant(tenantId);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        error: 'Tenant not found'
      });
    }

    // Validate inputs if enabling custom Twilio
    if (useCustomTwilio) {
      if (!twilioAccountSid || !twilioAuthToken) {
        return res.status(400).json({
          success: false,
          error: 'Twilio Account SID and Auth Token are required'
        });
      }

      // Validate Account SID format
      if (!twilioAccountSid.startsWith('AC')) {
        return res.status(400).json({
          success: false,
          error: 'Invalid Twilio Account SID format (should start with AC)'
        });
      }

      // Test credentials by creating a client
      const twilio = require('twilio');
      try {
        const testClient = twilio(twilioAccountSid, twilioAuthToken);
        // Simple test - get account info
        console.log(`[Twilio Credentials] Testing credentials for tenant ${tenantId}...`);
        // Note: We don't await here because we want quick feedback
        // Real validation happens when tenant tries to use it
      } catch (err) {
        return res.status(400).json({
          success: false,
          error: 'Invalid Twilio credentials'
        });
      }
    }

    // Update tenant settings with Twilio credentials
    const dbMulti = require('../lib/database-multitenant');
    const db = require('better-sqlite3')(process.env.DATABASE_PATH || require('path').join(__dirname, '../../data/customers.db'));

    const stmt = db.prepare(`
      UPDATE tenant_settings
      SET use_custom_twilio = ?,
          twilio_account_sid = ?,
          twilio_auth_token = ?,
          updated_at = ?
      WHERE tenant_id = ?
    `);

    stmt.run(
      useCustomTwilio ? 1 : 0,
      useCustomTwilio ? twilioAccountSid : null,
      useCustomTwilio ? twilioAuthToken : null,
      Date.now(),
      tenantId
    );

    console.log(`[Twilio Credentials] Updated for tenant ${tenantId}, custom: ${useCustomTwilio}`);

    // Log activity
    dbMulti.logActivity({
      tenantId,
      userId: req.user.id,
      action: 'twilio_credentials_updated',
      resourceType: 'tenant_settings',
      resourceId: tenantId,
      details: useCustomTwilio ? 'Custom Twilio credentials enabled' : 'Custom Twilio credentials disabled',
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: 'Twilio credentials updated successfully',
      useCustomTwilio: useCustomTwilio ? true : false
    });

  } catch (error) {
    console.error('[Tenants] Update Twilio credentials error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * GET /api/tenants/:id/twilio-numbers
 * Get available phone numbers from tenant's Twilio account
 */
router.get('/:id/twilio-numbers', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { areaCode, country = 'US' } = req.query;
    const tenantId = parseInt(id);

    const tenant = dbMulti.getTenant(tenantId);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        error: 'Tenant not found'
      });
    }

    // Get Twilio client for this tenant
    const { getTwilioClient } = require('../lib/twilio-factory');
    const twilioClient = getTwilioClient(tenantId);

    if (!twilioClient) {
      return res.status(503).json({
        success: false,
        error: 'Twilio not configured for this tenant'
      });
    }

    // Search for available numbers
    const searchParams = {
      limit: 20
    };

    if (areaCode) {
      searchParams.areaCode = areaCode;
    }

    console.log(`[Twilio Numbers] Searching for numbers in ${country} for tenant ${tenantId}`);

    const numbers = await twilioClient.availablePhoneNumbers(country).local.list(searchParams);

    const formattedNumbers = numbers.map(num => ({
      phoneNumber: num.phoneNumber,
      friendlyName: num.friendlyName,
      locality: num.locality,
      region: num.region,
      capabilities: num.capabilities
    }));

    res.json({
      success: true,
      numbers: formattedNumbers,
      count: formattedNumbers.length
    });

  } catch (error) {
    console.error('[Twilio Numbers] Search error:', error);

    if (error.code === 20003) {
      return res.status(401).json({
        success: false,
        error: 'Invalid Twilio credentials'
      });
    }

    res.status(500).json({
      success: false,
      error: error.message || 'Failed to search phone numbers'
    });
  }
});

/**
 * POST /api/tenants/:id/twilio-numbers/purchase
 * Purchase a phone number for tenant
 */
router.post('/:id/twilio-numbers/purchase', requireAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const { phoneNumber } = req.body;
    const tenantId = parseInt(id);

    if (!phoneNumber) {
      return res.status(400).json({
        success: false,
        error: 'Phone number is required'
      });
    }

    const tenant = dbMulti.getTenant(tenantId);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        error: 'Tenant not found'
      });
    }

    // Check if number already assigned to another tenant
    const existingTenant = dbMulti.getTenantByPhone(phoneNumber);
    if (existingTenant && existingTenant.id !== tenantId) {
      return res.status(409).json({
        success: false,
        error: 'This phone number is already assigned to another business'
      });
    }

    // Get Twilio client for this tenant
    const { getTwilioClient } = require('../lib/twilio-factory');
    const twilioClient = getTwilioClient(tenantId);

    if (!twilioClient) {
      return res.status(503).json({
        success: false,
        error: 'Twilio not configured for this tenant'
      });
    }

    // Get base URL for webhook configuration
    const baseUrl = process.env.BASE_URL || 'http://localhost:3000';

    console.log(`[Twilio Purchase] Purchasing ${phoneNumber} for tenant ${tenantId}...`);

    // Purchase the phone number
    const purchasedNumber = await twilioClient.incomingPhoneNumbers.create({
      phoneNumber: phoneNumber,
      voiceUrl: `${baseUrl}/twilio/voice`,
      voiceMethod: 'POST',
      statusCallback: `${baseUrl}/twilio/status`,
      statusCallbackMethod: 'POST'
    });

    console.log(`[Twilio Purchase] Successfully purchased ${phoneNumber}, SID: ${purchasedNumber.sid}`);

    // Assign number to tenant
    dbMulti.updateTenant(tenantId, {
      ...tenant,
      twilio_phone_number: phoneNumber
    });

    // Log activity
    dbMulti.logActivity({
      tenantId,
      userId: req.user.id,
      action: 'phone_number_purchased',
      resourceType: 'tenant',
      resourceId: tenantId,
      details: `Purchased and assigned phone number ${phoneNumber}`,
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: 'Phone number purchased and assigned successfully',
      phoneNumber: phoneNumber,
      numberSid: purchasedNumber.sid
    });

  } catch (error) {
    console.error('[Twilio Purchase] Error:', error);

    // Handle specific Twilio errors
    if (error.code === 20003) {
      return res.status(401).json({
        success: false,
        error: 'Invalid Twilio credentials'
      });
    }

    if (error.code === 21452) {
      return res.status(400).json({
        success: false,
        error: 'Phone number is no longer available'
      });
    }

    if (error.code === 21421) {
      return res.status(402).json({
        success: false,
        error: 'Insufficient funds in Twilio account'
      });
    }

    res.status(500).json({
      success: false,
      error: error.message || 'Failed to purchase phone number'
    });
  }
});

module.exports = router;
