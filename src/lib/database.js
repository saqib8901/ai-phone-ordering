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
    tenant_id INTEGER DEFAULT 1,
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
    tenant_id INTEGER DEFAULT 1,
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

  CREATE TABLE IF NOT EXISTS call_logs (
    call_sid TEXT PRIMARY KEY,
    customer_phone TEXT,
    duration_seconds INTEGER,
    transcript TEXT,
    extracted_order TEXT,
    validation_errors TEXT,
    confidence_score REAL,
    final_status TEXT,
    stt_confidence REAL,
    clarification_count INTEGER DEFAULT 0,
    confusion_count INTEGER DEFAULT 0,
    state_history TEXT,
    escalated INTEGER DEFAULT 0,
    escalation_reason TEXT,
    is_test_call INTEGER DEFAULT 0,
    agent_template_used TEXT,
    tenant_id INTEGER DEFAULT 1,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_orders_phone ON orders(phone);
  CREATE INDEX IF NOT EXISTS idx_orders_finishedAt ON orders(finishedAt);
  CREATE INDEX IF NOT EXISTS idx_orders_tenant ON orders(tenant_id);
  CREATE INDEX IF NOT EXISTS idx_failed_orders_retryCount ON failed_orders(retryCount);
  CREATE INDEX IF NOT EXISTS idx_menu_items_category ON menu_items(category);
  CREATE INDEX IF NOT EXISTS idx_menu_items_available ON menu_items(available);
  CREATE INDEX IF NOT EXISTS idx_menu_items_tenant ON menu_items(tenant_id);
  CREATE INDEX IF NOT EXISTS idx_call_logs_status ON call_logs(final_status);
  CREATE INDEX IF NOT EXISTS idx_call_logs_confidence ON call_logs(confidence_score);
  CREATE INDEX IF NOT EXISTS idx_call_logs_created ON call_logs(created_at);
  CREATE INDEX IF NOT EXISTS idx_call_logs_test ON call_logs(is_test_call);
  CREATE INDEX IF NOT EXISTS idx_call_logs_tenant ON call_logs(tenant_id);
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
  `),

  // Call log statements
  insertCallLog: db.prepare(`
    INSERT OR IGNORE INTO call_logs (call_sid, customer_phone, duration_seconds, transcript, extracted_order, validation_errors, confidence_score, final_status, stt_confidence, clarification_count, confusion_count, state_history, escalated, escalation_reason, tenant_id, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `),

  updateCallLog: db.prepare(`
    UPDATE call_logs
    SET customer_phone = ?, duration_seconds = ?, transcript = ?, extracted_order = ?, validation_errors = ?, confidence_score = ?, final_status = ?, stt_confidence = ?, clarification_count = ?, confusion_count = ?, state_history = ?, escalated = ?, escalation_reason = ?, is_test_call = ?, agent_template_used = ?, updated_at = ?
    WHERE call_sid = ?
  `),

  getCallLog: db.prepare(`
    SELECT * FROM call_logs WHERE call_sid = ?
  `),

  getAllCallLogs: db.prepare(`
    SELECT * FROM call_logs ORDER BY created_at DESC LIMIT 1000
  `),

  getCallLogsByStatus: db.prepare(`
    SELECT * FROM call_logs WHERE final_status = ? ORDER BY created_at DESC LIMIT 500
  `),

  getCallLogsByConfidence: db.prepare(`
    SELECT * FROM call_logs WHERE confidence_score < ? ORDER BY created_at DESC LIMIT 500
  `),

  getFailedCallLogs: db.prepare(`
    SELECT * FROM call_logs WHERE final_status IN ('failed', 'error') ORDER BY created_at DESC LIMIT 500
  `),

  getEscalatedCallLogs: db.prepare(`
    SELECT * FROM call_logs WHERE escalated = 1 ORDER BY created_at DESC LIMIT 500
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
 * Save a call log
 * @param {Object} params
 * @param {string} params.callSid - Twilio call SID
 * @param {string} params.customerPhone - Customer phone number
 * @param {number} params.durationSeconds - Call duration in seconds
 * @param {string} params.transcript - Full conversation transcript
 * @param {Object} params.extractedOrder - Extracted order object
 * @param {Array<string>} params.validationErrors - Validation errors
 * @param {number} params.confidenceScore - Overall confidence score (0-1)
 * @param {string} params.finalStatus - Final call status (completed, failed, escalated, etc.)
 * @param {number} params.sttConfidence - Speech-to-text confidence
 * @param {number} params.clarificationCount - Number of clarification attempts
 * @param {number} params.confusionCount - Number of confusion incidents
 * @param {Array<Object>} params.stateHistory - State transition history
 * @param {boolean} params.escalated - Whether call was escalated
 * @param {string} params.escalationReason - Reason for escalation
 */
function saveCallLog({
  callSid,
  customerPhone = null,
  durationSeconds = 0,
  transcript = '',
  extractedOrder = null,
  validationErrors = [],
  confidenceScore = 1.0,
  finalStatus = 'in_progress',
  sttConfidence = 1.0,
  clarificationCount = 0,
  confusionCount = 0,
  stateHistory = [],
  escalated = false,
  escalationReason = null,
  tenant_id = 1
}) {
  const now = Date.now();
  stmts.insertCallLog.run(
    callSid,
    customerPhone,
    durationSeconds,
    transcript,
    extractedOrder ? JSON.stringify(extractedOrder) : null,
    JSON.stringify(validationErrors),
    confidenceScore,
    finalStatus,
    sttConfidence,
    clarificationCount,
    confusionCount,
    JSON.stringify(stateHistory),
    escalated ? 1 : 0,
    escalationReason,
    tenant_id,
    now,
    now
  );
}

/**
 * Update an existing call log
 * @param {string} callSid - Twilio call SID
 * @param {Object} params - Same as saveCallLog
 */
function updateCallLog(callSid, {
  customerPhone = null,
  durationSeconds = 0,
  transcript = '',
  extractedOrder = null,
  validationErrors = [],
  confidenceScore = 1.0,
  finalStatus = 'in_progress',
  sttConfidence = 1.0,
  clarificationCount = 0,
  confusionCount = 0,
  stateHistory = [],
  escalated = false,
  escalationReason = null,
  is_test_call = 0,  // NEW
  agent_template_used = null  // NEW
}) {
  const now = Date.now();
  stmts.updateCallLog.run(
    customerPhone,
    durationSeconds,
    transcript,
    extractedOrder ? JSON.stringify(extractedOrder) : null,
    JSON.stringify(validationErrors),
    confidenceScore,
    finalStatus,
    sttConfidence,
    clarificationCount,
    confusionCount,
    JSON.stringify(stateHistory),
    escalated ? 1 : 0,
    escalationReason,
    is_test_call,  // NEW
    agent_template_used,  // NEW
    now,
    callSid
  );
}

/**
 * Get a single call log
 * @param {string} callSid - Twilio call SID
 * @returns {Object|null} Call log or null
 */
function getCallLog(callSid) {
  const log = stmts.getCallLog.get(callSid);
  return log ? parseCallLog(log) : null;
}

/**
 * Get all call logs (most recent 100)
 * @returns {Array<Object>} Call logs
 */
function getAllCallLogs() {
  return stmts.getAllCallLogs.all().map(parseCallLog);
}

/**
 * Get call logs by status
 * @param {string} status - Status filter (completed, failed, escalated, etc.)
 * @returns {Array<Object>} Call logs
 */
function getCallLogsByStatus(status) {
  return stmts.getCallLogsByStatus.all(status).map(parseCallLog);
}

/**
 * Get low confidence call logs
 * @param {number} threshold - Confidence threshold (default 0.5)
 * @returns {Array<Object>} Call logs
 */
function getLowConfidenceCallLogs(threshold = 0.5) {
  return stmts.getCallLogsByConfidence.all(threshold).map(parseCallLog);
}

/**
 * Get failed call logs
 * @returns {Array<Object>} Call logs
 */
function getFailedCallLogs() {
  return stmts.getFailedCallLogs.all().map(parseCallLog);
}

/**
 * Get escalated call logs
 * @returns {Array<Object>} Call logs
 */
function getEscalatedCallLogs() {
  return stmts.getEscalatedCallLogs.all().map(parseCallLog);
}

/**
 * Parse call log row from database
 * @param {Object} row - Database row
 * @returns {Object} Parsed call log
 */
function parseCallLog(row) {
  return {
    callSid: row.call_sid,
    customerPhone: row.customer_phone,
    durationSeconds: row.duration_seconds,
    transcript: row.transcript,
    extractedOrder: row.extracted_order ? JSON.parse(row.extracted_order) : null,
    validationErrors: JSON.parse(row.validation_errors || '[]'),
    confidenceScore: row.confidence_score,
    finalStatus: row.final_status,
    sttConfidence: row.stt_confidence,
    clarificationCount: row.clarification_count,
    confusionCount: row.confusion_count,
    stateHistory: JSON.parse(row.state_history || '[]'),
    escalated: Boolean(row.escalated),
    escalationReason: row.escalation_reason,
    tenantId: row.tenant_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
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
  saveCallLog,
  updateCallLog,
  getCallLog,
  getAllCallLogs,
  getCallLogsByStatus,
  getLowConfidenceCallLogs,
  getFailedCallLogs,
  getEscalatedCallLogs,
  close
};
