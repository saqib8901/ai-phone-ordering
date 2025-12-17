// src/routes/admin.js
const express = require('express');
const router = express.Router();
const { reloadMenu } = require('../lib/menu');
const { getAllCustomers, getCustomerWithOrders } = require('../lib/database');

/**
 * Reload menu from file
 */
router.post('/reload-menu', (req, res) => {
  const menu = reloadMenu();
  res.json({ ok: true, categories: Object.keys(menu.categories) });
});

/**
 * Get all customers with summary
 */
router.get('/customers', (req, res) => {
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
 * Get customer details with order history
 */
router.get('/customers/:phone', (req, res) => {
  const phone = req.params.phone;
  const profile = getCustomerWithOrders(phone);
  if (!profile) {
    return res.status(404).json({ error: 'Customer not found' });
  }
  res.json({ customer: profile });
});

module.exports = router;
