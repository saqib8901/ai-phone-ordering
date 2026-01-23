// src/routes/crm-config.js
// API routes for CRM configuration management

const express = require('express');
const router = express.Router();
const { requireAuth, requireAdmin } = require('../middleware/auth');
const dbMulti = require('../lib/database-multitenant');

/**
 * GET /api/tenants/:id/crm-config
 * Get CRM configuration for a tenant
 * Auth: User must be owner of tenant OR admin
 */
router.get('/tenants/:id/crm-config', requireAuth, (req, res) => {
  try {
    const tenantId = parseInt(req.params.id);

    // Authorization check
    if (req.user.role !== 'admin' && req.user.tenantId !== tenantId) {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }

    const crmConfig = dbMulti.getCrmConfig(tenantId);

    // If no CRM config, return defaults
    if (!crmConfig) {
      return res.json({
        success: true,
        crmConfig: {
          provider: 'none',
          apiKey: null,
          locationId: null,
          endpoint: null,
          syncEnabled: false,
          syncContacts: true,
          syncCalls: true,
          syncAppointments: true
        }
      });
    }

    // Mask API key for security (show only last 4 characters)
    if (crmConfig.apiKey) {
      const maskedKey = '***' + crmConfig.apiKey.slice(-4);
      crmConfig.apiKey = maskedKey;
    }

    res.json({
      success: true,
      crmConfig
    });
  } catch (error) {
    console.error('[CRM Config] Get error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * PUT /api/tenants/:id/crm-config
 * Update CRM configuration for a tenant
 * Auth: User must be owner of tenant OR admin
 */
router.put('/tenants/:id/crm-config', requireAuth, (req, res) => {
  try {
    const tenantId = parseInt(req.params.id);
    const { provider, apiKey, locationId, endpoint, syncEnabled, syncContacts, syncCalls, syncAppointments } = req.body;

    // Authorization check
    if (req.user.role !== 'admin' && req.user.tenantId !== tenantId) {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }

    // Validate provider
    const validProviders = ['none', 'gohighlevel', 'healow'];
    if (provider && !validProviders.includes(provider)) {
      return res.status(400).json({
        success: false,
        error: `Invalid CRM provider. Must be one of: ${validProviders.join(', ')}`
      });
    }

    // If provider is not 'none', require API key and location ID
    if (provider && provider !== 'none') {
      if (!apiKey && !locationId) {
        return res.status(400).json({
          success: false,
          error: 'API key and location ID are required for CRM integration'
        });
      }
    }

    // Update CRM config
    dbMulti.updateCrmConfig(tenantId, {
      provider: provider || 'none',
      apiKey: apiKey || null,
      locationId: locationId || null,
      endpoint: endpoint || null,
      syncEnabled: syncEnabled !== undefined ? syncEnabled : false,
      syncContacts: syncContacts !== undefined ? syncContacts : true,
      syncCalls: syncCalls !== undefined ? syncCalls : true,
      syncAppointments: syncAppointments !== undefined ? syncAppointments : true
    });

    // Clear cached CRM client for this tenant (force reload on next call)
    const crmService = require('../services/crm');
    crmService.clearClientCache(tenantId);

    console.log(`[CRM Config] Updated CRM config for tenant ${tenantId} to provider: ${provider || 'none'}`);

    res.json({
      success: true,
      message: 'CRM configuration updated successfully'
    });
  } catch (error) {
    console.error('[CRM Config] Update error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * POST /api/tenants/:id/crm-test
 * Test CRM connection for a tenant
 * Auth: User must be owner of tenant OR admin
 */
router.post('/tenants/:id/crm-test', requireAuth, async (req, res) => {
  try {
    const tenantId = parseInt(req.params.id);

    // Authorization check
    if (req.user.role !== 'admin' && req.user.tenantId !== tenantId) {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }

    const crmService = require('../services/crm');
    const client = crmService.getClient(tenantId);

    if (!client) {
      return res.json({
        success: false,
        error: 'CRM not configured for this tenant'
      });
    }

    // Test with dummy contact data
    const testContact = {
      name: 'Test Contact',
      phone: '+15555551234',
      email: 'test@example.com',
      metadata: {
        source: 'connection_test',
        agentTemplate: 'test',
        callSid: 'test_call_sid'
      }
    };

    try {
      const result = await client.syncContact(testContact);
      console.log(`[CRM Test] Connection test succeeded for tenant ${tenantId}`);

      res.json({
        success: true,
        message: 'CRM connection successful',
        result: {
          contactId: result.contactId || result.patientId,
          created: result.created,
          provider: client.provider
        }
      });
    } catch (testError) {
      console.error(`[CRM Test] Connection test failed for tenant ${tenantId}:`, testError.message);

      res.json({
        success: false,
        error: `CRM connection failed: ${testError.message}`
      });
    }
  } catch (error) {
    console.error('[CRM Test] Error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

module.exports = router;
