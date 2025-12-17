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
  isFollowUpQuestion
};
