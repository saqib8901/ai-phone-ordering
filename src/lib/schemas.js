// src/lib/schemas.js
const { z } = require('zod');

// ==== TypeScript-style JSDoc definitions ====

/**
 * @typedef {Object} OrderItem
 * @property {string} name - Item name (e.g., "margherita", "coke")
 * @property {string|null} size - Size: "small", "medium", "large", or null
 * @property {number} quantity - Quantity between 1-20
 * @property {string|null} notes - Special instructions
 */

/**
 * @typedef {'pickup'|'delivery'|null} OrderMethod
 */

/**
 * @typedef {Object} Order
 * @property {OrderItem[]} items - List of items in the order
 * @property {OrderMethod} method - Fulfillment method
 * @property {string|null} name - Customer name
 * @property {string|null} phone - Customer phone number
 * @property {string|null} deliveryAddress - Delivery street address
 * @property {boolean} done - Whether order is complete
 */

/**
 * @typedef {Object} Session
 * @property {Array<{role: string, content: string}>} messages - Conversation history
 * @property {Order} order - Current order state
 * @property {string} langKey - Language key (e.g., "en", "es", "zh")
 * @property {boolean} languageConfirmed - Whether language has been set
 * @property {boolean} greetedReturning - Whether returning customer greeting shown
 * @property {number} lastSeen - Timestamp of last activity
 */

/**
 * @typedef {Object} CustomerProfile
 * @property {string} phone - Customer phone number
 * @property {string|null} name - Customer name
 * @property {string} langKey - Preferred language
 * @property {OrderSnapshot[]} orders - Order history
 * @property {number} createdAt - First order timestamp
 * @property {number} updatedAt - Last order timestamp
 */

/**
 * @typedef {Object} OrderSnapshot
 * @property {OrderItem[]} items - Order items
 * @property {OrderMethod} method - Fulfillment method
 * @property {string|null} name - Customer name
 * @property {string|null} phone - Customer phone
 * @property {string|null} deliveryAddress - Delivery address
 * @property {boolean} done - Order completion status
 * @property {number|null} totalCents - Total price in cents
 * @property {string|null} totalFormatted - Formatted total (e.g., "$19.99")
 * @property {number} finishedAt - Completion timestamp
 */

/**
 * @typedef {Object} LanguageOption
 * @property {string} code - Language code (e.g., "en-US")
 * @property {string} name - Language name (e.g., "English")
 * @property {string} voice - Polly voice name
 */

/**
 * @typedef {Object} Persona
 * @property {string[]} openers - Opening greetings
 * @property {string[]} acks - Acknowledgment phrases
 * @property {string[]} followUps - Follow-up questions
 * @property {string[]} closers - Closing phrases
 */

// ==== Zod Schemas for Runtime Validation ====

const OrderItemSchema = z.object({
  name: z.string().min(1).max(50),
  size: z.string().nullable(),
  quantity: z.number().int().min(1).max(20),
  notes: z.string().max(200).nullable()
});

const OrderSchema = z.object({
  items: z.array(OrderItemSchema),
  method: z.enum(['pickup', 'delivery']).nullable(),
  name: z.string().max(50).nullable(),
  phone: z.string().max(20).nullable(),
  deliveryAddress: z.string().max(200).nullable(),
  done: z.boolean()
});

// Legacy schema - kept for backward compatibility
const LLMResponseSchema = z.object({
  reply: z.string().min(1).max(500),
  order: OrderSchema
});

// ==== NEW: Flexible Response Schemas for Hybrid AI ====

// General conversation mode - no order required
// Using passthrough() to allow CPA-specific fields (intent, collected_data, next_action)
const GeneralResponseSchema = z.object({
  reply: z.string().min(1).max(500),
  mode: z.literal('general'),
  topicCategory: z.enum(['knowledge', 'chitchat', 'restaurant_info']).optional(),
  // CPA-specific fields (optional, for CPA agents)
  intent: z.string().optional(),
  next_action: z.string().optional(),
  collected_data: z.record(z.any()).optional()
});

// Order-taking mode - includes order object
const OrderResponseSchema = z.object({
  reply: z.string().min(1).max(500),
  mode: z.literal('order'),
  order: OrderSchema
});

// Mixed mode - answering questions while taking order
const MixedResponseSchema = z.object({
  reply: z.string().min(1).max(500),
  mode: z.literal('mixed'),
  order: OrderSchema,
  conversationTopic: z.string().optional()
});

// Sakki IT & Tech agent mode
const SakkiResponseSchema = z.object({
  reply: z.string().min(1).max(1000),
  mode: z.literal('sakki'),
  intent: z.string().optional(),
  collected_data: z.record(z.any()).optional()
});

// Discriminated union - validates based on mode field
const FlexibleLLMResponseSchema = z.discriminatedUnion('mode', [
  GeneralResponseSchema,
  OrderResponseSchema,
  MixedResponseSchema,
  SakkiResponseSchema
]);

const SessionSchema = z.object({
  messages: z.array(z.object({
    role: z.string(),
    content: z.string()
  })),
  order: OrderSchema,
  langKey: z.string(),
  languageConfirmed: z.boolean(),
  greetedReturning: z.boolean(),
  lastSeen: z.number()
});

/**
 * Validates and safely parses an LLM response (LEGACY - order-only format)
 * @param {any} raw - Raw response object
 * @returns {{success: boolean, data?: any, error?: string}}
 */
function validateLLMResponse(raw) {
  try {
    const result = LLMResponseSchema.safeParse(raw);
    if (result.success) {
      return { success: true, data: result.data };
    } else {
      return {
        success: false,
        error: result.error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join(', ')
      };
    }
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Validates flexible LLM response - supports general, order, and mixed modes
 * Also handles legacy format for backward compatibility
 * @param {any} raw - Raw response object
 * @returns {{success: boolean, data?: any, error?: string}}
 */
function validateFlexibleResponse(raw) {
  try {
    // First try new flexible format
    const flexibleResult = FlexibleLLMResponseSchema.safeParse(raw);
    if (flexibleResult.success) {
      return { success: true, data: flexibleResult.data };
    }

    // Fallback: Try legacy format (no mode field)
    // If legacy format works, convert to order mode
    const legacyResult = LLMResponseSchema.safeParse(raw);
    if (legacyResult.success) {
      return {
        success: true,
        data: {
          ...legacyResult.data,
          mode: 'order' // Legacy responses are always order mode
        }
      };
    }

    // Both failed - return flexible schema errors (more informative)
    return {
      success: false,
      error: flexibleResult.error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join(', ')
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

/**
 * Validates an order object
 * @param {any} order - Order to validate
 * @returns {{success: boolean, data?: Order, error?: string}}
 */
function validateOrder(order) {
  try {
    const result = OrderSchema.safeParse(order);
    if (result.success) {
      return { success: true, data: result.data };
    } else {
      return {
        success: false,
        error: result.error.errors.map(e => `${e.path.join('.')}: ${e.message}`).join(', ')
      };
    }
  } catch (err) {
    return { success: false, error: err.message };
  }
}

module.exports = {
  // Schemas
  OrderItemSchema,
  OrderSchema,
  LLMResponseSchema,
  SessionSchema,

  // NEW: Flexible response schemas
  GeneralResponseSchema,
  OrderResponseSchema,
  MixedResponseSchema,
  FlexibleLLMResponseSchema,

  // Validation functions
  validateLLMResponse,
  validateFlexibleResponse, // NEW: Hybrid AI validation
  validateOrder
};
