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
 * @param {number} tenantId - Optional tenant ID for tenant-aware lookup
 * @returns {Object|null} Customer profile or null
 */
function findCustomerByPhone(phone, tenantId = null) {
  if (!phone) return null;

  // If tenantId provided, do tenant-aware lookup
  if (tenantId) {
    return findCustomerByPhoneAndTenant(phone, tenantId);
  }

  // Fallback to global lookup (for backward compatibility)
  return getCustomerWithOrders(phone);
}

/**
 * Find customer by phone number within a specific tenant
 * @param {string} phone - Phone number
 * @param {number} tenantId - Tenant ID
 * @returns {Object|null} Customer profile or null
 */
function findCustomerByPhoneAndTenant(phone, tenantId) {
  if (!phone || !tenantId) return null;

  const db = require('./database');
  const dbInstance = db.getDatabase();

  try {
    // Query customers table with tenant_id filter
    const customer = dbInstance.prepare(`
      SELECT * FROM customers
      WHERE phone = ? AND tenant_id = ?
      LIMIT 1
    `).get(phone, tenantId);

    if (!customer) return null;

    // Get order history for this customer + tenant
    const orders = dbInstance.prepare(`
      SELECT * FROM orders
      WHERE phone = ? AND tenant_id = ?
      ORDER BY created_at DESC
      LIMIT 10
    `).all(phone, tenantId);

    return {
      ...customer,
      orders: orders || []
    };
  } catch (err) {
    console.error('[Customers] Tenant-aware lookup failed:', err.message);
    return null;
  }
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

/**
 * Check if customer is returning client for a tenant
 * @param {string} phone - Phone number
 * @param {number} tenantId - Tenant ID
 * @returns {boolean} - True if returning client
 */
function isReturningClient(phone, tenantId) {
  const customer = findCustomerByPhoneAndTenant(phone, tenantId);
  return customer !== null;
}

module.exports = {
  rememberCustomer,
  findCustomerByPhone,
  findCustomerByPhoneAndTenant,
  isReturningClient,
  maybeReturningGreeting
};
