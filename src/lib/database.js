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

  CREATE TABLE IF NOT EXISTS menu_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    price_cents INTEGER NOT NULL,
    category TEXT,
    description TEXT,
    aliases TEXT,
    required_choices TEXT,
    optional_modifiers TEXT,
    incompatible_with TEXT,
    available INTEGER DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS menu_modifiers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    price_cents INTEGER DEFAULT 0,
    category TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_orders_phone ON orders(phone);
  CREATE INDEX IF NOT EXISTS idx_orders_finishedAt ON orders(finishedAt);
  CREATE INDEX IF NOT EXISTS idx_failed_orders_retryCount ON failed_orders(retryCount);
  CREATE INDEX IF NOT EXISTS idx_menu_items_category ON menu_items(category);
  CREATE INDEX IF NOT EXISTS idx_menu_items_available ON menu_items(available);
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
  `),

  // Menu item statements
  insertMenuItem: db.prepare(`
    INSERT INTO menu_items (name, price_cents, category, description, aliases, required_choices, optional_modifiers, incompatible_with, available, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `),

  updateMenuItem: db.prepare(`
    UPDATE menu_items
    SET name = ?, price_cents = ?, category = ?, description = ?, aliases = ?, required_choices = ?, optional_modifiers = ?, incompatible_with = ?, available = ?, updated_at = ?
    WHERE id = ?
  `),

  deleteMenuItem: db.prepare(`
    DELETE FROM menu_items WHERE id = ?
  `),

  getMenuItem: db.prepare(`
    SELECT * FROM menu_items WHERE id = ?
  `),

  getAllMenuItems: db.prepare(`
    SELECT * FROM menu_items ORDER BY category, name
  `),

  getAvailableMenuItems: db.prepare(`
    SELECT * FROM menu_items WHERE available = 1 ORDER BY category, name
  `),

  // Menu modifier statements
  insertModifier: db.prepare(`
    INSERT INTO menu_modifiers (name, price_cents, category, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?)
  `),

  getAllModifiers: db.prepare(`
    SELECT * FROM menu_modifiers ORDER BY category, name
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
 * Save a menu item
 * @param {Object} params
 * @param {string} params.name - Item name
 * @param {number} params.price_cents - Price in cents
 * @param {string} params.category - Category
 * @param {string} params.description - Description
 * @param {Array<string>} params.aliases - Alternative names
 * @param {Array<string>} params.required_choices - Required modifier categories
 * @param {Array<Object>} params.optional_modifiers - Optional modifiers
 * @param {Array<string>} params.incompatible_with - Incompatible items
 * @returns {number} Inserted item ID
 */
function saveMenuItem({ name, price_cents, category = null, description = null, aliases = [], required_choices = [], optional_modifiers = [], incompatible_with = [] }) {
  const now = Date.now();
  const result = stmts.insertMenuItem.run(
    name,
    price_cents,
    category,
    description,
    JSON.stringify(aliases),
    JSON.stringify(required_choices),
    JSON.stringify(optional_modifiers),
    JSON.stringify(incompatible_with),
    1,
    now,
    now
  );
  return result.lastInsertRowid;
}

/**
 * Update a menu item
 * @param {number} id - Item ID
 * @param {Object} params - Same as saveMenuItem
 */
function updateMenuItem(id, { name, price_cents, category = null, description = null, aliases = [], required_choices = [], optional_modifiers = [], incompatible_with = [], available = 1 }) {
  const now = Date.now();
  stmts.updateMenuItem.run(
    name,
    price_cents,
    category,
    description,
    JSON.stringify(aliases),
    JSON.stringify(required_choices),
    JSON.stringify(optional_modifiers),
    JSON.stringify(incompatible_with),
    available,
    now,
    id
  );
}

/**
 * Delete a menu item
 * @param {number} id - Item ID
 */
function deleteMenuItem(id) {
  stmts.deleteMenuItem.run(id);
}

/**
 * Get a single menu item
 * @param {number} id - Item ID
 * @returns {Object|null} Menu item or null
 */
function getMenuItem(id) {
  const item = stmts.getMenuItem.get(id);
  return item ? parseMenuItem(item) : null;
}

/**
 * Get all menu items
 * @param {boolean} availableOnly - Only return available items
 * @returns {Array<Object>} Menu items
 */
function getAllMenuItems(availableOnly = false) {
  const items = availableOnly ? stmts.getAvailableMenuItems.all() : stmts.getAllMenuItems.all();
  return items.map(parseMenuItem);
}

/**
 * Parse menu item row from database
 * @param {Object} row - Database row
 * @returns {Object} Parsed menu item
 */
function parseMenuItem(row) {
  return {
    id: row.id,
    name: row.name,
    price_cents: row.price_cents,
    category: row.category,
    description: row.description,
    aliases: JSON.parse(row.aliases || '[]'),
    required_choices: JSON.parse(row.required_choices || '[]'),
    optional_modifiers: JSON.parse(row.optional_modifiers || '[]'),
    incompatible_with: JSON.parse(row.incompatible_with || '[]'),
    available: Boolean(row.available),
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

/**
 * Save a modifier
 * @param {Object} params
 * @param {string} params.name - Modifier name
 * @param {number} params.price_cents - Additional price in cents
 * @param {string} params.category - Modifier category
 * @returns {number} Inserted modifier ID
 */
function saveModifier({ name, price_cents = 0, category = null }) {
  const now = Date.now();
  const result = stmts.insertModifier.run(name, price_cents, category, now, now);
  return result.lastInsertRowid;
}

/**
 * Get all modifiers
 * @returns {Array<Object>} Modifiers
 */
function getAllModifiers() {
  return stmts.getAllModifiers.all();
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
  saveMenuItem,
  updateMenuItem,
  deleteMenuItem,
  getMenuItem,
  getAllMenuItems,
  saveModifier,
  getAllModifiers,
  close
};
