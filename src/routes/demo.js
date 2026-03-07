// src/routes/demo.js
// Public API routes for landing page demo lead capture and browser-based calling

const express = require('express');
const router = express.Router();
const { db } = require('../lib/database-multitenant');

/**
 * POST /api/leads
 * Store a demo lead from the landing page (no auth required)
 */
router.post('/leads', (req, res) => {
  try {
    const {
      businessName,
      businessAddress,
      businessType,
      locations,
      posSystem,
      features,
      contactName,
      phone,
      email,
      source,
    } = req.body;

    db.prepare(`
      INSERT INTO demo_leads
        (business_name, business_address, business_type, locations, pos_system, features,
         contact_name, phone, email, source)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      businessName || null,
      businessAddress || null,
      businessType || null,
      locations || null,
      posSystem || null,
      features || null,
      contactName || null,
      phone || null,
      email || null,
      source || 'landing_demo'
    );

    console.log(`[Demo Lead] Captured lead: ${businessName} / ${phone}`);
    res.json({ success: true });
  } catch (err) {
    console.error('[Demo Lead] Error saving lead:', err);
    res.status(500).json({ error: 'Failed to save lead' });
  }
});

/**
 * GET /api/demo/retell-token?businessName=...
 * Generate a Retell web call access token for browser-based voice demo (no auth required)
 */
router.get('/demo/retell-token', async (req, res) => {
  try {
    const apiKey = process.env.RETELL_API_KEY;
    const agentId = process.env.RETELL_AGENT_ID;

    if (!apiKey || !agentId) {
      return res.status(503).json({ error: 'Demo voice calling not configured' });
    }

    const businessName = (req.query.businessName || 'your restaurant').toString();

    const response = await fetch('https://api.retellai.com/v2/create-web-call', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        agent_id: agentId,
        retell_llm_dynamic_variables: { business_name: businessName },
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      console.error('[Retell Token] API error:', text);
      return res.status(502).json({ error: 'Failed to create demo call' });
    }

    const data = await response.json();
    res.json({ access_token: data.access_token });
  } catch (err) {
    console.error('[Retell Token] Error:', err);
    res.status(500).json({ error: 'Failed to generate token' });
  }
});

module.exports = router;
