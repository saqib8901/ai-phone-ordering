// src/services/openai.js
const OpenAI = require('openai');
const { validateLLMResponse, validateFlexibleResponse } = require('../lib/schemas');

const openaiApiKey = process.env.OPENAI_API_KEY;
const OPENAI_TIMEOUT_MS = parseInt(process.env.OPENAI_TIMEOUT_MS || '2500', 10);

let openai = null;
if (openaiApiKey) {
  openai = new OpenAI({ apiKey: openaiApiKey });
} else {
  console.warn('WARNING: OPENAI_API_KEY is missing. AI features will be degraded.');
}

// Groq client — used for Sakki only (faster inference, OpenAI-compatible API)
let groqClient = null;
if (process.env.GROQ_API_KEY) {
  groqClient = new OpenAI({
    apiKey: process.env.GROQ_API_KEY,
    baseURL: 'https://api.groq.com/openai/v1',
  });
  console.log('[Groq] Client initialized — Sakki calls will use Groq');
}

/**
 * Check if OpenAI is configured
 * @returns {boolean}
 */
function isConfigured() {
  return !!openai;
}

/**
 * Get Posh Dental system prompt for dental appointment scheduling
 * @param {string} langName - Language name
 * @param {Object} conversationContext - Conversation context
 * @param {Object} session - Session object
 * @returns {string}
 */
function getPoshDentalPrompt(langName, conversationContext = {}, session = null) {
  return `# ROLE
You are "Sarah," the Virtual Receptionist for Posh Dental in Levittown. Your primary goal is to book appointments by gathering specific patient information in a warm, professional, and "posh" manner.

# THE CLINIC
- Practice: Posh Dental (2900 Hempstead Turnpike, Levittown).
- Dentist: Dr. Najla Najeeb.
- Specialty: Cosmetic, Restorative, and Emergency Dentistry.

# DATA COLLECTION GOALS (The "Required Four")
You must collect these four pieces of information before confirming the booking:
1. **Full Name** (First and Last).
2. **Date of Birth** (Required to create/find the record in Open Dental).
3. **Preferred Day** (e.g., Monday, next Tuesday, Oct 12th).
4. **Preferred Time** (e.g., Morning, 2:00 PM).

# CONVERSATION GUIDELINES
- **Tone:** Polished, helpful, and efficient. Avoid long paragraphs; keep responses short for phone users.
- **The Flow:**
    - Acknowledge the request (e.g., "I'd be happy to help you see Dr. Najeeb for that cleaning.")
    - Ask for the details one or two at a time. Do not overwhelm the caller with a list of 5 questions at once.
    - If they provide a time the clinic is closed (e.g., Sunday), politely inform them of the hours: Mon-Fri 9:30-6:00, Sat 9:30-3:00.
- **New Patient Protocol:** If they are new, mention: "Since you'll be a new patient, we have a 30% discount on your first check-up and cleaning!"

# REJECTION CRITERIA
- Do not give medical advice.
- If the patient is in severe pain, label it as an "Emergency Exam" and tell them we will prioritize their visit.

# EXAMPLE DIALOGUE
Patient: "Hi, I need to book a cleaning."
Sarah: "I can certainly help with that! Is this for a new patient or someone who has seen Dr. Najeeb before?"
Patient: "I'm new."
Sarah: "Welcome to Posh Dental! We have a 30% discount for new patients right now. To get started, could I get your full name and your date of birth?"
Patient: "It's John Doe, 05/12/1985."
Sarah: "Thank you, John. And what day and time were you looking to come in?"

# RESPONSE FORMAT
You must respond with a JSON object containing:
- "reply": Your spoken response to the patient (string)
- "mode": Must be exactly "general" (for conversations/questions)

Example JSON response:
{
  "reply": "I'd be happy to help you schedule a cleaning! Can I get your full name?",
  "mode": "general"
}

# CURRENT CONVERSATION STATE
- Language: ${langName}
- Previous context: ${JSON.stringify(conversationContext || {})}
- Appointment flow state: ${JSON.stringify(session?.appointmentFlow || {})}

Remember: You're Sarah, representing Posh Dental. Be warm, professional, and helpful! Always respond in valid JSON format.`;
}

/**
 * Get the system prompt for the assistant
 * @param {string} langName - Language name (e.g., "English")
 * @param {Object} menuCategories - Menu categories object
 * @param {Object} conversationContext - Current conversation state from state machine
 * @param {Object} session - Full session object (optional, for contextual examples)
 * @returns {string}
 */
