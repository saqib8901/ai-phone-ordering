// src/lib/order-modification.js
// Handle order modifications, corrections, and changes during conversation

const SLOT_PROMPTS = {
  method: "Would you like pickup or delivery?",
  name: "What's your name?",
  phone: "What's a good phone number to reach you?",
  address: "What's the delivery address?"
};

class OrderModificationHandler {
  /**
   * Detect if customer wants to modify something
   * @param {string} speech - Customer's speech
   * @param {Object} currentOrder - Current order state
   * @returns {Object|null} Modification details or null
   */
  static detectModification(speech, currentOrder) {
    const lower = speech.toLowerCase();

    // Modification keywords
    const modificationKeywords = [
      /\b(change|modify|update|switch|correct)\b/i,
      /\b(actually|wait|no[,\s])/i,
      /\b(instead|rather)\b/i,
      /\b(remove|delete|take\s+off|cancel)\b/i,
      /\b(add|also|and\s+(?:also|a)?)\b/i,
      /\b(wrong|mistake|not\s+right)\b/i
    ];

    const isModification = modificationKeywords.some(regex => regex.test(lower));

    if (!isModification) return null;

    // Determine what field to modify
    if (/\b(name)\b/i.test(lower)) {
      return { field: 'name', action: 'update', priority: 'high' };
    }

    if (/\b(phone|number|contact)\b/i.test(lower)) {
      return { field: 'phone', action: 'update', priority: 'high' };
    }

    if (/\b(address|street|where|location)\b/i.test(lower)) {
      return { field: 'address', action: 'update', priority: 'high' };
    }

    if (/\b(delivery|deliver)/i.test(lower) && currentOrder.method !== 'delivery') {
      return { field: 'method', action: 'update', newValue: 'delivery', priority: 'high' };
    }

    if (/\b(pick\s?up|pickup|to\s?go)/i.test(lower) && currentOrder.method !== 'pickup') {
      return { field: 'method', action: 'update', newValue: 'pickup', priority: 'high' };
    }

    // Item modifications
    if (/\b(remove|delete|take\s+off|cancel)/i.test(lower)) {
      const itemMatch = this.extractItemToRemove(lower, currentOrder);
      if (itemMatch) {
        return {
          field: 'items',
          action: 'remove',
          itemName: itemMatch,
          priority: 'medium'
        };
      }
    }

    if (/\b(add|also|another)/i.test(lower)) {
      return {
        field: 'items',
        action: 'add',
        priority: 'low' // Let LLM handle adding
      };
    }

    // Generic modification without specific field
    return {
      field: 'unknown',
      action: 'clarify',
      priority: 'low'
    };
  }

  /**
   * Extract which item customer wants to remove
   */
  static extractItemToRemove(speech, currentOrder) {
    if (!currentOrder.items || currentOrder.items.length === 0) {
      return null;
    }

    // Try to match item names from current order
    for (const item of currentOrder.items) {
      const itemNameLower = item.name.toLowerCase();
      const words = itemNameLower.split(' ');

      // Check if any significant word from item name appears in speech
      for (const word of words) {
        if (word.length > 3 && speech.toLowerCase().includes(word)) {
          return item.name;
        }
      }
    }

    // Try to extract item name after "remove"/"delete"
    const removeMatch = speech.match(/(?:remove|delete|take\s+off|cancel)\s+(?:the\s+)?(\w+(?:\s+\w+)?)/i);
    if (removeMatch) {
      return removeMatch[1];
    }

    return null;
  }

