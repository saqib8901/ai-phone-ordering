// src/lib/customers.js
const { saveCustomer, saveOrder, getCustomer, getCustomerWithOrders } = require('./database');
const { DEFAULT_LANG_KEY } = require('./language');

/**
 * Remember a customer and their order
 * @param {Object} order - Order object
 * @param {string} langKey - Language preference
 * @param {number} totalCents - Total in cents
 */
function rememberCustomer(order, langKey, totalCents) {
  if (!order || !order.phone) return;

  // Save/update customer profile
  saveCustomer({
    phone: order.phone,
    name: order.name || null,
    langKey: langKey || DEFAULT_LANG_KEY
  });

  // Save order history
  saveOrder({
    phone: order.phone,
    order,
    totalCents
  });
}

/**
 * Find customer by phone number
 * @param {string} phone - Phone number
 * @returns {Object|null} Customer profile or null
 */
function findCustomerByPhone(phone) {
  if (!phone) return null;
  return getCustomerWithOrders(phone);
}

/**
 * Generate returning customer greeting
 * @param {Object} session - Session object
 * @param {string} leadText - Lead text to prepend
 * @returns {string} Greeting with or without returning customer message
 */
function maybeReturningGreeting(session, leadText) {
  const phone = session?.order?.phone;
  if (!phone || session.greetedReturning) return leadText;

  const existing = getCustomer(phone);
  if (!existing) return leadText;

  session.greetedReturning = true;

  const name = existing.name;
  const greet = name
    ? `Welcome back, ${name}.`
    : 'Welcome back, good to hear from you again.';

  return leadText ? `${greet} ${leadText}` : greet;
}

module.exports = {
  rememberCustomer,
  findCustomerByPhone,
  maybeReturningGreeting
};
