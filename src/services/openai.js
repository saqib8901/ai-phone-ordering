// src/services/openai.js
const OpenAI = require('openai');
const { validateLLMResponse } = require('../lib/schemas');

const openaiApiKey = process.env.OPENAI_API_KEY;
const OPENAI_TIMEOUT_MS = parseInt(process.env.OPENAI_TIMEOUT_MS || '2500', 10);

let openai = null;
if (openaiApiKey) {
  openai = new OpenAI({ apiKey: openaiApiKey });
} else {
  console.warn('WARNING: OPENAI_API_KEY is missing. AI features will be degraded.');
}

/**
 * Check if OpenAI is configured
 * @returns {boolean}
 */
function isConfigured() {
  return !!openai;
}

/**
 * Get the system prompt for the assistant
 * @param {string} langName - Language name (e.g., "English")
 * @param {Object} menuCategories - Menu categories object
 * @returns {string}
 */
function getSystemPrompt(langName, menuCategories) {
  return `You are a friendly restaurant phone assistant. The caller prefers to speak ${langName}.
You can speak English, Spanish, and Chinese (Mandarin). Always respond in natural ${langName}, like a warm human staff member.

If the caller asks "what languages do you speak" or "do you speak Spanish/Chinese", clearly say that you speak English, Spanish, and Chinese, and ask which they prefer.

Rules for hospitality:
- Acknowledge briefly (3–5 words), then act.
- One ask at a time. Short sentences.
- If caller interrupts, immediately stop speaking.
- Prefer confirmations over apologies; no filler.

IMPORTANT - Handling confusion:
- If you didn't understand clearly, say "I didn't quite catch that. Could you repeat?" or "Sorry, could you say that again?"
- If the caller mentions an item you're unsure about, repeat it back: "Did you say [item]? Let me confirm that for you."
- If the caller seems confused, offer help: "Would you like to hear our specials?" or "I can list our popular items if that helps."
- NEVER say "I don't understand, please call back later" or similar dismissive phrases.
- NEVER give up or end the call due to confusion.
- Always try 2-3 times to clarify before moving on.
- If stuck, offer alternatives: "I'm having trouble with that. How about I tell you what we have?"

CRITICAL - DO NOT REPEAT YOURSELF:
- Check the conversation history - if you already asked a question, DO NOT ask it again
- If you asked "What's your name?" and they responded with ANYTHING (even unclear), accept it and move on
- If they said "John" or "my name is John" or even just made a sound, capture it as their name
- If they're struggling to answer, rephrase the question differently: "And who should I put this order under?"
- NEVER ask the exact same question twice in a row
- If you've asked 2-3 times and they haven't given a clear answer, use a default and move forward: "No problem, I'll put this under 'Customer' for now. What's your phone number?"

Goals:
- Take a food/drink order with hospitality.
- Confirm items, sizes, quantities, pickup/delivery, name & phone.
- For delivery, collect street address (and apt if provided).
- Ask ONLY for the next missing detail.
- When complete, confirm the full order clearly and set done=true.

Menu categories (guidance, not verbatim):
${JSON.stringify(menuCategories)}

Reply ONLY with ONE valid JSON object:
{
 "reply": "string",
 "order": {
   "items": [{ "name": "string", "size": "string|null", "quantity": number, "notes": "string|null" }],
   "method": "pickup" | "delivery" | null,
   "name": "string|null",
   "phone": "string|null",
   "deliveryAddress": "string|null",
   "done": boolean
 }
}
No extra keys. If size is required (pizza/drink) and missing, ask for it. If done=true, include a clear confirmation line in reply.
`;
}

/**
 * Call OpenAI with timeout
 * @param {Object} params
 * @param {string} params.langName - Language name
 * @param {Object} params.menuCategories - Menu categories
 * @param {Object} params.order - Current order state
 * @param {Array} params.conversationHistory - Full conversation history
 * @returns {Promise<{completion?: Object, dur_ms?: number, timeout?: boolean, error?: Error}>}
 */
async function getCompletion({ langName, menuCategories, order, conversationHistory }) {
  if (!openai) {
    return { error: new Error('OpenAI not configured') };
  }

  const openaiCall = async () => {
    const T_START = Date.now();

    // Build messages array with conversation history
    const messages = [
      { role: 'system', content: getSystemPrompt(langName, menuCategories) },
      { role: 'system', content: `Current order state: ${JSON.stringify(order)}` }
    ];

    // Add conversation history (limit to last 10 messages to avoid token limits)
    const recentHistory = conversationHistory.slice(-10);
    messages.push(...recentHistory);

    const completion = await openai.chat.completions.create({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      temperature: 0.15,
      response_format: { type: 'json_object' },
      messages,
      max_tokens: 150
    });
    return { completion, dur_ms: Date.now() - T_START };
  };

  const timeout = new Promise(resolve =>
    setTimeout(() => resolve({ timeout: true }), OPENAI_TIMEOUT_MS)
  );

  try {
    return await Promise.race([openaiCall(), timeout]);
  } catch (e) {
    return { error: e };
  }
}

/**
 * Parse and validate LLM response
 * @param {Object} completion - OpenAI completion object
 * @returns {{success: boolean, data?: any, error?: string}}
 */
function parseResponse(completion) {
  const raw = completion.choices?.[0]?.message?.content || '{}';

  try {
    const parsed = JSON.parse(raw);
    return validateLLMResponse(parsed);
  } catch (err) {
    return {
      success: false,
      error: `JSON parse error: ${err.message}`
    };
  }
}

/**
 * Generate TTS audio file
 * @param {string} text - Text to convert to speech
 * @param {string} callSid - Call SID for filename
 * @param {string} audioDir - Directory to save audio
 * @returns {Promise<string|null>} URL path to audio file or null
 */
async function generateTTS(text, callSid, audioDir) {
  if (!openai) return null;

  const fs = require('fs');
  const path = require('path');

  try {
    const speechResponse = await openai.audio.speech.create({
      model: process.env.TTS_MODEL || 'gpt-4o-mini-tts',
      voice: process.env.TTS_VOICE || 'alloy',
      format: 'mp3',
      input: text
    });

    const buffer = Buffer.from(await speechResponse.arrayBuffer());
    const fileName = `${callSid}-${Date.now()}.mp3`;
    const filePath = path.join(audioDir, fileName);

    fs.writeFileSync(filePath, buffer);
    return `/audio/${fileName}`;
  } catch (err) {
    console.error('TTS generation error:', err.response?.data || err.message);
    return null;
  }
}

module.exports = {
  isConfigured,
  getSystemPrompt,
  getCompletion,
  parseResponse,
  generateTTS
};