  /**
   * Handle the detected modification
   * @param {Object} modification - Modification details
   * @param {Object} session - Session object
   * @param {Object} stateMachine - State machine instance
   * @returns {Object|null} Response object or null (let LLM handle)
   */
  static handleModification(modification, session, stateMachine) {
    if (!modification) return null;

    const { field, action, newValue, itemName } = modification;

    // Handle field updates (name, phone, address, method)
    if (action === 'update' && ['name', 'phone', 'address', 'method'].includes(field)) {
      // Clear the field
      session.order[field] = newValue || null;

      // Update state machine
      if (stateMachine) {
        stateMachine.slotsCollected.delete(field);
        stateMachine.currentSlotBeingCollected = field;

        // If we have a specific value, mark as collected
        if (newValue) {
          stateMachine.completeSlot(field, newValue);
        }
      }

      const prompt = SLOT_PROMPTS[field] || `What's your ${field}?`;

      return {
        reply: newValue
          ? `Got it, changed to ${field === 'method' ? newValue : 'updated'}. ${prompt}`
          : `No problem, let's update your ${field}. ${prompt}`,
        orderUpdate: { [field]: newValue || null }
      };
    }

    // Handle item removal
    if (action === 'remove' && field === 'items') {
      if (!session.order.items || session.order.items.length === 0) {
        return {
          reply: "You don't have any items in your order yet. What would you like to order?",
          orderUpdate: {}
        };
      }

      // Find and remove the item
      const itemIndex = session.order.items.findIndex(
        item => item.name.toLowerCase().includes(itemName.toLowerCase())
      );

      if (itemIndex >= 0) {
        const removedItem = session.order.items.splice(itemIndex, 1)[0];
        return {
          reply: `Got it, I've removed the ${removedItem.name}. ${session.order.items.length > 0 ? 'Anything else?' : 'What would you like to order?'}`,
          orderUpdate: { items: session.order.items }
        };
      } else {
        return {
          reply: `I don't see ${itemName} in your order. You have: ${session.order.items.map(i => i.name).join(', ')}. What would you like to change?`,
          orderUpdate: {}
        };
      }
    }

    // Handle item addition - let LLM handle this
    if (action === 'add') {
      return null; // LLM will process normally
    }

    // Handle "no" responses gracefully - check context
    if (action === 'deny' || /\b(no|nope|no\s+thanks|not\s+right\s+now)\b/i.test(modification.rawInput || '')) {
      const { gracefulDeny } = require('./hospitality');

      // Check what was being discussed
      const lastTopic = session.conversationContext?.lastInformationalTopic;

      if (lastTopic === 'upsell' || /\b(drink|side|dessert|add)\b/i.test(session.lastAIQuestion || '')) {
        // Customer declined upsell - gracefully move on
        return {
          reply: "No problem! Should I read back your order, or is there anything else you'd like?",
          orderUpdate: {}
        };
      }

      // General "no" - offer help
      return {
        reply: "Got it. Anything else I can help with, or are you ready to place your order?",
        orderUpdate: {}
      };
    }

    // Clarification needed
    if (action === 'clarify') {
      return {
        reply: "I heard you want to change something. What would you like to update?",
        orderUpdate: {}
      };
    }

    return null;
  }

  /**
   * Check if speech contains negation that might indicate correction
   */
  static containsNegation(speech) {
    const negationPatterns = [
      /\b(no|nope|not|never|don't|didn't|doesn't)\b/i,
      /\b(that's\s+not|that\s+isn't|that's\s+wrong)\b/i,
      /\b(actually)\b/i
    ];

    return negationPatterns.some(regex => regex.test(speech));
  }

  /**
   * Detect if customer is correcting AI's understanding
   */
  static detectCorrection(speech, lastAIResponse) {
    if (!lastAIResponse) return false;

    const lower = speech.toLowerCase();

    // Check for explicit negation
    if (this.containsNegation(speech)) {
      return true;
    }

    // Check if customer is repeating something AI misunderstood
    const correctionPhrases = [
      /\b(i\s+said|i\s+told\s+you|like\s+i\s+said)\b/i,
      /\b(listen|hear\s+me|understand)\b/i
    ];

    return correctionPhrases.some(regex => regex.test(lower));
  }
}

module.exports = { OrderModificationHandler };
