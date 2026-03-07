// src/routes/demo.js
// Public API routes for landing page demo lead capture and browser-based calling

const express = require('express');
const router = express.Router();
const twilio = require('twilio');
const { db } = require('../lib/database-multitenant');

const AccessToken = twilio.jwt.AccessToken;
const VoiceGrant = AccessToken.VoiceGrant;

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
 * GET /api/demo/token
 * Generate a Twilio Access Token for browser-based voice calling (no auth required)
 * Rate limited at the server level
 */
router.get('/demo/token', (req, res) => {
  try {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const apiKeySid = process.env.TWILIO_API_KEY_SID || accountSid;
    const apiKeySecret = process.env.TWILIO_API_KEY_SECRET || authToken;
    const twimlAppSid = process.env.DEMO_TWIML_APP_SID;

    if (!accountSid || !authToken) {
      return res.status(503).json({ error: 'Voice calling not configured' });
    }

    if (!twimlAppSid) {
      return res.status(503).json({ error: 'Demo TwiML app not configured' });
    }

    const identity = `demo-visitor-${Date.now()}`;

    const voiceGrant = new VoiceGrant({
      outgoingApplicationSid: twimlAppSid,
      incomingAllow: false,
    });

    const token = new AccessToken(accountSid, apiKeySid, apiKeySecret, {
      identity,
      ttl: 3600,
    });
    token.addGrant(voiceGrant);

    res.json({ token: token.toJwt(), identity });
  } catch (err) {
    console.error('[Demo Token] Error generating token:', err);
    res.status(500).json({ error: 'Failed to generate token' });
  }
});

module.exports = router;
