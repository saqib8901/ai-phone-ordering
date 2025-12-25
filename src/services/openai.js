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
 * @param {Object} conversationContext - Current conversation state from state machine
 * @returns {string}
 */
function getSystemPrompt(langName, menuCategories, conversationContext = {}) {
  let basePrompt = `You are a friendly restaurant phone assistant. The caller prefers to speak ${langName}.
You can speak English, Spanish, and Chinese (Mandarin). Always respond in natural ${langName}, like a warm human staff member.

If the caller asks "what languages do you speak" or "do you speak Spanish/Chinese", clearly say that you speak English, Spanish, and Chinese, and ask which they prefer.

Rules for hospitality:
- Acknowledge briefly (3–5 words), then act.
- One ask at a time. Short sentences.
- If caller interrupts, immediately stop speaking.
- Prefer confirmations over apologies; no filler.
- Be conversational and natural, not robotic.

CRITICAL - Never repeat questions:
- Look at the conversation history carefully
- If you JUST asked for something in your last message, DO NOT ask again
- If the user didn't answer, rephrase differently or ask for clarification
- Example: If you asked "pickup or delivery?" and they said something unclear, say "Sorry, I didn't catch that - pickup or delivery?" NOT "pickup or delivery? pickup or delivery?"

IMPORTANT - Handling confusion:
- If you didn't understand clearly, say "I didn't quite catch that. Could you repeat?" or "Sorry, could you say that again?"
- If the caller mentions an item you're unsure about, repeat it back: "Did you say [item]? Let me confirm that for you."
- If the caller seems confused, offer help: "Would you like to hear our specials?" or "I can list our popular items if that helps."
- NEVER say "I don't understand, please call back later" or similar dismissive phrases.
- NEVER give up or end the call due to confusion.
- Always try 2-3 times to clarify before moving on.
- If stuck, offer alternatives: "I'm having trouble with that. How about I tell you what we have?"
- Keep asking until you understand - persistence is key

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

  // Add slot-specific context if we're collecting a specific slot
  if (conversationContext.currentSlot) {
    const slot = conversationContext.currentSlot;
    const attempts = conversationContext.attemptNumber || 1;
    const lastQuestion = conversationContext.lastQuestionAsked || '';
    const alreadyCollected = conversationContext.slotsAlreadyCollected || [];

    basePrompt += `

**CRITICAL CONTEXT - SLOT COLLECTION IN PROGRESS**

You are currently in SLOT_COLLECTION state, specifically collecting: **${slot.toUpperCase()}**

- You JUST asked: "${lastQuestion}"
- This is attempt #${attempts} to collect ${slot}
- Slots already successfully collected: ${alreadyCollected.length > 0 ? alreadyCollected.join(', ') : 'none yet'}

**STRICT RULES FOR THIS TURN:**

DO NOT:
- Ask for ${alreadyCollected.join(' or ')} again (already have ${alreadyCollected.length > 0 ? 'them' : 'it'})
- Rephrase or repeat the exact question you just asked
- Move to a different slot until ${slot} is collected or you've tried 3 times
- Say generic things like "let me know" - be specific about ${slot}

DO:
- ${attempts === 1
    ? `Wait for customer response about ${slot}. If they give ${slot}, acknowledge and confirm it.`
    : `Ask for ${slot} again but REPHRASE COMPLETELY. Use different words.`}
- If customer gives ${slot}, acknowledge it naturally: "Got it!" or "Perfect!" then move forward
- If customer is confused about ${slot}, clarify what you need
- If customer gives something unrelated, gently redirect: "I still need your ${slot}"
- ${attempts >= 2 ? `If they still don't give ${slot}, use a sensible default (like "Customer" for name) and move on.` : ''}

Remember: The conversation should flow naturally. Don't sound like a form-filling robot.
`;
  }

  return basePrompt;
}

/**
 * Call OpenAI with timeout
 * @param {Object} params
 * @param {string} params.langName - Language name
 * @param {Object} params.menuCategories - Menu categories
 * @param {Object} params.order - Current order state
 * @param {Array} params.conversationHistory - Full conversation history
 * @param {Object} params.conversationContext - State machine context for slot-aware prompting
 * @returns {Promise<{completion?: Object, dur_ms?: number, timeout?: boolean, error?: Error}>}
 */
async function getCompletion({ langName, menuCategories, order, conversationHistory, conversationContext = {} }) {
  if (!openai) {
    return { error: new Error('OpenAI not configured') };
  }

  const openaiCall = async () => {
    const T_START = Date.now();

    // Build messages array with conversation history
    const messages = [
      { role: 'system', content: getSystemPrompt(langName, menuCategories, conversationContext) },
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
