// src/lib/conversation-state.js
// Enhanced state machine with slot tracking to prevent question repetition

const STATES = {
  // NEW: Free-form conversation mode for general questions/chat
  FREE_CONVERSATION: {
    name: 'FREE_CONVERSATION',
    allowedNext: ['ORDER_TAKING', 'POLICY_QUESTION', 'SMALL_TALK', 'LANGUAGE_SELECTION'],
    requiredSlots: [],
    systemBehavior: 'general_chat_and_qa',
    mode: 'general'
  },
  GREETING: {
    name: 'GREETING',
    allowedNext: ['GREETING', 'LANGUAGE_SELECTION', 'ORDER_TAKING', 'FREE_CONVERSATION'],
    requiredSlots: [],
    systemBehavior: 'greet_and_determine_language'
  },
  LANGUAGE_SELECTION: {
    name: 'LANGUAGE_SELECTION',
    allowedNext: ['ORDER_TAKING'],
    requiredSlots: [],
    systemBehavior: 'detect_language'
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
    currentSlot: null
  },
  ORDER_CONFIRMATION: {
    name: 'ORDER_CONFIRMATION',
    allowedNext: ['ORDER_MODIFICATION', 'PAYMENT', 'FINALIZED'],
    requiredSlots: [],
    systemBehavior: 'confirm_order_details'
  },
  ORDER_MODIFICATION: {
    name: 'ORDER_MODIFICATION',
    allowedNext: ['SLOT_COLLECTION', 'ORDER_CONFIRMATION'],
    requiredSlots: [],
    systemBehavior: 'handle_order_changes'
  },
  PAYMENT: {
    name: 'PAYMENT',
    allowedNext: ['FINALIZED'],
    requiredSlots: [],
    systemBehavior: 'process_payment'
  },
  FINALIZED: {
    name: 'FINALIZED',
    allowedNext: [],
    requiredSlots: [],
    systemBehavior: 'complete_and_hangup'
  },
  ESCALATED: {
    name: 'ESCALATED',
    allowedNext: [],
    requiredSlots: [],
    systemBehavior: 'transfer_to_human'
  },
  // NEW: Detour states for conversational interruptions
  POLICY_QUESTION: {
    name: 'POLICY_QUESTION',
    allowedNext: ['ORDER_TAKING', 'SLOT_COLLECTION', 'ORDER_CONFIRMATION'],
    requiredSlots: [],
    systemBehavior: 'answer_policy_question',
    isDetour: true
  },
  CLARIFICATION: {
    name: 'CLARIFICATION',
    allowedNext: ['ORDER_TAKING', 'SLOT_COLLECTION', 'ORDER_CONFIRMATION'],
    requiredSlots: [],
    systemBehavior: 'clarify_previous_response',
    isDetour: true
  },
  SMALL_TALK: {
    name: 'SMALL_TALK',
    allowedNext: ['ORDER_TAKING', 'SLOT_COLLECTION', 'ORDER_CONFIRMATION'],
    requiredSlots: [],
    systemBehavior: 'handle_small_talk',
    isDetour: true
  }
};

// Alternate phrasings for each slot to avoid repetition
const SLOT_QUESTIONS = {
  method: [
    "Would you like pickup or delivery?",
    "Are you picking up or should we deliver?",
    "Pickup or delivery today?"
  ],
  name: [
    "What's your name?",
    "And your name is?",
    "Can I get your name?"
  ],
  phone: [
    "What's a good phone number to reach you?",
    "And your phone number?",
    "Best number to call you?"
  ],
  address: [
    "What's the delivery address?",
    "Where should we deliver this?",
    "And the address for delivery?"
  ]
};

class ConversationStateMachine {
  constructor(callSid) {
    this.callSid = callSid;
    this.currentState = STATES.GREETING;
    this.stateHistory = [];
    this.currentSlotBeingCollected = null;
    this.slotsCollected = new Set();
    this.questionAskedForSlot = {}; // Track exact question and attempt count per slot
    this.createdAt = Date.now();

    // NEW: Support conversational detours
    this.stateStack = [];  // Stack to return to previous state after detour
    this.detourStates = ['POLICY_QUESTION', 'CLARIFICATION', 'SMALL_TALK'];

    // NEW: Hybrid AI mode tracking
    this.conversationMode = 'unknown'; // 'general', 'order', 'mixed'
    this.orderIntentDetected = false;
    this.generalTopicsDiscussed = [];
  }

