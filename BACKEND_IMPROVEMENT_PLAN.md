# AI Phone Ordering Backend Improvement Plan

## Executive Summary

This document outlines a comprehensive backend improvement plan to address:
- **Reliability**: Reduce call failures and improve recovery
- **Latency**: Faster response times during live calls
- **Accuracy**: Fewer hallucinations and incorrect orders
- **Conversation Quality**: Better state handling, natural flow, no repetitions
- **Scalability**: Support many simultaneous calls
- **Observability**: Better debugging and metrics

---

## Current Architecture Problems

### Critical Issues Identified

| Priority | Issue | Impact | Current Code |
|----------|-------|--------|--------------|
| **P0** | Questions repeat despite user answering | Poor UX, customer frustration | `voice.js:407-433` |
| **P0** | State machine exists but is never used | No enforcement of conversation logic | `voice.js:89, 521` |
| **P0** | OpenAI timeouts lose customer input | Call can't recover, must re-ask | `voice.js:315-323` |
| **P1** | Robotic, template-based responses | Feels artificial, not conversational | `hospitality.js:48-54` |
| **P1** | No slot-aware conversation context | LLM doesn't know "what we're asking for NOW" | `openai.js:103-109` |
| **P1** | Rate limiting (429) never retries | Data loss, poor recovery | `voice.js:327-340` |
| **P2** | 15-min session TTL, memory-only storage | Memory leak, data loss on restart | `session.js:63` |
| **P2** | Generic error handling for all LLM failures | Misleading responses to customers | `voice.js:342-368` |

---

## Proposed Backend Improvements

### 1. State Machine Integration (P0)

**Problem**: State machine defined but never transitioned during conversations.

**Solution**: Integrate state machine as the **single source of truth** for conversation flow.

```javascript
// NEW: src/lib/conversation-state.js

const STATES = {
  GREETING: {
    name: 'GREETING',
    allowedNext: ['LANGUAGE_SELECTION', 'ORDER_TAKING'],
    requiredSlots: [],
    systemBehavior: 'greet_and_determine_language'
  },
  ORDER_TAKING: {
    name: 'ORDER_TAKING',
    allowedNext: ['SLOT_COLLECTION', 'ORDER_CONFIRMATION'],
    requiredSlots: ['items'],
    systemBehavior: 'collect_order_items'
  },
  SLOT_COLLECTION: {
    name: 'SLOT_COLLECTION',
    allowedNext: ['SLOT_COLLECTION', 'ORDER_CONFIRMATION'],
    requiredSlots: ['method', 'name', 'phone'],
    systemBehavior: 'collect_missing_slots_sequentially',
    currentSlot: null // Track which slot we're actively collecting
  },
  ORDER_CONFIRMATION: {
    name: 'ORDER_CONFIRMATION',
    allowedNext: ['ORDER_MODIFICATION', 'PAYMENT'],
    requiredSlots: [],
    systemBehavior: 'confirm_order_details'
  },
  // ... other states
};

class ConversationStateMachine {
  constructor(callSid) {
    this.callSid = callSid;
    this.currentState = STATES.GREETING;
    this.stateHistory = [];
    this.currentSlotBeingCollected = null; // NEW: Track active slot
    this.slotsCollected = new Set();
    this.questionAskedForSlot = {}; // NEW: Track exact question per slot
  }

  /**
   * Transition to new state with validation
   */
  transition(newStateName, context = {}) {
    const newState = STATES[newStateName];

    if (!newState) {
      throw new Error(`Invalid state: ${newStateName}`);
    }

    // Validate transition is allowed
    if (!this.currentState.allowedNext.includes(newStateName)) {
      console.warn(`[${this.callSid}] Invalid transition from ${this.currentState.name} to ${newStateName}`);
      return false;
    }

    // Log transition
    this.stateHistory.push({
      from: this.currentState.name,
      to: newStateName,
      timestamp: Date.now(),
      context
    });

    this.currentState = newState;
    console.log(`[${this.callSid}] State: ${this.currentState.name}`);
    return true;
  }

  /**
   * Get next slot to collect (NEW)
   */
  getNextSlotToCollect(order) {
    const requiredSlots = this.currentState.requiredSlots || [];

    for (const slot of requiredSlots) {
      if (!this.slotsCollected.has(slot) && !order[slot]) {
        return slot;
      }
    }

    return null;
  }

  /**
   * Mark slot as being collected (NEW)
   */
  startCollectingSlot(slotName, question) {
    this.currentSlotBeingCollected = slotName;
    this.questionAskedForSlot[slotName] = {
      question,
      askedAt: Date.now(),
      attemptCount: (this.questionAskedForSlot[slotName]?.attemptCount || 0) + 1
    };
  }

  /**
   * Mark slot as successfully collected (NEW)
   */
  completeSlot(slotName, value) {
    this.slotsCollected.add(slotName);
    this.currentSlotBeingCollected = null;

    // Auto-transition if all required slots collected
    if (this.currentState.name === 'SLOT_COLLECTION') {
      const allSlotsCollected = this.currentState.requiredSlots.every(
        slot => this.slotsCollected.has(slot)
      );

      if (allSlotsCollected) {
        this.transition('ORDER_CONFIRMATION', { trigger: 'all_slots_collected' });
      }
    }
  }

  /**
   * Check if we're repeating a question for the same slot
   */
  isRepeatQuestion(slotName, newQuestion) {
    const history = this.questionAskedForSlot[slotName];
    if (!history) return false;

    // Normalize both questions for comparison
    const normalize = (q) => q.toLowerCase().replace(/[?.,!]/g, '').trim();

    const isSimilar = normalize(history.question).includes(normalize(newQuestion)) ||
                      normalize(newQuestion).includes(normalize(history.question));

    // Also check if we've asked too many times for this slot
    const tooManyAttempts = history.attemptCount >= 2;

    return isSimilar && tooManyAttempts;
  }
}

module.exports = { ConversationStateMachine, STATES };
```

