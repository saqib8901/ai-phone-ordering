// src/routes/partner-api.js
// API routes for partner dashboard (tenant management, call logs)

const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const { db } = require('../lib/database-multitenant');
const { requirePartnerAuth } = require('../middleware/partner-auth');
const { requireAdmin } = require('../middleware/auth');

// ============================================
// PARTNER ROUTES (require partner auth)
// ============================================

/**
 * GET /api/partner/tenants
 * List partner's assigned tenants
 */
router.get('/tenants', requirePartnerAuth, (req, res) => {
  try {
    const tenants = db.prepare(`
      SELECT * FROM tenants WHERE organization_id = ?
    `).all(req.partnerUser.organizationId);

    res.json({
      success: true,
      tenants: tenants.map(t => ({
        id: t.id,
        businessName: t.business_name,
        businessType: t.business_type,
        status: t.status,
        agentTemplateKey: t.agent_template_key,
        agentCustomPrompt: t.agent_custom_prompt,
        createdAt: t.created_at
      }))
    });

  } catch (error) {
    console.error('[Partner API] List tenants error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * GET /api/partner/tenants/:id
 * Get single tenant detail (with ownership check)
 */
router.get('/tenants/:id', requirePartnerAuth, (req, res) => {
  try {
    const { id } = req.params;
    const tenant = db.prepare(`
      SELECT * FROM tenants WHERE id = ?
    `).get(parseInt(id));

    if (!tenant) {
      return res.status(404).json({
        success: false,
        error: 'Tenant not found'
      });
    }

    // Verify ownership
    if (tenant.organization_id !== req.partnerUser.organizationId) {
      return res.status(403).json({
        success: false,
        error: 'Access denied - tenant does not belong to your organization'
      });
    }

    res.json({
      success: true,
      tenant: {
        id: tenant.id,
        businessName: tenant.business_name,
        businessType: tenant.business_type,
        status: tenant.status,
        agentTemplateKey: tenant.agent_template_key,
        agentCustomPrompt: tenant.agent_custom_prompt,
        createdAt: tenant.created_at,
        updatedAt: tenant.updated_at
      }
    });

  } catch (error) {
    console.error('[Partner API] Get tenant error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * PUT /api/partner/tenants/:id/custom-prompt
 * Update ONLY the custom prompt for a tenant (with ownership check)
 */
router.put('/tenants/:id/custom-prompt', requirePartnerAuth, (req, res) => {
  try {
    const { id } = req.params;
    const { customPrompt } = req.body;

    const tenant = db.prepare(`
      SELECT * FROM tenants WHERE id = ?
    `).get(parseInt(id));

    if (!tenant) {
      return res.status(404).json({
        success: false,
        error: 'Tenant not found'
      });
    }

    // Verify ownership
    if (tenant.organization_id !== req.partnerUser.organizationId) {
      return res.status(403).json({
        success: false,
        error: 'Access denied - tenant does not belong to your organization'
      });
    }

    db.prepare(`
      UPDATE tenants SET agent_custom_prompt = ?, updated_at = ? WHERE id = ?
    `).run(customPrompt, Date.now(), parseInt(id));

    res.json({
      success: true,
      message: 'Custom prompt updated successfully'
    });

  } catch (error) {
    console.error('[Partner API] Update custom prompt error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * GET /api/partner/calls
 * List calls for all of partner's tenants
 */
router.get('/calls', requirePartnerAuth, (req, res) => {
  try {
    // Get tenant IDs for this organization
    const tenants = db.prepare(`
      SELECT id FROM tenants WHERE organization_id = ?
    `).all(req.partnerUser.organizationId);

    if (tenants.length === 0) {
      return res.json({
        success: true,
        calls: []
      });
    }

    const tenantIds = tenants.map(t => t.id);

    // Build dynamic IN clause with placeholders
    const placeholders = tenantIds.map(() => '?').join(',');
    const calls = db.prepare(`
      SELECT * FROM call_logs
      WHERE tenant_id IN (${placeholders})
      ORDER BY created_at DESC
      LIMIT 200
    `).all(...tenantIds);

    res.json({
      success: true,
      calls: calls.map(c => ({
        callSid: c.call_sid,
        customerPhone: c.customer_phone,
        durationSeconds: c.duration_seconds,
        finalStatus: c.final_status,
        tenantId: c.tenant_id,
        createdAt: c.created_at,
        transcript: c.transcript ? c.transcript.substring(0, 200) : null
      }))
    });

  } catch (error) {
    console.error('[Partner API] List calls error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * GET /api/partner/calls/:tenantId
 * List calls for a specific tenant (with ownership check)
 */
router.get('/calls/:tenantId', requirePartnerAuth, (req, res) => {
  try {
    const { tenantId } = req.params;
    const tenant = db.prepare(`
      SELECT * FROM tenants WHERE id = ?
    `).get(parseInt(tenantId));

    if (!tenant) {
      return res.status(404).json({
        success: false,
        error: 'Tenant not found'
      });
    }

    // Verify ownership
    if (tenant.organization_id !== req.partnerUser.organizationId) {
      return res.status(403).json({
        success: false,
        error: 'Access denied - tenant does not belong to your organization'
      });
    }

    const calls = db.prepare(`
      SELECT * FROM call_logs
      WHERE tenant_id = ?
      ORDER BY created_at DESC
      LIMIT 200
    `).all(parseInt(tenantId));

    res.json({
      success: true,
      calls: calls.map(c => ({
        callSid: c.call_sid,
        customerPhone: c.customer_phone,
        durationSeconds: c.duration_seconds,
        finalStatus: c.final_status,
        tenantId: c.tenant_id,
        createdAt: c.created_at,
        transcript: c.transcript ? c.transcript.substring(0, 200) : null
      }))
    });

  } catch (error) {
    console.error('[Partner API] List tenant calls error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * GET /api/partner/tenants/:id/recordings
 * List call recordings for a specific tenant (with ownership check)
 */
router.get('/tenants/:id/recordings', requirePartnerAuth, (req, res) => {
  try {
    const { id } = req.params;
    const tenant = db.prepare(`
      SELECT * FROM tenants WHERE id = ?
    `).get(parseInt(id));

    if (!tenant) {
      return res.status(404).json({ success: false, error: 'Tenant not found' });
    }

    if (tenant.organization_id !== req.partnerUser.organizationId) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    // Join with call_logs to get caller phone and duration
    const recordings = db.prepare(`
      SELECT
        r.id,
        r.call_sid,
        r.recording_sid,
        r.duration,
        r.status,
        r.created_at,
        l.customer_phone,
        l.duration_seconds,
        l.final_status
      FROM call_recordings r
      LEFT JOIN call_logs l ON l.call_sid = r.call_sid
      WHERE r.tenant_id = ?
      ORDER BY r.created_at DESC
      LIMIT 200
    `).all(parseInt(id));

    res.json({
      success: true,
      count: recordings.length,
      recordings: recordings.map(r => ({
        id: r.id,
        callSid: r.call_sid,
        recordingSid: r.recording_sid,
        duration: r.duration || r.duration_seconds,
        status: r.status,
        customerPhone: r.customer_phone,
        callStatus: r.final_status,
        createdAt: r.created_at
      }))
    });

  } catch (error) {
    console.error('[Partner API] List tenant recordings error:', error);
    res.status(500).json({ success: false, error: 'Internal server error' });
  }
});

/**
 * GET /api/partner/recordings/:callSid/audio
 * Proxy audio for a recording (with tenant ownership check)
 * Accepts token via Authorization header OR ?token= query param (for <audio> src usage)
 */
router.get('/recordings/:callSid/audio', async (req, res) => {
  // Support token via query param so <audio src="...?token=..."> works in the browser
  const { verifyToken } = require('../lib/jwt');
  const rawToken = req.query.token || (req.headers.authorization || '').replace('Bearer ', '');
  const decoded = rawToken ? verifyToken(rawToken) : null;
  if (!decoded || decoded.role !== 'partner') {
    return res.status(401).json({ success: false, error: 'Unauthorized' });
  }

  try {
    const { callSid } = req.params;

    // Verify this recording belongs to one of this partner's tenants
    const recording = db.prepare(`
      SELECT r.recording_sid, r.tenant_id
      FROM call_recordings r
      JOIN tenants t ON t.id = r.tenant_id
      WHERE r.call_sid = ? AND t.organization_id = ?
    `).get(callSid, decoded.organizationId);

    if (!recording) {
      return res.status(404).json({ success: false, error: 'Recording not found' });
    }

    const twilio = require('twilio');
    const axios = require('axios');

    const twilioClient = twilio(
      process.env.TWILIO_ACCOUNT_SID,
      process.env.TWILIO_AUTH_TOKEN
    );

    const recordingResource = await twilioClient.recordings(recording.recording_sid).fetch();
    const mediaUrl = `https://api.twilio.com${recordingResource.uri.replace('.json', '.mp3')}`;

    const audioResponse = await axios.get(mediaUrl, {
      responseType: 'stream',
      auth: {
        username: process.env.TWILIO_ACCOUNT_SID,
        password: process.env.TWILIO_AUTH_TOKEN
      }
    });

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Content-Disposition', `inline; filename="recording-${callSid}.mp3"`);
    audioResponse.data.pipe(res);

  } catch (error) {
    console.error('[Partner API] Fetch recording audio error:', error);
    res.status(500).json({ success: false, error: 'Failed to fetch recording audio' });
  }
});

// ============================================
// ADMIN ROUTES (require admin auth)
// ============================================

/**
 * POST /api/partner/admin/organizations
 * Create a partner organization (admin only)
 */
router.post('/admin/organizations', requireAdmin, (req, res) => {
  try {
    const { name, slug } = req.body;

    if (!name || !slug) {
      return res.status(400).json({
        success: false,
        error: 'Name and slug are required'
      });
    }

    // Check if slug already exists
    const existing = db.prepare(`
      SELECT id FROM partner_organizations WHERE slug = ?
    `).get(slug);

    if (existing) {
      return res.status(409).json({
        success: false,
        error: 'Organization with this slug already exists'
      });
    }

    const now = Date.now();
    const result = db.prepare(`
      INSERT INTO partner_organizations (name, slug, status, created_at, updated_at)
      VALUES (?, ?, 'active', ?, ?)
    `).run(name, slug, now, now);

    res.status(201).json({
      success: true,
      organizationId: result.lastInsertRowid,
      message: 'Partner organization created successfully'
    });

  } catch (error) {
    console.error('[Partner API] Create organization error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * POST /api/partner/admin/organizations/:orgId/users
 * Create a partner user in an organization (admin only)
 */
router.post('/admin/organizations/:orgId/users', requireAdmin, async (req, res) => {
  try {
    const { orgId } = req.params;
    const { email, password, fullName } = req.body;

    if (!email || !password || !fullName) {
      return res.status(400).json({
        success: false,
        error: 'Email, password, and full name are required'
      });
    }

    // Verify organization exists
    const organization = db.prepare(`
      SELECT * FROM partner_organizations WHERE id = ?
    `).get(parseInt(orgId));

    if (!organization) {
      return res.status(404).json({
        success: false,
        error: 'Organization not found'
      });
    }

    // Check if email already exists
    const existingUser = db.prepare(`
      SELECT id FROM partner_users WHERE email = ?
    `).get(email.toLowerCase());

    if (existingUser) {
      return res.status(409).json({
        success: false,
        error: 'User with this email already exists'
      });
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);
    const now = Date.now();

    const result = db.prepare(`
      INSERT INTO partner_users (organization_id, email, password_hash, full_name, role, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, 'partner', 'active', ?, ?)
    `).run(parseInt(orgId), email.toLowerCase(), passwordHash, fullName, now, now);

    res.status(201).json({
      success: true,
      userId: result.lastInsertRowid,
      message: 'Partner user created successfully'
    });

  } catch (error) {
    console.error('[Partner API] Create partner user error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * PUT /api/partner/admin/tenants/:id/assign-organization
 * Assign a tenant to a partner organization (admin only)
 */
router.put('/admin/tenants/:id/assign-organization', requireAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const { organizationId } = req.body;

    if (!organizationId) {
      return res.status(400).json({
        success: false,
        error: 'organizationId is required'
      });
    }

    // Verify tenant exists
    const tenant = db.prepare(`
      SELECT * FROM tenants WHERE id = ?
    `).get(parseInt(id));

    if (!tenant) {
      return res.status(404).json({
        success: false,
        error: 'Tenant not found'
      });
    }

    // Verify organization exists
    const organization = db.prepare(`
      SELECT * FROM partner_organizations WHERE id = ?
    `).get(parseInt(organizationId));

    if (!organization) {
      return res.status(404).json({
        success: false,
        error: 'Organization not found'
      });
    }

    db.prepare(`
      UPDATE tenants SET organization_id = ?, updated_at = ? WHERE id = ?
    `).run(parseInt(organizationId), Date.now(), parseInt(id));

    res.json({
      success: true,
      message: `Tenant assigned to organization "${organization.name}" successfully`
    });

  } catch (error) {
    console.error('[Partner API] Assign organization error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

module.exports = router;