  /**
   * Transition to new state with validation
   */
  transition(newStateName, context = {}) {
    const newState = STATES[newStateName];

    if (!newState) {
      console.error(`[StateMachine] Invalid state: ${newStateName}`);
      return false;
    }

    // NEW: Handle detours - allow interruptions without losing place
    if (this.detourStates.includes(newStateName)) {
      // Push current state to stack so we can return
      this.stateStack.push({
        state: this.currentState.name,
        slot: this.currentSlotBeingCollected,
        context: { ...context }
      });

      console.log(`[ConversationStateMachine] ${this.callSid}: Entering detour state: ${newStateName}, will return to: ${this.currentState.name}`);
    }

    // NEW: Return from detour
    if (newStateName === 'RETURN_FROM_DETOUR' && this.stateStack.length > 0) {
      const previousState = this.stateStack.pop();
      this.currentState = STATES[previousState.state];
      this.currentSlotBeingCollected = previousState.slot;

      console.log(`[ConversationStateMachine] ${this.callSid}: Returned from detour to: ${previousState.state}`);
      return true;
    }

    // Validate transition is allowed
    if (!this.currentState.allowedNext.includes(newStateName)) {
      console.warn(`[${this.callSid}] Invalid transition from ${this.currentState.name} to ${newStateName}`);
      // Allow it anyway but log
    }

    // Log transition
    this.stateHistory.push({
      from: this.currentState.name,
      to: newStateName,
      timestamp: Date.now(),
      context
    });

    this.currentState = newState;
    console.log(JSON.stringify({
      event: 'state_transition',
      callSid: this.callSid,
      from: this.stateHistory[this.stateHistory.length - 1].from,
      to: newStateName,
      context,
      isDetour: this.detourStates.includes(newStateName)
    }));

    return true;
  }

  /**
   * Get next slot to collect based on current state and order
   */
  getNextSlotToCollect(order) {
    const requiredSlots = this.currentState.requiredSlots || [];

    for (const slot of requiredSlots) {
      // Check if slot is not collected and not present in order
      if (!this.slotsCollected.has(slot) && !order[slot]) {
        return slot;
      }
    }

    // Special case: if method is delivery, need address
    if (order.method === 'delivery' && !order.address && !this.slotsCollected.has('address')) {
      return 'address';
    }

    return null;
  }

  /**
   * Get question for a slot, using alternate phrasings to avoid repetition
   */
  getQuestionForSlot(slotName) {
    const questions = SLOT_QUESTIONS[slotName] || [`What's your ${slotName}?`];
    const attemptCount = this.questionAskedForSlot[slotName]?.attemptCount || 0;

    // Use different phrasing based on attempt number
    const questionIndex = attemptCount % questions.length;
    return questions[questionIndex];
  }

  /**
   * Mark slot as being collected
   */
  startCollectingSlot(slotName, question) {
    this.currentSlotBeingCollected = slotName;

    if (!this.questionAskedForSlot[slotName]) {
      this.questionAskedForSlot[slotName] = {
        question,
        askedAt: Date.now(),
        attemptCount: 1
      };
    } else {
      this.questionAskedForSlot[slotName].attemptCount++;
      this.questionAskedForSlot[slotName].question = question;
      this.questionAskedForSlot[slotName].askedAt = Date.now();
    }

    console.log(JSON.stringify({
      event: 'slot_collection_start',
      callSid: this.callSid,
      slot: slotName,
      attemptNumber: this.questionAskedForSlot[slotName].attemptCount,
      question
    }));
  }

  /**
   * Mark slot as successfully collected
   */
  completeSlot(slotName, value) {
    this.slotsCollected.add(slotName);
    this.currentSlotBeingCollected = null;

    console.log(JSON.stringify({
      event: 'slot_collected',
      callSid: this.callSid,
      slot: slotName,
      value: typeof value === 'string' ? value.substring(0, 50) : value,
      totalCollected: this.slotsCollected.size
    }));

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

    const normalizedHistory = normalize(history.question);
    const normalizedNew = normalize(newQuestion);

    // Check for similar phrasing
    const isSimilar = normalizedHistory.includes(normalizedNew) ||
                      normalizedNew.includes(normalizedHistory);

    // Also check if we've asked too many times for this slot
    const tooManyAttempts = history.attemptCount >= 2;

    return isSimilar || tooManyAttempts;
  }

