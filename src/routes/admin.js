// src/routes/admin.js
const express = require('express');
const router = express.Router();
const { reloadMenu } = require('../lib/menu');
const { getAllCustomers, getCustomerWithOrders } = require('../lib/database');
const { requireAuth, requireAdmin } = require('../middleware/auth');

/**
 * Reload menu from file (admin only)
 */
router.post('/reload-menu', requireAdmin, (req, res) => {
  const menu = reloadMenu();
  res.json({ ok: true, categories: Object.keys(menu.categories) });
});

/**
 * Get all customers with summary (authenticated)
 */
router.get('/customers', requireAuth, (req, res) => {
  const customers = getAllCustomers();
  const list = customers.map(c => ({
    phone: c.phone,
    name: c.name,
    preferredLanguage: c.langKey || null,
    totalOrders: c.totalOrders,
    lastOrderAt: c.lastOrderAt
  }));
  res.json({ customers: list });
});

/**
 * Get customer details with order history (authenticated)
 */
router.get('/customers/:phone', requireAuth, (req, res) => {
  const phone = req.params.phone;
  const profile = getCustomerWithOrders(phone);
  if (!profile) {
    return res.status(404).json({ error: 'Customer not found' });
  }
  res.json({ customer: profile });
});

/**
 * GET /admin/activity
 * Get platform activity logs (admin only)
 */
router.get('/activity', requireAdmin, (req, res) => {
  try {
    const dbMulti = require('../lib/database-multitenant');
    const { tenantId } = req.query;

    const logs = tenantId
      ? dbMulti.getActivityByTenant(tenantId)
      : dbMulti.getAllActivity();

    res.json({
      success: true,
      count: logs.length,
      logs
    });
  } catch (error) {
    console.error('Error fetching activity logs:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /admin/demo-leads
 * List all demo leads from the landing page (admin only)
 */
router.get('/demo-leads', requireAdmin, (req, res) => {
  try {
    const { db } = require('../lib/database-multitenant');
    const leads = db.prepare('SELECT * FROM demo_leads ORDER BY created_at DESC').all();
    res.json({ success: true, leads });
  } catch (err) {
    console.error('[Admin] Error fetching demo leads:', err);
    res.status(500).json({ error: 'Failed to fetch demo leads' });
  }
});

module.exports = router;