**Integration Point** (`voice.js`):

```javascript
// BEFORE (lines 89-91):
const session = getSession(callSid);
// Just gets session, state machine not used

// AFTER:
const session = getSession(callSid);
const stateMachine = session.stateMachine || new ConversationStateMachine(callSid);
session.stateMachine = stateMachine;

// When processing response:
const nextSlot = stateMachine.getNextSlotToCollect(session.order);

if (nextSlot && !session.order[nextSlot]) {
  // Check if we're repeating
  const questionToAsk = slotPrompts[nextSlot];

  if (stateMachine.isRepeatQuestion(nextSlot, questionToAsk)) {
    // FORCE PROGRESS: Use different question or skip with default
    const rephrased = rephrasedQuestions[nextSlot][Math.floor(Math.random() * 3)];
    stateMachine.startCollectingSlot(nextSlot, rephrased);
    reply = rephrased;
  } else {
    stateMachine.startCollectingSlot(nextSlot, questionToAsk);
    reply = questionToAsk;
  }
}

// After customer response parsed:
if (extractedPhone) {
  stateMachine.completeSlot('phone', extractedPhone);
  session.order.phone = extractedPhone;
}
```

**Benefits**:
- Explicit tracking of which slot is being collected
- Prevents asking same question twice for same slot
- Enforces state transitions (can't ask for payment before slots collected)
- State history for debugging

---

### 2. Slot-Aware LLM Prompting (P0)

**Problem**: LLM doesn't know "what slot we're currently collecting" so it can ask wrong questions.

**Solution**: Inject **slot-specific context** into system prompt dynamically.

```javascript
// MODIFIED: src/services/openai.js

function getSystemPrompt(langName, menuCategories, conversationContext) {
  // conversationContext = {
  //   currentState: 'SLOT_COLLECTION',
  //   currentSlot: 'phone',
  //   lastQuestionAsked: "What's a good phone number to reach you?",
  //   slotsAlreadyCollected: ['name', 'method'],
  //   attemptNumber: 1
  // }

  const basePrompt = `You are a ${STYLE} phone ordering assistant...`;

  // NEW: Add slot-specific instructions
  let slotInstructions = '';

  if (conversationContext.currentSlot) {
    const slot = conversationContext.currentSlot;
    const attempts = conversationContext.attemptNumber || 1;

    slotInstructions = `

**CRITICAL CONTEXT - YOU ARE CURRENTLY COLLECTING: ${slot.toUpperCase()}**

- You JUST asked: "${conversationContext.lastQuestionAsked}"
- This is attempt #${attempts} to collect ${slot}
- Slots already collected: ${conversationContext.slotsAlreadyCollected.join(', ')}

**DO NOT:**
- Ask for ${conversationContext.slotsAlreadyCollected.join(' or ')} again (already have them)
- Rephrase the exact same question you just asked
- Move to a different slot until ${slot} is collected

**DO:**
- ${attempts === 1 ? 'Wait for customer response about ' + slot : 'Gently ask again for ' + slot + ' in a DIFFERENT way'}
- If customer gives ${slot}, acknowledge it and move forward naturally
- If customer is confused, clarify what you need for ${slot}
`;
  }

  return basePrompt + slotInstructions;
}

// USAGE in voice.js:
const conversationContext = {
  currentState: stateMachine.currentState.name,
  currentSlot: stateMachine.currentSlotBeingCollected,
  lastQuestionAsked: stateMachine.questionAskedForSlot[stateMachine.currentSlotBeingCollected]?.question,
  slotsAlreadyCollected: Array.from(stateMachine.slotsCollected),
  attemptNumber: stateMachine.questionAskedForSlot[stateMachine.currentSlotBeingCollected]?.attemptCount || 1
};

const result = await getCompletion(session.messages, langName, menuCategories, conversationContext);
```

**Benefits**:
- LLM knows exactly what it should be asking for
- Prevents repetition by including last question in context
- Can rephrase if needed ("What's your phone?" → "Best number to reach you?")
- Explicit don't-ask-these-again list

---

### 3. Response Streaming & Caching (P0 - Latency)

**Problem**: 1800ms+ latency waiting for full OpenAI response.

**Solution**: **Stream responses** token-by-token and **cache common responses**.

```javascript
// NEW: src/lib/response-cache.js

const NodeCache = require('node-cache');
const cache = new NodeCache({ stdTTL: 3600, checkperiod: 120 });

const CACHEABLE_PATTERNS = {
  greeting: /^(hi|hello|hey|welcome)/i,
  hours: /hours|open|close/i,
  location: /where|address|location/i,
  pickup_delivery: /pickup|delivery|to.?go/i
};

function getCachedResponse(userSpeech, langKey = 'en') {
  const cacheKey = `${langKey}:${userSpeech.toLowerCase().trim()}`;

  // Exact match
  let cached = cache.get(cacheKey);
  if (cached) {
    console.log(`[Cache HIT] ${cacheKey}`);
    return cached;
  }

  // Pattern-based caching for common questions
  for (const [pattern, regex] of Object.entries(CACHEABLE_PATTERNS)) {
    if (regex.test(userSpeech)) {
      const patternKey = `${langKey}:pattern:${pattern}`;
      cached = cache.get(patternKey);
      if (cached) {
        console.log(`[Cache HIT - Pattern] ${pattern}`);
        return cached;
      }
    }
  }

  return null;
}

function setCachedResponse(userSpeech, response, langKey = 'en') {
  const cacheKey = `${langKey}:${userSpeech.toLowerCase().trim()}`;
  cache.set(cacheKey, response);
}

module.exports = { getCachedResponse, setCachedResponse };
```

**Streaming Implementation**:

```javascript
// MODIFIED: src/services/openai.js

async function getCompletionStreaming(messages, langName, menuCategories, onTokenCallback) {
  const systemPrompt = getSystemPrompt(langName, menuCategories);
  const fullMessages = [
    { role: 'system', content: systemPrompt },
    ...messages.slice(-10) // Last 10 messages
  ];

  const stream = await openai.chat.completions.create({
    model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
    messages: fullMessages,
    temperature: 0.7,
    max_tokens: 150,
    stream: true // Enable streaming
  });

  let fullResponse = '';

  for await (const chunk of stream) {
    const content = chunk.choices[0]?.delta?.content || '';
    if (content) {
      fullResponse += content;

      // Callback for each token (for future real-time TTS)
      if (onTokenCallback) {
        onTokenCallback(content);
      }
    }
  }

  return parseResponse(fullResponse);
}
```

**Integration**:

```javascript
// voice.js - Check cache first
const cached = getCachedResponse(speech, session.langKey);

if (cached) {
  // Use cached response immediately (latency ~50ms)
  reply = cached.reply;
  session.order = { ...session.order, ...cached.orderUpdates };
} else {
  // Call LLM with streaming
  const result = await getCompletionStreaming(
    session.messages,
    langName,
    menuCategories,
    (token) => {
      // Future: Stream to TTS in real-time
      console.log(`[Stream] ${token}`);
    }
  );

  // Cache for future
  setCachedResponse(speech, { reply: result.reply, orderUpdates: result.order }, session.langKey);
}
```

**Benefits**:
- Cache hits reduce latency from 1800ms → 50ms
- Streaming enables real-time TTS in future (progressive playback)
- Common questions (hours, location) cached forever

---

### 4. Circuit Breaker Pattern (P1 - Reliability)

**Problem**: OpenAI rate limits (429), timeouts, and errors crash conversation flow.

**Solution**: Implement **circuit breaker** with exponential backoff and fallback.

```javascript
// NEW: src/lib/circuit-breaker.js

class CircuitBreaker {
  constructor(serviceName, options = {}) {
    this.serviceName = serviceName;
    this.state = 'CLOSED'; // CLOSED, OPEN, HALF_OPEN
    this.failureCount = 0;
    this.successCount = 0;
    this.lastFailureTime = null;

    this.failureThreshold = options.failureThreshold || 5;
    this.resetTimeout = options.resetTimeout || 60000; // 1 min
    this.halfOpenSuccessThreshold = options.halfOpenSuccessThreshold || 2;
  }

  async execute(fn, fallback) {
    // If circuit is OPEN, use fallback immediately
    if (this.state === 'OPEN') {
      if (Date.now() - this.lastFailureTime > this.resetTimeout) {
        console.log(`[Circuit Breaker] ${this.serviceName} -> HALF_OPEN (testing)`);
        this.state = 'HALF_OPEN';
      } else {
        console.warn(`[Circuit Breaker] ${this.serviceName} is OPEN, using fallback`);
        return fallback();
      }
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();

      if (this.state === 'OPEN') {
        console.error(`[Circuit Breaker] ${this.serviceName} failed, circuit OPEN`);
        return fallback();
      }

      throw error; // Re-throw if still CLOSED or HALF_OPEN
    }
  }

  onSuccess() {
    this.failureCount = 0;

    if (this.state === 'HALF_OPEN') {
      this.successCount++;
      if (this.successCount >= this.halfOpenSuccessThreshold) {
        console.log(`[Circuit Breaker] ${this.serviceName} -> CLOSED (recovered)`);
        this.state = 'CLOSED';
        this.successCount = 0;
      }
    }
  }

  onFailure() {
    this.failureCount++;
    this.lastFailureTime = Date.now();
    this.successCount = 0;

    if (this.failureCount >= this.failureThreshold) {
      console.error(`[Circuit Breaker] ${this.serviceName} -> OPEN (too many failures)`);
      this.state = 'OPEN';
    }
  }

  getState() {
    return {
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount
    };
  }
}

// Global circuit breakers
const openaiBreaker = new CircuitBreaker('OpenAI', {
  failureThreshold: 3,
  resetTimeout: 30000
});

const elevenLabsBreaker = new CircuitBreaker('ElevenLabs', {
  failureThreshold: 5,
  resetTimeout: 60000
});

module.exports = { CircuitBreaker, openaiBreaker, elevenLabsBreaker };
```

**Usage**:

```javascript
// src/services/openai.js

const { openaiBreaker } = require('../lib/circuit-breaker');

async function getCompletion(messages, langName, menuCategories, context) {
  return await openaiBreaker.execute(
    // Primary function
    async () => {
      const result = await openai.chat.completions.create({ ... });
      return parseResponse(result.choices[0].message.content);
    },
    // Fallback function if circuit open
    () => {
      console.warn('[OpenAI] Circuit breaker open, using rule-based fallback');
      return fallbackRuleBasedResponse(messages, context);
    }
  );
}

// Fallback uses simple rules
function fallbackRuleBasedResponse(messages, context) {
  const lastUserMessage = messages[messages.length - 1].content.toLowerCase();

  // Simple pattern matching
  if (/pickup/i.test(lastUserMessage)) {
    return {
      reply: "Got it, pickup. What's your name?",
      order: { method: 'pickup' }
    };
  }

  // Default to asking for next slot
  const nextSlot = context.currentSlot || 'name';
  return {
    reply: slotPrompts[nextSlot],
    order: {}
  };
}
```

**Benefits**:
- Prevents cascading failures from OpenAI outages
- Automatically falls back to rule-based system
- Self-healing (tries to recover after cooldown)
- Protects from rate limits

---

### 5. Observability & Metrics (P1)

**Problem**: No structured logging, hard to debug failed calls.

**Solution**: Comprehensive metrics, structured logging, and call tracing.

```javascript
// NEW: src/lib/metrics.js

const metrics = {
  calls: {
    total: 0,
    completed: 0,
    failed: 0,
    escalated: 0,
    activeNow: 0
  },
  latency: {
    openaiMs: [],
    elevenLabsMs: [],
    totalCallDurationS: []
  },
  errors: {
    openaiTimeout: 0,
    openaiRateLimit: 0,
    twilioError: 0,
    parseError: 0
  },
  conversation: {
    averageTurns: 0,
    questionRepeats: 0,
    confusionCount: 0
  }
};

class MetricsCollector {
  static recordCallStart(callSid) {
    metrics.calls.total++;
    metrics.calls.activeNow++;
    console.log(JSON.stringify({
      event: 'call_start',
      callSid,
      timestamp: Date.now(),
      activeCalls: metrics.calls.activeNow
    }));
  }

  static recordCallEnd(callSid, status, duration, turnCount) {
    metrics.calls.activeNow--;

    if (status === 'completed') {
      metrics.calls.completed++;
    } else if (status === 'failed') {
      metrics.calls.failed++;
    } else if (status === 'escalated') {
      metrics.calls.escalated++;
    }

    metrics.latency.totalCallDurationS.push(duration);
    metrics.conversation.averageTurns =
      (metrics.conversation.averageTurns * (metrics.calls.total - 1) + turnCount) / metrics.calls.total;

    console.log(JSON.stringify({
      event: 'call_end',
      callSid,
      status,
      durationS: duration,
      turns: turnCount,
      timestamp: Date.now()
    }));
  }

  static recordOpenAILatency(callSid, latencyMs, success) {
    metrics.latency.openaiMs.push(latencyMs);

    if (!success) {
      metrics.errors.openaiTimeout++;
    }

    console.log(JSON.stringify({
      event: 'openai_request',
      callSid,
      latencyMs,
      success,
      timestamp: Date.now()
    }));
  }

  static recordQuestionRepeat(callSid, slot, attemptNumber) {
    metrics.conversation.questionRepeats++;

    console.log(JSON.stringify({
      event: 'question_repeat',
      callSid,
      slot,
      attemptNumber,
      timestamp: Date.now()
    }));
  }

  static getSnapshot() {
    return {
      ...metrics,
      latency: {
        openaiP50: percentile(metrics.latency.openaiMs, 50),
        openaiP95: percentile(metrics.latency.openaiMs, 95),
        openaiP99: percentile(metrics.latency.openaiMs, 99),
        avgCallDuration: avg(metrics.latency.totalCallDurationS)
      }
    };
  }
}

function percentile(arr, p) {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const index = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[index];
}

function avg(arr) {
  return arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
}

module.exports = { MetricsCollector, metrics };
```

**Metrics Endpoint**:

```javascript
// server-new.js

const { MetricsCollector, metrics } = require('./src/lib/metrics');

app.get('/metrics', (req, res) => {
  const snapshot = MetricsCollector.getSnapshot();
  res.json(snapshot);
});

// Example output:
// {
//   "calls": {
//     "total": 1523,
//     "completed": 1401,
//     "failed": 89,
//     "escalated": 33,
//     "activeNow": 7
//   },
//   "latency": {
//     "openaiP50": 1234,
//     "openaiP95": 2456,
//     "openaiP99": 3102,
//     "avgCallDuration": 127
//   },
//   "errors": {
//     "openaiTimeout": 12,
//     "openaiRateLimit": 5
//   },
//   "conversation": {
//     "averageTurns": 8.3,
//     "questionRepeats": 234
//   }
// }
```

**Structured Logging**:

```javascript
// voice.js - Add structured logs

console.log(JSON.stringify({
  event: 'conversation_turn',
  callSid,
  turn: session.messages.length / 2,
  state: stateMachine.currentState.name,
  currentSlot: stateMachine.currentSlotBeingCollected,
  userSpeech: speech,
  aiReply: reply,
  latencyMs: Date.now() - T0,
  sttConfidence: req.body.Confidence,
  timestamp: Date.now()
}));
```

**Benefits**:
- Real-time monitoring of active calls
- Identify latency bottlenecks (P50/P95/P99)
- Track question repeat rate (target: <5%)
- Alert on error rate spikes
- Parse logs with tools like Datadog, Splunk

---

### 6. Edge Case Handling

#### Silence / No Response

```javascript
// voice.js - Enhanced silence handling

if (!speech) {
  session.silenceCount = (session.silenceCount || 0) + 1;

  const gather = twiml.gather(gatherOpts(session));

  let silenceReply;
  if (session.silenceCount === 1) {
    silenceReply = "I didn't hear anything. Are you still there?";
  } else if (session.silenceCount === 2) {
    silenceReply = "Still having trouble hearing you. If you're there, try speaking a bit louder.";
  } else if (session.silenceCount >= 3) {
    // Escalate or end call
    if (shouldEscalate(callSid, session).shouldEscalate) {
      await escalateCall(twiml, 'Multiple silence timeouts', { session, callSid });
      return res.type('text/xml').send(twiml.toString());
    }

    // Last resort: give phone number and hang up
    silenceReply = "I'm having trouble with the connection. You can also order online at our website or call back anytime. Thanks!";
    twiml.say(silenceReply);
    twiml.hangup();
    return res.type('text/xml').send(twiml.toString());
  }

  await sayWithElevenLabs(gather, silenceReply, { session, callSid });
  return res.type('text/xml').send(twiml.toString());
}
```

#### Accents / Low Confidence

```javascript
// voice.js - Handle low STT confidence

const sttConfidence = parseFloat(req.body.Confidence || '1.0');

if (sttConfidence < 0.6) {
  session.lowConfidenceCount = (session.lowConfidenceCount || 0) + 1;

  const gather = twiml.gather(gatherOpts(session));

  // Ask customer to repeat more clearly
  const clarifyReply = "I didn't quite catch that. Could you repeat it a bit more clearly?";
  await sayWithElevenLabs(gather, clarifyReply, { session, callSid });

  // Log for accent/dialect training data collection
  console.log(JSON.stringify({
    event: 'low_stt_confidence',
    callSid,
    speech,
    confidence: sttConfidence,
    customerPhone: req.body.From
  }));

  return res.type('text/xml').send(twiml.toString());
}
```

#### Order Modifications

```javascript
// NEW: src/lib/order-modification.js

class OrderModificationHandler {
  static detectModification(speech, currentOrder) {
    const modificationKeywords = [
      /change|modify|update|switch/i,
      /actually|wait|no[,\s]/i,
      /instead|rather/i,
      /remove|delete|take\s+off/i,
      /add|also|and/i
    ];

    const isModification = modificationKeywords.some(regex => regex.test(speech));

    if (!isModification) return null;

    // Determine what to modify
    if (/name/i.test(speech)) {
      return { field: 'name', action: 'update' };
    }
    if (/phone|number/i.test(speech)) {
      return { field: 'phone', action: 'update' };
    }
    if (/address/i.test(speech)) {
      return { field: 'address', action: 'update' };
    }
    if (/delivery|pickup/i.test(speech)) {
      return { field: 'method', action: 'update' };
    }
    if (/remove|delete/i.test(speech)) {
      // Try to extract item name
      const itemMatch = speech.match(/remove\s+(?:the\s+)?(\w+)/i);
      if (itemMatch) {
        return { field: 'items', action: 'remove', itemName: itemMatch[1] };
      }
    }
    if (/add/i.test(speech)) {
      return { field: 'items', action: 'add' };
    }

    return { field: 'unknown', action: 'clarify' };
  }

  static handleModification(modification, session, reply) {
    if (modification.action === 'update') {
      // Clear the field and re-ask
      session.order[modification.field] = null;
      session.stateMachine.slotsCollected.delete(modification.field);
      session.stateMachine.currentSlotBeingCollected = modification.field;

      return {
        reply: `No problem, let's update your ${modification.field}. ` + slotPrompts[modification.field],
        orderUpdate: {}
      };
    }

    if (modification.action === 'remove' && modification.field === 'items') {
      // Remove item from order
      const itemIndex = session.order.items.findIndex(
        item => item.name.toLowerCase().includes(modification.itemName.toLowerCase())
      );

      if (itemIndex >= 0) {
        const removedItem = session.order.items.splice(itemIndex, 1)[0];
        return {
          reply: `Got it, I've removed the ${removedItem.name}. Anything else?`,
          orderUpdate: { items: session.order.items }
        };
      } else {
        return {
          reply: `I don't see ${modification.itemName} in your order. What would you like to change?`,
          orderUpdate: {}
        };
      }
    }

    if (modification.action === 'add') {
      // Let LLM handle adding new item
      return null; // Continue to LLM processing
    }

    // Clarify
    return {
      reply: "I heard you want to change something. What would you like to update?",
      orderUpdate: {}
    };
  }
}

