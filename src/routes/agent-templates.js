// src/routes/agent-templates.js
// API routes for agent template management

const express = require('express');
const router = express.Router();
const { optionalAuth, requireAuth } = require('../middleware/auth');
const dbMulti = require('../lib/database-multitenant');
const agentTemplates = require('../services/agent-templates');

/**
 * GET /api/agent-templates
 * Get all available agent templates
 * Public endpoint (no auth required)
 */
router.get('/agent-templates', optionalAuth, (req, res) => {
  try {
    const templates = agentTemplates.getAllTemplatesForAPI();
    console.log(`[Agent Templates] Returned ${templates.length} templates`);
    res.json({ templates });
  } catch (error) {
    console.error('[Agent Templates] Error:', error);
    res.status(500).json({ error: 'Failed to get agent templates' });
  }
});

/**
 * GET /api/agent-templates/:key
 * Get a specific agent template by key
 * Public endpoint
 */
router.get('/agent-templates/:key', optionalAuth, (req, res) => {
  try {
    const { key } = req.params;
    const template = agentTemplates.getTemplateForAPI(key);

    if (!template) {
      return res.status(404).json({ error: 'Template not found' });
    }

    console.log(`[Agent Templates] Returned template: ${key}`);
    res.json({ template });
  } catch (error) {
    console.error('[Agent Templates] Error:', error);
    res.status(500).json({ error: 'Failed to get agent template' });
  }
});

/**
 * PUT /api/tenants/:id/agent-template
 * Update tenant's selected agent template and custom prompt
 * Requires authentication and authorization
 */
router.put('/tenants/:id/agent-template', requireAuth, (req, res) => {
  try {
    const tenantId = parseInt(req.params.id);
    const { templateKey, customPrompt } = req.body;

    // Authorization check - user must be admin or owner of the tenant
    if (req.user.role !== 'admin' && req.user.tenantId !== tenantId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    // Validate template key
    if (!templateKey) {
      return res.status(400).json({ error: 'templateKey is required' });
    }

    const template = agentTemplates.getTemplate(templateKey);
    if (!template || (template.key === 'general' && templateKey !== 'general')) {
      return res.status(400).json({ error: 'Invalid template key' });
    }

    // Get tenant to verify it exists
    const tenant = dbMulti.getTenant(tenantId);
    if (!tenant) {
      return res.status(404).json({ error: 'Tenant not found' });
    }

    // Update tenant's agent template
    dbMulti.updateTenantAgent(tenantId, templateKey, customPrompt || null);
    console.log(`[Agent Templates] Updated tenant ${tenantId} to template: ${templateKey}`);

    // Log activity
    dbMulti.logActivity({
      tenantId,
      userId: req.user.id,
      action: 'agent_template_updated',
      resourceType: 'tenant',
      resourceId: tenantId,
      details: `Changed agent template to ${templateKey}${customPrompt ? ' with custom prompt' : ''}`,
      ipAddress: req.ip
    });

    res.json({
      success: true,
      template: agentTemplates.getTemplateForAPI(templateKey)
    });
  } catch (error) {
    console.error('[Agent Templates] Update error:', error);
    res.status(500).json({ error: 'Failed to update agent template' });
  }
});

module.exports = router;
