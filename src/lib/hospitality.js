// src/lib/hospitality.js
const fs = require('fs');
const path = require('path');
const { getCategoryOf } = require('./menu');

const PERSONAS_PATH = path.join(__dirname, '../../config/personas.json');
const PERSONAS = JSON.parse(fs.readFileSync(PERSONAS_PATH, 'utf8'));

const BUSINESS_PATH = path.join(__dirname, '../../config/business.json');
const BUSINESS = JSON.parse(fs.readFileSync(BUSINESS_PATH, 'utf8'));

const STYLE = (process.env.HOSPITALITY_STYLE || 'cheerful').toLowerCase();
const H = PERSONAS[STYLE] || PERSONAS.cheerful;

/**
 * Pick random element from array
 * @param {Array} arr - Array to pick from
 * @returns {any} Random element
 */
function pick(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * Split long sentences into shorter ones
 * @param {string} text - Text to split
 * @returns {string} Split text
 */
function splitShort(text) {
  const maxLen = BUSINESS.maxSentenceLength || 95;
  return text
    .replace(/\s+/g, ' ')
    .split(/(?<=[.!?])\s+/)
    .flatMap(s => (s.length > maxLen ? s.match(/.{1,90}(?:\s|$)/g) : [s]))
    .map(s => s.trim())
    .filter(Boolean)
    .join(' ');
}

/**
 * Compose a reply from parts
 * @param {Object} params
 * @param {string} params.lead - Leading statement
 * @param {string} params.ask - Question to ask
 * @param {string} params.upsell - Upsell suggestion
 * @returns {string} Composed reply
 */
function composeReply({ lead, ask, upsell }) {
  const parts = [];
  if (lead) parts.push(lead.trim());
  if (ask) parts.push(ask.trim());
  else if (upsell) parts.push(upsell.trim());
  return splitShort(parts.join(' '));
}

/**
 * Title case a string
 * @param {string} s - String to title case
 * @returns {string} Title cased string
 */
function title(s) {
  return (s || '').replace(/\b\w/g, c => c.toUpperCase());
}

/**
 * Generate confirmation line for order
 * @param {Object} order - Order object
 * @returns {string} Confirmation text
 */
function confirmLine(order) {
  const items = (order.items || [])
    .map(i => `${i.quantity} x ${i.size ? i.size + ' ' : ''}${title(i.name)}`)
    .join(', ');
  const who = order.name
    ? `Name ${order.name}${order.phone ? `, phone ${order.phone}` : ''}.`
    : order.phone
    ? `Phone ${order.phone}.`
    : '';
  const where =
    order.method === 'delivery' && order.deliveryAddress
      ? `Delivering to ${order.deliveryAddress}.`
      : order.method === 'pickup'
      ? `Pickup order.`
      : '';
  const base = `To confirm, your order is: ${items}. ${where} ${who}`.replace(/\s+/g, ' ').trim();
  return splitShort(base);
}

/**
 * Generate a "repair" line when something goes wrong
 * @returns {string} Repair phrase
 */
function repairLine() {
  const choices = [
    'Give me a second, just writing that down for you.',
    'One moment, I\'m getting that into the system.',
    'Thanks—just a second while I note that for you.'
  ];
  return pick(choices);
}

/**
 * Get ETA text based on method and business status
 * @param {Object} order - Order object
 * @returns {string} ETA text
 */
function getEtaText(order) {
  const method = order.method || 'pickup';
  const busy = (process.env.BUSY_MODE || 'normal').toLowerCase();

  const eta = BUSINESS.eta[method][busy] || BUSINESS.eta.pickup.normal;
  return `It should be ready in about ${eta.min} to ${eta.max} minutes.`;
}

/**
 * Suggest an upsell based on order
 * @param {Object} order - Order object
 * @returns {string|null} Upsell suggestion or null
 */
function suggestUpsell(order) {
  const items = order.items || [];
  const categories = items.map(i => getCategoryOf(i.name)).filter(Boolean);
  const suggestSides = !categories.includes('sides');
  const suggestDrinks = !categories.includes('drink');

  if (suggestSides && suggestDrinks) {
    return `Would you like a side or a drink with that? Our ${BUSINESS.specialItem} has been really popular.`;
  }
  if (suggestSides) {
    return `Would you like to add a side, like fries or ${BUSINESS.specialItem}?`;
  }
  if (suggestDrinks) {
    return 'Can I get you a drink—coke, sprite, or lemonade?';
  }
  return null;
}

/**
 * Check if user said they're done
 * @param {string} text - User input
 * @returns {boolean}
 */
function userSaidDone(text = '') {
  const t = text.toLowerCase();
  return /\b(that('?s)? (all|it|everything)|all set|no(,|\.)?\s*(that'?s)? (all|it)|no thanks|we'?re good|place it|go ahead|complete|done)\b/.test(
    t
  );
}

/**
 * Check if reply is a follow-up question
 * @param {string} reply - Assistant reply
 * @returns {boolean}
 */
function isFollowUpQuestion(reply = '') {
  const t = (reply || '').toLowerCase();
  return /(\?|anything else|will that be all|can i add anything|would you like.*(drink|side|dessert))/i.test(
    t
  );
}

/**
 * Generate graceful denial with alternative
 * @param {string} denyReason - What we're saying no to
 * @param {Object} order - Current order
 * @returns {string} Natural denial with alternative offer
 */
function gracefulDeny(denyReason, order = {}) {
  const alternatives = {
    'outside_delivery_zone': [
      "We can't deliver that far, but pickup is ready in 20 minutes. Work for you?",
      "That's outside our delivery zone, but you could pick up—usually ready in 20. Interested?"
    ],
    'item_unavailable': [
      "We're out of that today. Want me to suggest something similar?",
      "Don't have that right now, but I can recommend our most popular alternative. Interested?"
    ],
    'no_wine': [
      "We don't allow outside wine, but I can send you our wine list. Want that texted to you?",
      "Outside wine isn't permitted, but we have a great wine selection. Want to add a bottle?"
    ],
    'size_unavailable': [
      "We don't have that size, but we have [other sizes]. Which works better?",
      "That size isn't available. How about [alternative]?"
    ]
  };

  return pick(alternatives[denyReason] || ["Sorry about that. Anything else I can help with?"]);
}

/**
 * Get natural transition phrase based on context
 * @param {string} fromContext - Where we're transitioning from
 * @param {string} toContext - Where we're transitioning to
 * @returns {string} Natural transition phrase
 */
function getNaturalTransition(fromContext, toContext) {
  const transitions = {
    'policy_to_order': [
      "Great! So what can I get started for you?",
      "Perfect! What sounds good today?",
      "Awesome! What would you like to order?"
    ],
    'item_to_details': [
      "Awesome choice. Pickup or delivery?",
      "Great choice! Should we do pickup or delivery?",
      "Perfect! Is this for pickup or delivery?"
    ],
    'confusion_to_clarity': [
      "No worries—let me explain that differently.",
      "Let me rephrase that for you.",
      "Sorry about the confusion—here's what I meant."
    ],
    'details_to_confirmation': [
      "Perfect! Let me read that back to you.",
      "Got it! Here's what I have so far.",
      "Great! Just to confirm..."
    ],
    'after_informational': [
      "Does that work for you?",
      "Make sense?",
      "Any other questions before we get your order started?"
    ],
    'after_suggestion': [
      "Sound good?",
      "Want to add that?",
      "How does that sound?"
    ]
  };

  const key = `${fromContext}_to_${toContext}`;
  return pick(transitions[key] || transitions.policy_to_order);
}

/**
 * Get closing phrase based on HOSPITALITY_STYLE
 * @param {boolean} orderComplete - Whether order is complete
 * @returns {string} Closing phrase
 */
function getClosingPhrase(orderComplete = false) {
  if (orderComplete) {
    return pick([
      "This is going to be delicious. You'll love it!",
      "Perfect! You're all set. Can't wait for you to try it!",
      "Awesome! This is going to be great."
    ]);
  } else {
    return pick([
      "Anything else sound good, or are you all set?",
      "Would you like to add anything else?",
      "What else can I get for you?"
    ]);
  }
}

module.exports = {
  H,
  BUSINESS,
  pick,
  splitShort,
  composeReply,
  title,
  confirmLine,
  repairLine,
  getEtaText,
  suggestUpsell,
  userSaidDone,
  isFollowUpQuestion,
  gracefulDeny,
  getNaturalTransition,
  getClosingPhrase
};