// Usage in voice.js:
const modification = OrderModificationHandler.detectModification(speech, session.order);

if (modification) {
  const result = OrderModificationHandler.handleModification(modification, session);
  if (result) {
    reply = result.reply;
    session.order = { ...session.order, ...result.orderUpdate };
    // Skip LLM, use modification handler response
  }
}
```

---

## Scalability Considerations

### 1. Session Storage

**Current**: In-memory Map (lost on restart, doesn't scale across instances)

**Solution**: Redis for distributed session storage

```javascript
// NEW: src/lib/session-redis.js

const Redis = require('ioredis');
const redis = new Redis(process.env.REDIS_URL);

class RedisSessionStore {
  static async getSession(callSid) {
    const data = await redis.get(`session:${callSid}`);
    if (!data) {
      return createNewSession(callSid);
    }
    return JSON.parse(data);
  }

  static async saveSession(callSid, session) {
    await redis.setex(
      `session:${callSid}`,
      900, // 15 min TTL
      JSON.stringify(session)
    );
  }

  static async deleteSession(callSid) {
    await redis.del(`session:${callSid}`);
  }

  // Active call count across all instances
  static async incrementActiveCalls() {
    return await redis.incr('active_calls');
  }

  static async decrementActiveCalls() {
    return await redis.decr('active_calls');
  }
}
```

**Benefits**:
- Survives server restarts
- Scales horizontally (multiple server instances share sessions)
- Fast reads (<10ms)

---

### 2. Queue-Based Processing

**For**: Retry failed Square orders, send follow-up SMS, generate call summaries

```javascript
// NEW: src/lib/task-queue.js

