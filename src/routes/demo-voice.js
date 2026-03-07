// src/routes/demo-voice.js
// Twilio webhook handlers for the landing page in-browser demo call
// These are NOT behind the IP allowlist — they handle calls from the demo TwiML App

const express = require('express');
const router = express.Router();
const twilio = require('twilio');
const OpenAI = require('openai');
const { getSession, clearSession } = require('../lib/session');

const openai = process.env.OPENAI_API_KEY ? new OpenAI({ apiKey: process.env.OPENAI_API_KEY }) : null;

const BASE_URL = process.env.BASE_URL || 'https://ai-phone-ordering-tv3y.onrender.com';
const DEMO_TIMEOUT_MS = 5000;

function getDemoSystemPrompt(businessName) {
  return `You are a friendly AI phone receptionist for ${businessName}.
You help callers place orders, make reservations, and answer questions about the restaurant.
Keep responses SHORT — 1 to 2 sentences maximum. Be warm, natural, and conversational.
This is a product demo showing what RetroActive AI can do for restaurants.
If asked about specific menu prices or real hours, say you're in demo mode but the real system would have all that info.
Do NOT use asterisks, markdown, or lists. Speak in plain natural sentences only.`;
}

/**
 * POST /twilio/demo-voice
 * Entry point — called by Twilio when a browser (Twilio Voice SDK) connects to the demo TwiML App.
 * Returns a greeting and starts listening for speech.
 */
router.post('/demo-voice', async (req, res) => {
  const callSid = req.body.CallSid;
  // Twilio sends SDK params as Custom_<name> in the request body
  const businessName = req.body.Custom_businessName || req.body.businessName || 'your restaurant';

  console.log(`[Demo Voice] New call ${callSid} for business: ${businessName}`);

  // Initialize session with demo context
  const session = getSession(callSid);
  session.demoBusinessName = businessName;
  session.messages = [];

  const twiml = new twilio.twiml.VoiceResponse();

  // Generate an AI greeting
  let greeting = `Welcome to ${businessName}! How can I help you today?`;

  if (openai) {
    try {
      const result = await Promise.race([
        openai.chat.completions.create({
          model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
          temperature: 0.3,
          max_tokens: 60,
          messages: [
            { role: 'system', content: getDemoSystemPrompt(businessName) },
            { role: 'user', content: 'Generate a short, warm opening greeting for an incoming phone call.' }
          ]
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), DEMO_TIMEOUT_MS))
      ]);
      const content = result.choices?.[0]?.message?.content?.trim();
      if (content) greeting = content;
    } catch (err) {
      console.warn(`[Demo Voice] Greeting AI error: ${err.message} — using fallback`);
    }
  }

  session.messages.push({ role: 'assistant', content: greeting });

  const gather = twiml.gather({
    input: 'speech',
    speechTimeout: 'auto',
    action: `${BASE_URL}/twilio/demo-gather`,
    method: 'POST',
    language: 'en-US',
  });
  gather.say({ voice: 'Polly.Joanna-Neural' }, greeting);

  // Fallback if no speech detected
  twiml.redirect({ method: 'POST' }, `${BASE_URL}/twilio/demo-gather`);

  res.type('text/xml').send(twiml.toString());
});

/**
 * POST /twilio/demo-gather
 * Called after each speech turn. Runs the AI response and loops back.
 */
router.post('/demo-gather', async (req, res) => {
  const callSid = req.body.CallSid;
  const speechResult = (req.body.SpeechResult || '').trim();
  const session = getSession(callSid);
  const businessName = session.demoBusinessName || req.body.Custom_businessName || 'your restaurant';

  console.log(`[Demo Gather] ${callSid} — speech: "${speechResult}"`);

  const twiml = new twilio.twiml.VoiceResponse();

  if (!speechResult) {
    // No speech — reprompt once
    const gather = twiml.gather({
      input: 'speech',
      speechTimeout: 'auto',
      action: `${BASE_URL}/twilio/demo-gather`,
      method: 'POST',
      language: 'en-US',
    });
    gather.say({ voice: 'Polly.Joanna-Neural' }, "Sorry, I didn't catch that. How can I help you?");
    twiml.hangup();
    return res.type('text/xml').send(twiml.toString());
  }

  session.messages.push({ role: 'user', content: speechResult });

  let aiReply = "Got it! Is there anything else I can help you with?";

  if (openai) {
    try {
      const history = session.messages.slice(-10); // Keep last 10 turns
      const result = await Promise.race([
        openai.chat.completions.create({
          model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
          temperature: 0.3,
          max_tokens: 80,
          messages: [
            { role: 'system', content: getDemoSystemPrompt(businessName) },
            ...history
          ]
        }),
        new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), DEMO_TIMEOUT_MS))
      ]);
      const content = result.choices?.[0]?.message?.content?.trim();
      if (content) aiReply = content;
    } catch (err) {
      console.warn(`[Demo Gather] AI error: ${err.message} — using fallback`);
    }
  }

  session.messages.push({ role: 'assistant', content: aiReply });

  const gather = twiml.gather({
    input: 'speech',
    speechTimeout: 'auto',
    action: `${BASE_URL}/twilio/demo-gather`,
    method: 'POST',
    language: 'en-US',
  });
  gather.say({ voice: 'Polly.Joanna-Neural' }, aiReply);

  // Fallback if silence after response
  twiml.redirect({ method: 'POST' }, `${BASE_URL}/twilio/demo-gather`);

  res.type('text/xml').send(twiml.toString());
});

module.exports = router;
