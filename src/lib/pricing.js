// src/lib/pricing.js

// Prices in cents
const PRICE_TABLE = {
  margherita_small: 1299,
  margherita_medium: 1599,
  margherita_large: 1899,

  pepperoni_small: 1399,
  pepperoni_medium: 1699,
  pepperoni_large: 1999,

  veggie_small: 1399,
  veggie_medium: 1699,
  veggie_large: 1999,

  hawaiian_small: 1399,
  hawaiian_medium: 1699,
  hawaiian_large: 1999,

  coke_small: 249,
  coke_medium: 299,
  coke_large: 349,

  sprite_small: 249,
  sprite_medium: 299,
  sprite_large: 349,

  lemonade_small: 299,
  lemonade_medium: 349,
  lemonade_large: 399,

  water: 149,

  'garlic bread': 499,
  salad: 599,
  fries: 499,

  tiramisu: 699,
  cheesecake: 699,
  brownie: 499
};

/**
 * Generate price key
 * @param {string} name - Item name
 * @param {string|null} size - Item size
 * @returns {string|null} Price key
 */
function priceKey(name, size) {
  const n = (name || '').toLowerCase().trim();
  const s = (size || '').toLowerCase().trim();
  if (!n) return null;
  if (!s) return n;
  return `${n}_${s}`;
}

/**
 * Get item price in cents
 * @param {string} name - Item name
 * @param {string|null} size - Item size
 * @returns {number} Price in cents
 */
function getItemPriceCents(name, size) {
  const key = priceKey(name, size);
  if (!key) return 0;
  return PRICE_TABLE[key] || 0;
}

/**
 * Compute total order price in cents
 * @param {Object} order - Order object
 * @returns {number} Total in cents
 */
function computeOrderTotalCents(order) {
  if (!order || !Array.isArray(order.items)) return 0;
  return order.items.reduce((sum, item) => {
    const unit = getItemPriceCents(item.name, item.size);
    const qty = item.quantity || 1;
    return sum + unit * qty;
  }, 0);
}

/**
 * Format cents as dollars
 * @param {number} cents - Amount in cents
 * @returns {string} Formatted amount (e.g., "19.99")
 */
function formatMoney(cents) {
  return ((cents || 0) / 100).toFixed(2);
}

module.exports = {
  PRICE_TABLE,
  priceKey,
  getItemPriceCents,
  computeOrderTotalCents,
  formatMoney
};