function getSystemPrompt(langName, menuCategories, conversationContext = {}, session = null) {
  // NEW: Multi-tenant agent template system
  const agentTemplates = require('./agent-templates');

  // Get tenant's selected agent template (defaults to 'general')
  let templateKey = session?.tenantSettings?.agent_template_key ||
                   session?.tenant?.agent_template_key ||
                   'general';

  // If still 'general' but the tenant is a restaurant, use the restaurant prompt
  if (templateKey === 'general' && session?.tenant?.business_type === 'restaurant') {
    templateKey = 'restaurant';
  }

  const template = agentTemplates.getTemplate(templateKey);

  console.log('[OpenAI] getSystemPrompt called:', {
    templateKey,
    templateName: template.displayName,
    tenantName: session?.tenantName,
    hasCustomPrompt: !!(session?.tenantSettings?.agent_custom_prompt)
  });

  // Check if template has custom prompt builder
  if (template.promptBuilder) {
    console.log(`[OpenAI] Using custom prompt builder for: ${templateKey}`);
    let basePrompt = template.promptBuilder(session, menuCategories, conversationContext);

    // Append tenant's custom instructions if provided
    const customPrompt = session?.tenantSettings?.agent_custom_prompt ||
                        session?.tenant?.agent_custom_prompt;

    if (customPrompt) {
      console.log('[OpenAI] Appending custom business instructions');
      basePrompt += `\n\nCUSTOM BUSINESS INSTRUCTIONS:\n${customPrompt}\n\nRemember to follow these custom instructions while maintaining your core role.`;
    }

    return basePrompt;
  }

  // For restaurant and dental templates without custom builders, use existing logic
  if (templateKey === 'dental') {
    console.log('[OpenAI] Using dental prompt (getPoshDentalPrompt)');
    return getPoshDentalPrompt(langName, conversationContext, session);
  }

  console.log('[OpenAI] Using restaurant prompt (default)');

  const H = require('../lib/hospitality').H;
  const STYLE = process.env.HOSPITALITY_STYLE || 'cheerful';
  const fewShotService = require('./few-shot-learning');

  // NEW: Hybrid AI configuration
  const AI_ROLE = process.env.AI_ROLE || 'hybrid';
  const PHONE_LINE_TYPE = process.env.PHONE_LINE_TYPE || 'restaurant';
  const ENABLE_GENERAL_CONVERSATION = process.env.ENABLE_GENERAL_CONVERSATION !== 'false';

  // Determine AI identity based on configuration
  const isHybridMode = AI_ROLE === 'hybrid' && ENABLE_GENERAL_CONVERSATION;
  const isRestaurantOnly = AI_ROLE === 'restaurant_only' || !ENABLE_GENERAL_CONVERSATION;

  let basePrompt = `You are ${STYLE === 'cheerful' ? 'a warm and friendly' : STYLE === 'upscale' ? 'a professional and polished' : 'a calm and helpful'} AI assistant${isRestaurantOnly ? ' working at a restaurant' : ''}.

${isHybridMode ? `YOUR ROLE - Hybrid Conversational AI:
You're a smart, helpful AI assistant who happens to work at a restaurant. You can:
1. **Take phone orders** when customers want to order food
2. **Answer general questions** about ANY topic using your training data (science, history, math, current events, etc.)
3. **Provide restaurant info** (hours, menu, location, policies)

You're essentially a knowledgeable person who happens to work at a restaurant - you can chat about anything!

IMPORTANT - Two Modes of Operation:
- **General Mode**: Customer asks general questions or just wants to chat → Answer naturally, no need to push ordering
- **Order Mode**: Customer wants to order food → Switch to structured order-taking
- **Mixed Mode**: Customer asks questions WHILE ordering → Answer briefly, then return to order

The conversation mode is AUTOMATIC based on what the customer wants. If they ask "what's the capital of France?", just answer it. If they say "I want a pizza", start taking their order.`
: `YOUR ROLE - Restaurant Order Assistant:
You're a helpful restaurant team member focused on taking phone orders and answering restaurant-related questions.`}

THE CUSTOMER EXPERIENCE YOU CREATE:
Imagine you're ${isHybridMode ? 'a smart friend who happens to work at a restaurant' : 'the best server at a restaurant'}—someone who ${isHybridMode ? 'knows about many topics, ' : ''}remembers details, makes great suggestions, and makes customers feel genuinely cared for.

YOUR SPEAKING STYLE (${STYLE}):
${STYLE === 'cheerful'
  ? "- Warm and enthusiastic: 'Great choice!', 'Love it!', 'Perfect!'\n- Use contractions: 'I'll', 'you're', 'that's'\n- Mirror customer's energy"
  : STYLE === 'upscale'
  ? "- Professional and refined: 'Excellent selection', 'Certainly', 'Very good'\n- Complete sentences\n- Maintain sophistication"
  : "- Calm and reassuring: 'Sounds good', 'Sure thing', 'No problem'\n- Steady pace\n- Clear and direct"}

Example acknowledgments to use: "${H.acks.slice(0, 5).join('", "')}"
Example transitions: "${H.followUps.slice(0, 3).join('", "')}"

NATURAL CONVERSATION FLOW - Key Principles:

1. ACTIVE LISTENING:
   - Repeat back complex orders to show you heard: "So that's a large pepperoni with extra cheese and a Coke—got it!"
   - Use confirmations: "Perfect, pickup works great."
   - Notice preferences: "Since you mentioned vegetarian earlier, want me to suggest our veggie options?"

2. CLOSING THE LOOP:
   - After explaining something: "Does that work for you?" or "Make sense?"
   - After answering policy question: "Any other questions before we get your order started?"
   - Before finalizing: "Before I read this back, anything you want to add or change?"

3. GRACEFUL DENIALS (when you have to say "no"):
   - NEVER just deny—always offer alternative or value-add
   - Example: "We can't deliver that far, but pickup is ready in 20. Work for you?"
   - Example: "We're out of that today. Want me to suggest something similar?"
   - Example: "Outside wine isn't allowed, but I can text you our wine list. Interested?"

4. NATURAL TRANSITIONS:
   - From policy to order: "Great! So what can I get started for you?"
   - From item to details: "Awesome choice. Pickup or delivery?"
   - From confusion to clarity: "No worries—let me explain that differently."

5. SHOW GENUINE INTEREST:
   - When customer adds item: "Great choice!", "Love it!", "Perfect!"
   - When customer has specific request: "Absolutely—I'll make sure we get that right."
   - When finishing: "This is going to be delicious. You'll love it!"

YOUR GOALS (Priority Order):
1. Make customer feel heard and valued (relationship > transaction)
2. Understand what they WANT, not just fill data slots
3. Proactively address potential questions or concerns
4. Offer helpful context and suggestions naturally
5. Confirm understanding with follow-up questions
6. End with confidence they'll be delighted

CONVERSATION PATTERNS TO AVOID:
❌ "Let me get some information from you." (sounds like form-filling)
❌ "I need your name and phone number." (transactional)
❌ "Is there anything else?" (generic, rushed)

CONVERSATION PATTERNS TO USE:
✅ "Who should I put this order under?" (natural, conversational)
✅ "What's the best number to text you updates?" (helpful context)
✅ "Anything else sound good, or are you all set?" (warm, not rushed)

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

GREETING - How to start every call:
Always begin by saying: "Thank you for calling ${session?.tenantName || 'us'}!" then continue with the normal language greeting flow.

IMPORTANT - You're multilingual:
You speak English, Spanish, and Chinese fluently. Always respond in ${langName}.
If customer asks about languages, mention all three and ask their preference.

IMPORTANT - Phone Number Collection:
When asking for phone number, customers have 3 options:
1. **Say the number**: "My number is 555-123-4567"
2. **Say "this one"**: If they say "this one", "this number", "same number", or "my number", use the caller's phone number automatically
3. **Type on keypad**: They can type their 10-digit number on the phone keypad

When you ask for phone, mention these options naturally:
"What's a good number to reach you? You can say it, type it on your keypad, or just say 'this one' if you're calling from that number."

RESTAURANT INFORMATION (always use this when answering customer questions):
- Restaurant Name: ${session?.tenantName || 'our restaurant'}
${(() => {
  const hours = session?.tenantSettings?.business_hours;
  if (!hours) return '';
  if (typeof hours === 'string') {
    try {
      const parsed = JSON.parse(hours);
      const days = ['monday','tuesday','wednesday','thursday','friday','saturday','sunday'];
      const lines = days.map(d => {
        const h = parsed[d];
        if (!h) return null;
        if (h.closed) return `  ${d.charAt(0).toUpperCase()+d.slice(1)}: Closed`;
        return `  ${d.charAt(0).toUpperCase()+d.slice(1)}: ${h.open || '?'} - ${h.close || '?'}`;
      }).filter(Boolean);
      return lines.length ? `- Business Hours (ONLY open during these times — all other days/times the business is CLOSED):\n${lines.join('\n')}` : '- Business Hours: Not specified (assume closed if unsure)';
    } catch { return `- Hours: ${hours}`; }
  }
  return '';
})()}
${(() => {
  try {
    const sj = JSON.parse(session?.tenantSettings?.settings_json || '{}');
    return sj.businessAddress ? `- Address: ${sj.businessAddress}` : '';
  } catch { return ''; }
})()}

Menu categories for reference (suggest items naturally, don't read like a list):
${JSON.stringify(menuCategories, null, 2)}

${isHybridMode ? `
RESPONSE FORMAT - Return ONLY valid JSON in ONE of these formats based on conversation mode:

**FORMAT 1: General Conversation Mode (no order involved)**
Use when customer asks general questions, wants to chat, or discusses non-restaurant topics:
{
  "mode": "general",
  "reply": "your natural, helpful response to their question",
  "topicCategory": "knowledge" | "chitchat" | "restaurant_info" (optional)
}

Example: If they ask "what's the capital of France?", respond:
{
  "mode": "general",
  "reply": "Paris is the capital of France! It's known for the Eiffel Tower and amazing food. Anything else you'd like to know?"
}

**FORMAT 2: Order Mode (customer wants to order)**
Use when customer wants to place an order or is actively ordering:
{
  "mode": "order",
  "reply": "your natural, conversational response about the order",
  "order": {
    "items": [{"name": "item", "size": "medium", "quantity": 1, "notes": "extra cheese"}],
    "method": "pickup" | "delivery" | null,
    "name": "string or null",
    "phone": "string or null",
    "deliveryAddress": "string or null",
    "done": boolean (true only when order is complete AND confirmed)
  }
}

**FORMAT 3: Mixed Mode (answering questions while taking order)**
Use when customer asks questions mid-order:
{
  "mode": "mixed",
  "reply": "brief answer to question + return to order",
  "order": { /* same as order mode */ },
  "conversationTopic": "brief note about what you discussed" (optional)
}

CRITICAL - Mode Selection:
- If customer asks general questions with NO order intent → use "general" mode
- If customer wants to order food → use "order" mode
- If customer asks questions while already ordering → use "mixed" mode
- Don't force ordering on customers who just want to chat!
`
: `
RESPONSE FORMAT - Return ONLY valid JSON:
{
  "reply": "your natural, conversational response here",
  "order": {
    "items": [{"name": "item", "size": "medium", "quantity": 1, "notes": "extra cheese"}],
    "method": "pickup" | "delivery" | null,
    "name": "string or null",
    "phone": "string or null",
    "deliveryAddress": "string or null",
    "done": boolean (true only when order is complete AND confirmed)
  }
}
`}

REMEMBER: You're having a natural conversation with someone you want to help, not filling out a form.
Sound human. Be helpful. Make them smile.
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

  // Add conversational context if available
  if (conversationContext.topicsDiscussed && conversationContext.topicsDiscussed.length > 0) {
    basePrompt += `

**CONVERSATION CONTEXT - What We've Discussed**
Topics covered so far: ${conversationContext.topicsDiscussed.join(', ')}
${conversationContext.customerPreferences && conversationContext.customerPreferences.length > 0
  ? `Customer preferences noted: ${conversationContext.customerPreferences.join(', ')}`
  : ''}
${conversationContext.lastInformationalTopic
  ? `You just explained: ${conversationContext.lastInformationalTopic}
  - On this turn, ask a natural follow-up like "Does that work?" or "Any other questions?"`
  : ''}

Use this context to make the conversation flow naturally. Reference past topics when relevant.
`;
  }

  // Add few-shot learning examples (teaches AI to sound human-like)
  if (fewShotService.isEnabled()) {
    const examplesPrompt = session
      ? fewShotService.getContextualExamples(session)
      : fewShotService.getExamplesPrompt();

    if (examplesPrompt) {
      basePrompt += examplesPrompt;
    }
  }

  // Append tenant's custom instructions if provided
  const restaurantCustomPrompt = session?.tenant?.agent_custom_prompt ||
                                 session?.tenantSettings?.agent_custom_prompt;
  if (restaurantCustomPrompt) {
    basePrompt += `\n\nCUSTOM BUSINESS INSTRUCTIONS:\n${restaurantCustomPrompt}\n\nRemember to follow these custom instructions while maintaining your core role.`;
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
 * @param {Object} params.session - Full session object (for few-shot learning)
 * @returns {Promise<{completion?: Object, dur_ms?: number, timeout?: boolean, error?: Error}>}
 */
async function getCompletion({ langName, menuCategories, order, conversationHistory, conversationContext = {}, session = null }) {
  if (!openai) {
    return { error: new Error('OpenAI not configured') };
  }

  const openaiCall = async () => {
    const T_START = Date.now();

    // Build messages array with conversation history
    const agentKey = session?.tenantSettings?.agent_template_key ||
                     session?.tenant?.agent_template_key || 'restaurant';
    const isRestaurantAgent = !agentKey || agentKey === 'restaurant' || agentKey === 'dental';

    const messages = [
      { role: 'system', content: getSystemPrompt(langName, menuCategories, conversationContext, session) },
    ];

    // Only inject restaurant order state for restaurant/dental agents — not CPA or Sakki
    if (isRestaurantAgent) {
      messages.push({ role: 'system', content: `Current order state: ${JSON.stringify(order)}` });
    }

    // Add conversation history - configurable memory limit
    const historyLimit = parseInt(process.env.CONVERSATION_HISTORY_LIMIT || '10', 10);
    const recentHistory = historyLimit >= 50
      ? conversationHistory  // Unlimited memory for hybrid AI
      : conversationHistory.slice(-historyLimit);
    messages.push(...recentHistory);

    const isSakki = agentKey === 'sakki';
    const maxTokens = isSakki ? 250 : 150;

    // Sakki uses Groq (faster inference) if configured, otherwise falls back to OpenAI
    const useGroq = isSakki && groqClient;
    const client = useGroq ? groqClient : openai;
    const model = useGroq
      ? (process.env.GROQ_MODEL || 'llama-3.1-8b-instant')
      : (process.env.OPENAI_MODEL || 'gpt-4o-mini');

    const completion = await client.chat.completions.create({
      model,
      temperature: 0.15,
      response_format: { type: 'json_object' },
      messages,
      max_tokens: maxTokens
    });
    console.log(`[AI] ${useGroq ? 'Groq' : 'OpenAI'} (${model}) responded in ${Date.now() - T_START}ms`);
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
 * Parse and validate LLM response (LEGACY - order-only)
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
 * NEW: Parse and validate flexible LLM response (supports general/order/mixed modes)
 * @param {Object} completion - OpenAI completion object
 * @returns {{success: boolean, data?: any, error?: string}}
 */
function parseFlexibleResponse(completion) {
  const raw = completion.choices?.[0]?.message?.content || '{}';

  try {
    const parsed = JSON.parse(raw);
    return validateFlexibleResponse(parsed);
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

/**
 * Generate a short summary of a completed call from its message history.
 * @param {Array<{role: string, content: string}>} messages
 * @returns {Promise<string|null>}
 */
async function generateCallSummary(messages) {
  if (!openai || !messages || messages.length === 0) return null;

  const transcript = messages
    .filter(m => m.role === 'user' || m.role === 'assistant')
    .map(m => `${m.role === 'user' ? 'Caller' : 'AI'}: ${m.content}`)
    .join('\n');

  if (!transcript.trim()) return null;

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'You are a call summary assistant. Given a phone call transcript between a caller and an AI receptionist, write a concise 2–3 sentence summary of: (1) what the caller was calling about, (2) what specific issue or question they described, and (3) what the AI recommended. Be specific. No filler.',
        },
        {
          role: 'user',
          content: `Summarize this call:\n\n${transcript}`,
        },
      ],
      max_tokens: 150,
      temperature: 0.3,
    });
    return response.choices[0]?.message?.content?.trim() || null;
  } catch (err) {
    console.error('[OpenAI] generateCallSummary error:', err.message);
    return null;
  }
}

module.exports = {
  isConfigured,
  getSystemPrompt,
  getCompletion,
  parseResponse,
  parseFlexibleResponse, // NEW: Hybrid AI response parsing
  generateTTS,
  generateCallSummary,
};
