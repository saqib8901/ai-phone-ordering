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
 */
router.put('/:id/settings', requireAuth, (req, res) => {
  try {
    const { id } = req.params;
    const settings = req.body;

    dbMulti.updateTenantSettings(parseInt(id), settings);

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
    if (req.user.role !== 'admin' && req.user.tenantId !== tenantId) {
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
      ...tenant,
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

module.exports = router;
