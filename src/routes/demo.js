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

    const result = db.prepare(`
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
    res.json({ success: true, id: result.lastInsertRowid });
  } catch (err) {
    console.error('[Demo Lead] Error saving lead:', err);
    res.status(500).json({ error: 'Failed to save lead' });
  }
});

/**
 * POST /api/demo/start-call
 * Create a Retell web call for browser-based voice demo (no auth required).
 * Stores the Retell call_id on the demo lead so the transcript can be linked back.
 */
router.post('/demo/start-call', async (req, res) => {
  try {
    const apiKey = process.env.RETELL_API_KEY;
    const agentId = process.env.RETELL_AGENT_ID;

    if (!apiKey || !agentId) {
      return res.status(503).json({ error: 'Demo voice calling not configured' });
    }

    const businessName = (req.body.businessName || 'your restaurant').toString();
    const leadId = req.body.leadId || null;

    const response = await fetch('https://api.retellai.com/v2/create-web-call', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        agent_id: agentId,
        retell_llm_dynamic_variables: { business_name: businessName },
        metadata: leadId ? { lead_id: leadId } : undefined,
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      console.error('[Retell Start Call] API error:', text);
      return res.status(502).json({ error: 'Failed to create demo call' });
    }

    const data = await response.json();

    // Link the Retell call ID to the demo lead row
    if (leadId && data.call_id) {
      try {
        db.prepare('UPDATE demo_leads SET retell_call_id = ? WHERE id = ?').run(data.call_id, leadId);
      } catch (dbErr) {
        console.error('[Retell Start Call] Failed to store call_id on lead:', dbErr);
      }
    }

    res.json({ access_token: data.access_token });
  } catch (err) {
    console.error('[Retell Start Call] Error:', err);
    res.status(500).json({ error: 'Failed to start demo call' });
  }
});

/**
 * POST /api/webhooks/retell-demo
 * Receives Retell call lifecycle events. On call_ended, saves the transcript to demo_leads.
 * No auth — Retell sends this from their servers. Configure this URL in Retell dashboard.
 */
router.post('/webhooks/retell-demo', (req, res) => {
  try {
    const { event, call } = req.body;

    if (event === 'call_ended' && call) {
      const transcript = call.transcript || null;
      const leadId = call.metadata && call.metadata.lead_id ? call.metadata.lead_id : null;

      if (leadId && transcript) {
        db.prepare('UPDATE demo_leads SET call_transcript = ? WHERE id = ?').run(transcript, leadId);
        console.log(`[Retell Webhook] Saved transcript for lead ${leadId}`);
      }
    }

    res.json({ received: true });
  } catch (err) {
    console.error('[Retell Webhook] Error:', err);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

module.exports = router;
