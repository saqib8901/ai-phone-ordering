// src/lib/call-state-machine.js
const callLogger = require('../services/call-logger');

/**
 * Call State Machine
 * Manages explicit states for phone ordering calls
 */

// Define all possible states
const STATES = {
  GREETING: 'GREETING',
  LANGUAGE_SELECTION: 'LANGUAGE_SELECTION',
  MENU_SELECTION: 'MENU_SELECTION',
  ITEM_CUSTOMIZATION: 'ITEM_CUSTOMIZATION',
  COLLECTING_METHOD: 'COLLECTING_METHOD',
  COLLECTING_NAME: 'COLLECTING_NAME',
  COLLECTING_PHONE: 'COLLECTING_PHONE',
  COLLECTING_ADDRESS: 'COLLECTING_ADDRESS',
  CONFIRMING_ORDER: 'CONFIRMING_ORDER',
  PAYMENT: 'PAYMENT',
  COMPLETED: 'COMPLETED',
  FAILED: 'FAILED',
  ESCALATED: 'ESCALATED'
};

// State-specific prompts and behaviors
const STATE_CONFIG = {
  [STATES.GREETING]: {
    focus: 'Welcome the customer warmly',
    questions: [
      'Welcome! How can I help you today?',
      'Hi there! What can I get for you?'
    ],
    nextStates: [STATES.LANGUAGE_SELECTION, STATES.MENU_SELECTION]
  },
  [STATES.LANGUAGE_SELECTION]: {
    focus: 'Confirm language preference',
    questions: [
      'I can speak English, Spanish, or Chinese. Which do you prefer?',
      'What language would you like to continue in?'
    ],
    nextStates: [STATES.MENU_SELECTION]
  },
  [STATES.MENU_SELECTION]: {
    focus: 'Take food/service order. ONLY ask about items and quantities.',
    questions: [
      'What would you like to order?',
      'What can I get started for you?',
      'Would you like to add anything else?'
    ],
    nextStates: [STATES.ITEM_CUSTOMIZATION, STATES.COLLECTING_METHOD]
  },
  [STATES.ITEM_CUSTOMIZATION]: {
    focus: 'Ask about sizes, modifiers, or options for the current item ONLY.',
    questions: [
      'What size would you like?',
      'Would you like any toppings or extras?',
      'Any special requests for this item?'
    ],
    nextStates: [STATES.MENU_SELECTION, STATES.COLLECTING_METHOD]
  },
  [STATES.COLLECTING_METHOD]: {
    focus: 'Ask ONLY if pickup or delivery. Nothing else.',
    questions: [
      'Is this for pickup or delivery?',
      'Would you like to pick up or have it delivered?'
    ],
    nextStates: [STATES.COLLECTING_NAME]
  },
  [STATES.COLLECTING_NAME]: {
    focus: 'Ask ONLY for customer name. Do not ask about phone or address.',
    questions: [
      'What name should I put this order under?',
      'Can I get your name?',
      'And your name for the order?'
    ],
    nextStates: [STATES.COLLECTING_PHONE]
  },
  [STATES.COLLECTING_PHONE]: {
    focus: 'Ask ONLY for phone number. Do not ask about name or address.',
    questions: [
      'What\'s a good phone number to reach you?',
      'Can I get a phone number for this order?',
      'And your phone number?'
    ],
    nextStates: [STATES.COLLECTING_ADDRESS, STATES.CONFIRMING_ORDER]
  },
  [STATES.COLLECTING_ADDRESS]: {
    focus: 'Ask ONLY for delivery address. Nothing else.',
    questions: [
      'What\'s the delivery address?',
      'Where should we deliver this?',
      'Can I get the street address?'
    ],
    nextStates: [STATES.CONFIRMING_ORDER]
  },
  [STATES.CONFIRMING_ORDER]: {
    focus: 'Read back the FULL order and ask for confirmation.',
    questions: [
      'Let me confirm your order: [items]. Is that correct?',
      'Just to confirm, you want [items] for [method]. All set?'
    ],
    nextStates: [STATES.PAYMENT, STATES.MENU_SELECTION, STATES.COMPLETED]
  },
  [STATES.PAYMENT]: {
    focus: 'Process payment or provide payment instructions',
    questions: [
      'Your total is [amount]. How would you like to pay?',
      'That\'ll be [amount]. We accept cash and card.'
    ],
    nextStates: [STATES.COMPLETED, STATES.FAILED]
  },
  [STATES.COMPLETED]: {
    focus: 'Thank customer and provide next steps',
    questions: [
      'Thank you! Your order will be ready in [time].',
      'All set! We\'ll see you soon.'
    ],
    nextStates: []
  }
};

class CallStateMachine {
  constructor() {
    this.callStates = new Map(); // callSid -> current state
  }

  /**
   * Initialize state for a new call
   * @param {string} callSid - Call SID
   * @param {boolean} isReturningCustomer - Whether customer has ordered before
   */
  initialize(callSid, isReturningCustomer = false) {
    const initialState = isReturningCustomer ? STATES.MENU_SELECTION : STATES.GREETING;
    this.callStates.set(callSid, {
      current: initialState,
      history: [{ state: initialState, timestamp: Date.now() }]
    });

    callLogger.logStateTransition(callSid, null, initialState, 'Call started');
    console.log(`[StateMachine] Initialized ${callSid} at ${initialState}`);
  }

  /**
   * Get current state
   * @param {string} callSid - Call SID
   * @returns {string} Current state
   */
  getCurrentState(callSid) {
    const stateData = this.callStates.get(callSid);
    return stateData ? stateData.current : STATES.GREETING;
  }