  /**
   * NEW: Detect if user wants to order vs just chat
   * @param {string} userSpeech - What the user said
   * @param {Object} currentOrder - Current order object
   * @returns {{intent: string, confidence: string}} - Intent and confidence level
   */
  detectOrderIntent(userSpeech, currentOrder) {
    const lowerSpeech = userSpeech.toLowerCase();

    // Strong order signals
    const strongOrderKeywords = [
      /\b(want|need|order|get|have)\s+(a|an|some|the)?\s*(pizza|burger|sandwich|salad|drink)/i,
      /\b(pickup|delivery)\b/i,
      /\b(large|medium|small|extra)\s+(pizza|burger|fries)/i,
      /\bi'?ll\s+(take|have|order)/i,
      /\bcan\s+i\s+(get|have|order)/i
    ];

    // General conversation signals
    const generalKeywords = [
      /\b(what|how|when|where|why|who)\b/i,
      /\b(tell me about|explain|describe)\b/i,
      /\b(capital|weather|temperature|time|date)\b/i,
      /\b(history|science|math|geography)\b/i
    ];

    // Check if user already has items in order
    const hasOrderItems = currentOrder && currentOrder.items && currentOrder.items.length > 0;

    // Check for strong order signals
    for (const pattern of strongOrderKeywords) {
      if (pattern.test(lowerSpeech)) {
        this.orderIntentDetected = true;
        return { intent: 'order', confidence: 'high' };
      }
    }

    // If user already has order items, default to order mode
    if (hasOrderItems) {
      return { intent: 'order', confidence: 'medium' };
    }

    // Check for general conversation signals
    for (const pattern of generalKeywords) {
      if (pattern.test(lowerSpeech)) {
        return { intent: 'general', confidence: 'medium' };
      }
    }

    // Default: unknown (let LLM decide)
    return { intent: 'unknown', confidence: 'low' };
  }

  /**
   * NEW: Set conversation mode explicitly
   * @param {string} mode - 'general', 'order', or 'mixed'
   */
  setConversationMode(mode) {
    this.conversationMode = mode;
    console.log(`[ConversationStateMachine] ${this.callSid}: Mode set to ${mode}`);
  }

  /**
   * Get conversation context for LLM prompting
   */
  getConversationContext() {
    return {
      currentState: this.currentState.name,
      currentSlot: this.currentSlotBeingCollected,
      lastQuestionAsked: this.currentSlotBeingCollected
        ? this.questionAskedForSlot[this.currentSlotBeingCollected]?.question
        : null,
      slotsAlreadyCollected: Array.from(this.slotsCollected),
      attemptNumber: this.currentSlotBeingCollected
        ? this.questionAskedForSlot[this.currentSlotBeingCollected]?.attemptCount || 1
        : 1,
      stateHistory: this.stateHistory.slice(-3), // Last 3 transitions

      // NEW: Hybrid AI context
      conversationMode: this.conversationMode,
      orderIntentDetected: this.orderIntentDetected,
      generalTopicsDiscussed: this.generalTopicsDiscussed
    };
  }

  /**
   * Should we force progress on this slot? (too many attempts)
   */
  shouldForceProgress(slotName) {
    const history = this.questionAskedForSlot[slotName];
    if (!history) return false;

    // Force progress after 3 attempts
    return history.attemptCount >= 3;
  }

  /**
   * Serialize for session storage
   */
  toJSON() {
    return {
      callSid: this.callSid,
      currentState: this.currentState.name,
      stateHistory: this.stateHistory,
      currentSlotBeingCollected: this.currentSlotBeingCollected,
      slotsCollected: Array.from(this.slotsCollected),
      questionAskedForSlot: this.questionAskedForSlot,
      createdAt: this.createdAt,

      // NEW: Hybrid AI state
      conversationMode: this.conversationMode,
      orderIntentDetected: this.orderIntentDetected,
      generalTopicsDiscussed: this.generalTopicsDiscussed
    };
  }

  /**
   * Restore from JSON
   */
  static fromJSON(data) {
    const machine = new ConversationStateMachine(data.callSid);
    machine.currentState = STATES[data.currentState] || STATES.GREETING;
    machine.stateHistory = data.stateHistory || [];
    machine.currentSlotBeingCollected = data.currentSlotBeingCollected;
    machine.slotsCollected = new Set(data.slotsCollected || []);
    machine.questionAskedForSlot = data.questionAskedForSlot || {};
    machine.createdAt = data.createdAt || Date.now();

    // NEW: Restore hybrid AI state
    machine.conversationMode = data.conversationMode || 'unknown';
    machine.orderIntentDetected = data.orderIntentDetected || false;
    machine.generalTopicsDiscussed = data.generalTopicsDiscussed || [];

    return machine;
  }
}

module.exports = { ConversationStateMachine, STATES, SLOT_QUESTIONS };