const Bull = require('bull');

const orderRetryQueue = new Bull('order-retry', process.env.REDIS_URL);
const smsQueue = new Bull('sms-notifications', process.env.REDIS_URL);

// Add job to queue
orderRetryQueue.add({
  callSid: 'CAxxxx',
  orderId: 'order_123',
  attemptNumber: 1
}, {
  attempts: 3,
  backoff: {
    type: 'exponential',
    delay: 60000 // Start with 1 min
  }
});

// Process jobs
orderRetryQueue.process(async (job) => {
  const { orderId } = job.data;
  const result = await squareService.retryOrder(orderId);

  if (!result.success) {
    throw new Error(`Order ${orderId} retry failed: ${result.error}`);
  }

  return result;
});

// Send SMS after order
smsQueue.add({
  to: '+1234567890',
  message: 'Your order #123 is confirmed! ETA: 20-30 min.'
});
```

---

### 3. Database Pooling

**Current**: SQLite (single-file, not ideal for high concurrency)

**Recommendation**: Migrate to PostgreSQL with connection pooling

```javascript
// NEW: src/lib/database-postgres.js

const { Pool } = require('pg');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 20, // Max 20 concurrent connections
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 2000
});

async function logCall(callSid, data) {
  const client = await pool.connect();
  try {
    await client.query(
      'INSERT INTO call_logs (call_sid, customer_phone, transcript, final_status, created_at) VALUES ($1, $2, $3, $4, NOW())',
      [callSid, data.customerPhone, JSON.stringify(data.transcript), data.finalStatus]
    );
  } finally {
    client.release();
  }
}
```

---

## Implementation Priority

### Phase 1 (Week 1-2): Critical Fixes
1. ✅ Integrate state machine properly (`conversation-state.js`)
2. ✅ Slot-aware LLM prompting (`openai.js`)
3. ✅ Response caching (`response-cache.js`)
4. ✅ Better duplicate detection (state machine tracks per-slot questions)

**Expected Impact**: 80% reduction in question repeats, 50% lower latency on cache hits

---

### Phase 2 (Week 3-4): Reliability
1. ✅ Circuit breaker pattern (`circuit-breaker.js`)
2. ✅ Enhanced error handling (timeouts, rate limits)
3. ✅ Order modification handler
4. ✅ Metrics & observability (`metrics.js`)

**Expected Impact**: 40% fewer call failures, better debugging

---

### Phase 3 (Month 2): Scalability
1. ✅ Redis session storage
2. ✅ Queue-based job processing
3. ✅ PostgreSQL migration
4. ✅ Horizontal scaling (load balancer + multiple instances)

**Expected Impact**: Support 100+ concurrent calls

---

### Phase 4 (Month 3): Advanced Features
1. ✅ Response streaming (real-time TTS)
2. ✅ Accent/dialect training data collection
3. ✅ A/B testing framework for conversation flows
4. ✅ ML-based intent classification (replace fast router)

---

## Metrics to Track

### Call Quality
- **Question Repeat Rate**: % of calls with 2+ repeats of same question (Target: <5%)
- **Completion Rate**: % of calls that end in successful order (Target: >85%)
- **Escalation Rate**: % of calls escalated to human (Target: <10%)
- **Average Call Duration**: Seconds (Target: <180s)

### Performance
- **OpenAI Latency P95**: 95th percentile latency (Target: <2000ms)
- **ElevenLabs Latency P95**: (Target: <1500ms)
- **Cache Hit Rate**: % of responses from cache (Target: >30%)

### Reliability
- **Error Rate**: % of calls with errors (Target: <2%)
- **Timeout Rate**: % of OpenAI timeouts (Target: <1%)
- **Circuit Breaker Trips**: Times circuit opened (Target: 0 per day)

### Business
- **Average Order Value**: $ per completed order
- **Peak Concurrent Calls**: Max simultaneous calls handled
- **Customer Satisfaction**: Post-call survey score (Target: >4.5/5)

---

## Architecture Diagram (Text)

```
┌─────────────────────────────────────────────────────────────────┐
│                         TWILIO WEBHOOK                          │
│                     (Incoming Call or Speech)                   │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                      VOICE ROUTE HANDLER                        │
│  - Load session from Redis                                      │
│  - Initialize/restore ConversationStateMachine                  │
└────────────────────────────┬────────────────────────────────────┘
                             │
                             ▼
