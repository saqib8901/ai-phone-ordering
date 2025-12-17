// src/lib/database.js
const Database = require('better-sqlite3');
const path = require('path');

const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../data/customers.db');
const dbDir = path.dirname(dbPath);
const fs = require('fs');

// Ensure data directory exists
if (!fs.existsSync(dbDir)) {
  fs.mkdirSync(dbDir, { recursive: true });
}

const db = new Database(dbPath);

// Enable WAL mode for better concurrent access
db.pragma('journal_mode = WAL');

// Create tables
db.exec(`
  CREATE TABLE IF NOT EXISTS customers (
    phone TEXT PRIMARY KEY,
    name TEXT,
    langKey TEXT DEFAULT 'en',
    createdAt INTEGER NOT NULL,
    updatedAt INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    phone TEXT NOT NULL,
    orderData TEXT NOT NULL,
    totalCents INTEGER,
    finishedAt INTEGER NOT NULL,
    FOREIGN KEY(phone) REFERENCES customers(phone)
  );

  CREATE TABLE IF NOT EXISTS failed_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    callSid TEXT NOT NULL,
    orderData TEXT NOT NULL,
    error TEXT,
    createdAt INTEGER NOT NULL,
    retryCount INTEGER DEFAULT 0,
    lastRetryAt INTEGER
  );

  CREATE INDEX IF NOT EXISTS idx_orders_phone ON orders(phone);
  CREATE INDEX IF NOT EXISTS idx_orders_finishedAt ON orders(finishedAt);
  CREATE INDEX IF NOT EXISTS idx_failed_orders_retryCount ON failed_orders(retryCount);
`);

// Prepared statements
const stmts = {
  upsertCustomer: db.prepare(`
    INSERT INTO customers (phone, name, langKey, createdAt, updatedAt)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(phone) DO UPDATE SET
      name = COALESCE(excluded.name, customers.name),
      langKey = COALESCE(excluded.langKey, customers.langKey),
      updatedAt = excluded.updatedAt
  `),

  insertOrder: db.prepare(`
    INSERT INTO orders (phone, orderData, totalCents, finishedAt)
    VALUES (?, ?, ?, ?)
  `),

  getCustomer: db.prepare(`
    SELECT * FROM customers WHERE phone = ?
  `),

  getCustomerOrders: db.prepare(`
    SELECT * FROM orders WHERE phone = ? ORDER BY finishedAt DESC
  `),

  getAllCustomers: db.prepare(`
    SELECT
      c.*,
      COUNT(o.id) as totalOrders,
      MAX(o.finishedAt) as lastOrderAt
    FROM customers c
    LEFT JOIN orders o ON c.phone = o.phone
    GROUP BY c.phone
    ORDER BY c.updatedAt DESC
  `),

  insertFailedOrder: db.prepare(`
    INSERT INTO failed_orders (callSid, orderData, error, createdAt)
    VALUES (?, ?, ?, ?)
  `),

  getFailedOrders: db.prepare(`
    SELECT * FROM failed_orders
    WHERE retryCount < 3
    ORDER BY createdAt ASC
    LIMIT 10
  `),

  updateFailedOrderRetry: db.prepare(`
    UPDATE failed_orders
    SET retryCount = retryCount + 1, lastRetryAt = ?
    WHERE id = ?
  `),

  deleteFailedOrder: db.prepare(`
    DELETE FROM failed_orders WHERE id = ?
  `)
};

/**
 * Save or update a customer profile
 * @param {Object} params
 * @param {string} params.phone - Customer phone
 * @param {string|null} params.name - Customer name
 * @param {string} params.langKey - Language preference
 */
function saveCustomer({ phone, name, langKey }) {
  const now = Date.now();
  stmts.upsertCustomer.run(phone, name, langKey, now, now);
}

/**
 * Save an order to the database
 * @param {Object} params
 * @param {string} params.phone - Customer phone
 * @param {Object} params.order - Order object
 * @param {number} params.totalCents - Total in cents
 */
function saveOrder({ phone, order, totalCents }) {
  const orderData = JSON.stringify(order);
  const finishedAt = Date.now();
  stmts.insertOrder.run(phone, orderData, totalCents, finishedAt);
}

/**
 * Get customer profile by phone
 * @param {string} phone - Phone number
 * @returns {Object|null} Customer profile or null
 */
function getCustomer(phone) {
  return stmts.getCustomer.get(phone) || null;
}

/**
 * Get customer with order history
 * @param {string} phone - Phone number
 * @returns {Object|null} Customer with orders or null
 */
function getCustomerWithOrders(phone) {
  const customer = getCustomer(phone);
  if (!customer) return null;

  const orders = stmts.getCustomerOrders.all(phone).map(row => ({
    ...JSON.parse(row.orderData),
    totalCents: row.totalCents,
    totalFormatted: row.totalCents ? `$${(row.totalCents / 100).toFixed(2)}` : null,
    finishedAt: row.finishedAt
  }));

  return {
    phone: customer.phone,
    name: customer.name,
    langKey: customer.langKey,
    orders,
    createdAt: customer.createdAt,
    updatedAt: customer.updatedAt
  };
}

/**
 * Get all customers with summary stats
 * @returns {Array<Object>} List of customers
 */
function getAllCustomers() {
  return stmts.getAllCustomers.all();
}

/**
 * Save a failed order for later retry
 * @param {Object} params
 * @param {string} params.callSid - Twilio call SID
 * @param {Object} params.order - Order object
 * @param {string} params.error - Error message
 */
function saveFailedOrder({ callSid, order, error }) {
  const orderData = JSON.stringify(order);
  const createdAt = Date.now();
  stmts.insertFailedOrder.run(callSid, orderData, error, createdAt);
  console.log(`Saved failed order to retry queue: ${callSid}`);
}

/**
 * Get failed orders that need retry
 * @returns {Array<Object>} Failed orders
 */
function getFailedOrdersForRetry() {
  return stmts.getFailedOrders.all().map(row => ({
    id: row.id,
    callSid: row.callSid,
    order: JSON.parse(row.orderData),
    error: row.error,
    retryCount: row.retryCount,
    createdAt: row.createdAt
  }));
}

/**
 * Mark a failed order as retried
 * @param {number} id - Failed order ID
 */
function markFailedOrderRetried(id) {
  stmts.updateFailedOrderRetry.run(Date.now(), id);
}

/**
 * Delete a failed order (after successful retry)
 * @param {number} id - Failed order ID
 */
function deleteFailedOrder(id) {
  stmts.deleteFailedOrder.run(id);
}

/**
 * Close the database connection
 */
function close() {
  db.close();
}

module.exports = {
  db,
  saveCustomer,
  saveOrder,
  getCustomer,
  getCustomerWithOrders,
  getAllCustomers,
  saveFailedOrder,
  getFailedOrdersForRetry,
  markFailedOrderRetried,
  deleteFailedOrder,
  close
};