  /**
   * Transition to new state
   * @param {string} callSid - Call SID
   * @param {string} newState - New state to transition to
   * @param {string} reason - Reason for transition
   * @returns {boolean} True if transition was valid
   */
  transition(callSid, newState, reason = '') {
    const stateData = this.callStates.get(callSid);
    if (!stateData) {
      console.warn(`[StateMachine] No state data for ${callSid}`);
      return false;
    }

    const currentState = stateData.current;
    const validNextStates = STATE_CONFIG[currentState]?.nextStates || [];

    // Allow any state to transition to FAILED or ESCALATED
    if (newState === STATES.FAILED || newState === STATES.ESCALATED) {
      this._updateState(callSid, stateData, newState, reason);
      return true;
    }

    // Check if transition is valid
    if (validNextStates.includes(newState)) {
      this._updateState(callSid, stateData, newState, reason);
      return true;
    }

    console.warn(`[StateMachine] Invalid transition ${currentState} -> ${newState}`);
    return false;
  }

  /**
   * Internal: Update state
   */
  _updateState(callSid, stateData, newState, reason) {
    const oldState = stateData.current;
    stateData.current = newState;
    stateData.history.push({ state: newState, timestamp: Date.now(), reason });

    callLogger.logStateTransition(callSid, oldState, newState, reason);
    console.log(`[StateMachine] ${callSid}: ${oldState} -> ${newState} (${reason})`);
  }

  /**
   * Get state-specific system prompt
   * @param {string} callSid - Call SID
   * @returns {string} State-specific guidance
   */
  getStatePrompt(callSid) {
    const state = this.getCurrentState(callSid);
    const config = STATE_CONFIG[state];

    if (!config) return '';

    return `
CURRENT STATE: ${state}
FOCUS: ${config.focus}

You are ONLY allowed to focus on: ${config.focus}
DO NOT ask about other information in this state.
`;
  }

  /**
   * Determine next state based on order completion
   * @param {Object} order - Current order object
   * @param {string} currentState - Current state
   * @returns {string} Suggested next state
   */
  suggestNextState(order, currentState) {
    // If order is complete, go to confirming
    if (order.done) {
      return STATES.CONFIRMING_ORDER;
    }

    // State-specific logic
    switch (currentState) {
      case STATES.GREETING:
        return STATES.MENU_SELECTION;

      case STATES.LANGUAGE_SELECTION:
        return STATES.MENU_SELECTION;

      case STATES.MENU_SELECTION:
        // If items exist but need customization
        if (order.items && order.items.length > 0) {
          // Check if current item needs size/options
          const lastItem = order.items[order.items.length - 1];
          if (!lastItem.size && this._needsSize(lastItem.name)) {
            return STATES.ITEM_CUSTOMIZATION;
          }
          // Move to collecting method if items are complete
          if (!order.method) {
            return STATES.COLLECTING_METHOD;
          }
        }
        return STATES.MENU_SELECTION;

      case STATES.ITEM_CUSTOMIZATION:
        return STATES.MENU_SELECTION;

      case STATES.COLLECTING_METHOD:
        if (order.method && !order.name) {
          return STATES.COLLECTING_NAME;
        }
        return STATES.COLLECTING_METHOD;

      case STATES.COLLECTING_NAME:
        if (order.name && !order.phone) {
          return STATES.COLLECTING_PHONE;
        }
        return STATES.COLLECTING_NAME;

      case STATES.COLLECTING_PHONE:
        if (order.phone && order.method === 'delivery' && !order.deliveryAddress) {
          return STATES.COLLECTING_ADDRESS;
        }
        if (order.phone) {
          return STATES.CONFIRMING_ORDER;
        }
        return STATES.COLLECTING_PHONE;

      case STATES.COLLECTING_ADDRESS:
        if (order.deliveryAddress) {
          return STATES.CONFIRMING_ORDER;
        }
        return STATES.COLLECTING_ADDRESS;

      case STATES.CONFIRMING_ORDER:
        return STATES.COMPLETED;

      default:
        return currentState;
    }
  }

  /**
   * Check if item name suggests it needs a size
   * @param {string} itemName - Item name
   * @returns {boolean} True if needs size
   */
  _needsSize(itemName) {
    const needsSizeKeywords = ['pizza', 'drink', 'soda', 'coffee', 'salad'];
    const lowerName = itemName.toLowerCase();
    return needsSizeKeywords.some(keyword => lowerName.includes(keyword));
  }

  /**
   * Auto-transition based on order state
   * @param {string} callSid - Call SID
   * @param {Object} order - Current order
   */
  autoTransition(callSid, order) {
    const currentState = this.getCurrentState(callSid);
    const suggestedState = this.suggestNextState(order, currentState);

    if (suggestedState !== currentState) {
      this.transition(callSid, suggestedState, 'Auto-transition based on order state');
    }
  }

  /**
   * Clean up state for ended call
   * @param {string} callSid - Call SID
   */
  cleanup(callSid) {
    this.callStates.delete(callSid);
  }

  /**
   * Get state history
   * @param {string} callSid - Call SID
   * @returns {Array<Object>} State history
   */
  getStateHistory(callSid) {
    const stateData = this.callStates.get(callSid);
    return stateData ? stateData.history : [];
  }
}

// Singleton instance
const stateMachine = new CallStateMachine();

module.exports = {
  stateMachine,
  STATES,
  STATE_CONFIG
};