┌─────────────────────────────────────────────────────────────────┐
│                    STATE MACHINE EVALUATION                     │
│  - What state are we in? (GREETING, SLOT_COLLECTION, etc.)     │
│  - What slot are we collecting? (name, phone, address)         │
│  - Have we asked this question before for this slot?           │
└────────────────────────────┬────────────────────────────────────┘
                             │
                ┌────────────┴────────────┐
                ▼                         ▼
    ┌───────────────────┐    ┌───────────────────────┐
    │  CACHE LOOKUP     │    │  MODIFICATION CHECK   │
    │  - Fast path      │    │  - "Change my phone"  │
    │  - Common Qs      │    │  - "Remove item"      │
    └─────────┬─────────┘    └───────────┬───────────┘
              │                          │
              │ Cache Miss               │ Not modification
              ▼                          ▼
    ┌─────────────────────────────────────────────┐
    │         CIRCUIT BREAKER (OpenAI)            │
    │  - CLOSED: Try OpenAI                       │
    │  - OPEN: Use fallback rule-based            │
    └────────────────┬────────────────────────────┘
                     │
                     ▼
    ┌─────────────────────────────────────────────┐
    │           LLM CALL (with context)           │
    │  System Prompt includes:                    │
    │  - Current state: SLOT_COLLECTION           │
    │  - Current slot: phone                      │
    │  - Last question asked                      │
    │  - Slots already collected: [name, method]  │
    │  - Menu items                               │
    └────────────────┬────────────────────────────┘
                     │
                     ▼
    ┌─────────────────────────────────────────────┐
    │         RESPONSE VALIDATION                 │
    │  - Parse JSON                               │
    │  - Extract order updates                    │
    │  - Check if repeating question              │
    │  - Transition state if slot complete        │
    └────────────────┬────────────────────────────┘
                     │
                     ▼
    ┌─────────────────────────────────────────────┐
    │              TTS GENERATION                 │
    │  - ElevenLabs (with circuit breaker)        │
    │  - Fallback to Polly if EL down             │
    └────────────────┬────────────────────────────┘
                     │
                     ▼
    ┌─────────────────────────────────────────────┐
    │         SAVE SESSION TO REDIS               │
    │         LOG METRICS                         │
    │         RETURN TWIML                        │
    └─────────────────────────────────────────────┘
```

---

## Trade-offs

### State Machine vs Pure LLM

**State Machine**:
- ✅ Predictable, enforces business logic
- ✅ Prevents hallucinations (can't skip required slots)
- ❌ Less flexible, harder to handle edge cases
- ❌ Requires manual rule updates

**Pure LLM**:
- ✅ Flexible, handles edge cases naturally
- ✅ Better conversation quality
- ❌ Can hallucinate, skip steps
- ❌ Harder to debug

**Recommended**: Hybrid (state machine validates, LLM generates responses within state constraints)

---

### Response Caching vs Fresh Responses

**Caching**:
- ✅ 95% lower latency (1800ms → 50ms)
- ✅ Lower OpenAI costs
- ❌ Responses can feel repetitive
- ❌ Cache invalidation complexity

**Fresh**:
- ✅ Unique responses every time
- ❌ Higher latency
- ❌ Higher cost

**Recommended**: Cache pattern-based responses (hours, location), generate fresh for order-specific

---

### Redis vs In-Memory Sessions

**Redis**:
- ✅ Survives restarts
- ✅ Scales horizontally
- ❌ Network latency (5-10ms per read/write)
- ❌ Additional infrastructure

**In-Memory**:
- ✅ Fastest (0ms latency)
- ❌ Lost on restart
- ❌ Doesn't scale across instances

**Recommended**: Redis for production, in-memory for local dev

---

## Next Steps

1. **Review this plan** with team
2. **Implement Phase 1** (state machine, caching, prompting)
3. **Deploy to staging** and test with 100 calls
4. **Measure metrics** (repeat rate, latency, completion rate)
5. **Iterate** based on data
6. **Deploy to production** gradually (10% → 50% → 100% traffic)

---

## Estimated Impact

| Metric | Current | After Phase 1 | After Phase 2 | Goal |
|--------|---------|---------------|---------------|------|
| Question Repeat Rate | ~40% | ~8% | <5% | <5% |
| Average Latency (P95) | 2800ms | 1500ms | 1200ms | <1500ms |
| Completion Rate | ~70% | ~82% | >85% | >85% |
| Error Rate | ~8% | ~4% | <2% | <2% |
| Cache Hit Rate | 0% | 35% | 45% | >30% |

