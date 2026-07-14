// src/lib/database-multitenant.js
const Database = require('better-sqlite3');
const path = require('path');
const bcrypt = require('bcrypt');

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

// Create multi-tenant tables
db.exec(`
  -- Tenants table
  CREATE TABLE IF NOT EXISTS tenants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    business_name TEXT NOT NULL,
    business_type TEXT DEFAULT 'restaurant',
    phone_number TEXT,
    email TEXT,
    status TEXT DEFAULT 'active',
    twilio_phone_number TEXT UNIQUE,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  -- Users table (for authentication)
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id INTEGER,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'user',
    status TEXT DEFAULT 'active',
    last_login INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
  );

  -- Tenant settings
  CREATE TABLE IF NOT EXISTS tenant_settings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id INTEGER NOT NULL UNIQUE,
    language TEXT DEFAULT 'en',
    business_hours TEXT,
    escalation_phone TEXT,
    enable_auto_escalation INTEGER DEFAULT 1,
    max_confusion_count INTEGER DEFAULT 3,
    max_clarification_count INTEGER DEFAULT 4,
    min_confidence_threshold REAL DEFAULT 0.4,
    openai_api_key TEXT,
    elevenlabs_api_key TEXT,
    settings_json TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
  );

  -- Activity log
  CREATE TABLE IF NOT EXISTS activity_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id INTEGER,
    user_id INTEGER,
    action TEXT NOT NULL,
    resource_type TEXT,
    resource_id INTEGER,
    details TEXT,
    ip_address TEXT,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
  );

  -- Appointment requests (for dental practices)
  CREATE TABLE IF NOT EXISTS appointment_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tenant_id INTEGER NOT NULL,
    call_sid TEXT,
    patient_name TEXT NOT NULL,
    patient_phone TEXT NOT NULL,
    service_type TEXT NOT NULL,
    preferred_date TEXT,
    preferred_time TEXT,
    is_emergency INTEGER DEFAULT 0,
    is_new_patient INTEGER DEFAULT 1,
    additional_notes TEXT,
    status TEXT DEFAULT 'pending',
    email_sent INTEGER DEFAULT 0,
    email_sent_at INTEGER,
    created_at INTEGER NOT NULL,
    FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
    FOREIGN KEY (call_sid) REFERENCES call_logs(call_sid) ON DELETE SET NULL
  );

  CREATE TABLE IF NOT EXISTS call_recordings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    call_sid TEXT UNIQUE NOT NULL,
    recording_sid TEXT NOT NULL,
    recording_url TEXT,
    duration INTEGER,
    status TEXT,
    tenant_id INTEGER,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
  CREATE INDEX IF NOT EXISTS idx_users_tenant ON users(tenant_id);
  CREATE INDEX IF NOT EXISTS idx_activity_tenant ON activity_log(tenant_id);
  CREATE INDEX IF NOT EXISTS idx_activity_user ON activity_log(user_id);
  CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_log(created_at);
  CREATE INDEX IF NOT EXISTS idx_appointment_requests_tenant ON appointment_requests(tenant_id);
  CREATE INDEX IF NOT EXISTS idx_appointment_requests_status ON appointment_requests(status);
  CREATE INDEX IF NOT EXISTS idx_appointment_requests_created ON appointment_requests(created_at);
  CREATE INDEX IF NOT EXISTS idx_call_recordings_call_sid ON call_recordings(call_sid);
  CREATE INDEX IF NOT EXISTS idx_call_recordings_tenant ON call_recordings(tenant_id);
`);

// Add tenant_id column to existing tables (migration)
function addTenantIdColumns() {
  const tables = ['menu_items', 'call_logs', 'orders'];

  tables.forEach(table => {
    try {
      // Check if column exists
      const columns = db.pragma(`table_info(${table})`);
      const hasTenantId = columns.some(col => col.name === 'tenant_id');

      if (!hasTenantId) {
        console.log(`[Migration] Adding tenant_id to ${table}`);
        db.exec(`ALTER TABLE ${table} ADD COLUMN tenant_id INTEGER DEFAULT 1`);
        db.exec(`CREATE INDEX IF NOT EXISTS idx_${table}_tenant ON ${table}(tenant_id)`);
      }
    } catch (err) {
      console.error(`[Migration] Error adding tenant_id to ${table}:`, err.message);
    }
  });
}

// Run migration
addTenantIdColumns();

// Prepared statements for multi-tenant operations

const stmts = {
  // ============================================
  // TENANT OPERATIONS
  // ============================================

  insertTenant: db.prepare(`
    INSERT INTO tenants (business_name, business_type, phone_number, email, status, twilio_phone_number, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `),

  updateTenant: db.prepare(`
    UPDATE tenants
    SET business_name = ?, business_type = ?, phone_number = ?, email = ?, status = ?, twilio_phone_number = ?, updated_at = ?
    WHERE id = ?
  `),

  getTenant: db.prepare(`
    SELECT * FROM tenants WHERE id = ?
  `),

  getTenantByPhone: db.prepare(`
    SELECT * FROM tenants WHERE twilio_phone_number = ?
  `),

  getAllTenants: db.prepare(`
    SELECT * FROM tenants ORDER BY created_at DESC
  `),

  deleteTenant: db.prepare(`
    DELETE FROM tenants WHERE id = ?
  `),

  // ============================================
  // USER OPERATIONS
  // ============================================

  insertUser: db.prepare(`
    INSERT INTO users (tenant_id, email, password_hash, full_name, role, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `),

  updateUser: db.prepare(`
    UPDATE users
    SET full_name = ?, role = ?, status = ?, updated_at = ?
    WHERE id = ?
  `),

  updateUserPassword: db.prepare(`
    UPDATE users
    SET password_hash = ?, updated_at = ?
    WHERE id = ?
  `),

  updateUserLastLogin: db.prepare(`
    UPDATE users
    SET last_login = ?
    WHERE id = ?
  `),

  getUserById: db.prepare(`
    SELECT * FROM users WHERE id = ?
  `),

  getUserByEmail: db.prepare(`
    SELECT * FROM users WHERE email = ?
  `),

  getUsersByTenant: db.prepare(`
    SELECT * FROM users WHERE tenant_id = ? ORDER BY created_at DESC
  `),

  getAllUsers: db.prepare(`
    SELECT u.*, t.business_name as tenant_name
    FROM users u
    LEFT JOIN tenants t ON u.tenant_id = t.id
    ORDER BY u.created_at DESC
  `),

  deleteUser: db.prepare(`
    DELETE FROM users WHERE id = ?
  `),

  // ============================================
  // TENANT SETTINGS
  // ============================================

  insertTenantSettings: db.prepare(`
    INSERT INTO tenant_settings (tenant_id, language, business_hours, escalation_phone, enable_auto_escalation, max_confusion_count, max_clarification_count, min_confidence_threshold, openai_api_key, elevenlabs_api_key, settings_json, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `),

  updateTenantSettings: db.prepare(`
    UPDATE tenant_settings
    SET language = ?, business_hours = ?, escalation_phone = ?, enable_auto_escalation = ?, max_confusion_count = ?, max_clarification_count = ?, min_confidence_threshold = ?, openai_api_key = ?, elevenlabs_api_key = ?, settings_json = ?, n8n_webhook_url = ?, n8n_webhook_enabled = ?, use_custom_twilio = ?, twilio_account_sid = ?, twilio_auth_token = ?, updated_at = ?
    WHERE tenant_id = ?
  `),

  getTenantSettings: db.prepare(`
    SELECT * FROM tenant_settings WHERE tenant_id = ?
  `),

  // ============================================
  // ACTIVITY LOG
  // ============================================

  insertActivity: db.prepare(`
    INSERT INTO activity_log (tenant_id, user_id, action, resource_type, resource_id, details, ip_address, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `),

  getActivityByTenant: db.prepare(`
    SELECT a.*, u.email as user_email, u.full_name as user_name
    FROM activity_log a
    LEFT JOIN users u ON a.user_id = u.id
    WHERE a.tenant_id = ?
    ORDER BY a.created_at DESC
    LIMIT 500
  `),

  getAllActivity: db.prepare(`
    SELECT a.*, u.email as user_email, u.full_name as user_name, t.business_name as tenant_name
    FROM activity_log a
    LEFT JOIN users u ON a.user_id = u.id
    LEFT JOIN tenants t ON a.tenant_id = t.id
    ORDER BY a.created_at DESC
    LIMIT 500
  `)
};

// ============================================
// TENANT FUNCTIONS
// ============================================

/**
 * Create a new tenant
 * @param {Object} params
 * @param {string} params.businessName - Business name
 * @param {string} params.businessType - Business type (restaurant, hvac, etc.)
 * @param {string} params.phoneNumber - Contact phone
 * @param {string} params.email - Contact email
 * @param {string} params.twilioPhoneNumber - Assigned Twilio number
 * @returns {number} Tenant ID
 */
function createTenant({ businessName, businessType = 'restaurant', phoneNumber, email, twilioPhoneNumber }) {
  const now = Date.now();
  const result = stmts.insertTenant.run(
    businessName,
    businessType,
    phoneNumber,
    email,
    'active',
    twilioPhoneNumber,
    now,
    now
  );

  const tenantId = result.lastInsertRowid;

  // Create default settings for tenant
  createTenantSettings({ tenantId });

  logActivity({
    tenantId,
    action: 'tenant_created',
    resourceType: 'tenant',
    resourceId: tenantId,
    details: JSON.stringify({ businessName, businessType })
  });

  return tenantId;
}

/**
 * Update tenant
 * @param {number} id - Tenant ID
 * @param {Object} params - Update params
 */
function updateTenant(id, { businessName, businessType, phoneNumber, email, status, twilioPhoneNumber }) {
  const now = Date.now();
  stmts.updateTenant.run(
    businessName,
    businessType,
    phoneNumber,
    email,
    status,
    twilioPhoneNumber,
    now,
    id
  );

  logActivity({
    tenantId: id,
    action: 'tenant_updated',
    resourceType: 'tenant',
    resourceId: id
  });
}

/**
 * Get tenant by ID
 * @param {number} id - Tenant ID
 * @returns {Object|null} Tenant or null
 */
function getTenant(id) {
  return stmts.getTenant.get(id) || null;
}

/**
 * Get tenant by Twilio phone number
 * @param {string} phoneNumber - Twilio phone number
 * @returns {Object|null} Tenant or null
 */
function getTenantByPhone(phoneNumber) {
  return stmts.getTenantByPhone.get(phoneNumber) || null;
}

/**
 * Get all tenants
 * @returns {Array<Object>} Tenants
 */
function getAllTenants() {
  return stmts.getAllTenants.all();
}

/**
 * Delete tenant
 * @param {number} id - Tenant ID
 */
function deleteTenant(id) {
  stmts.deleteTenant.run(id);

  logActivity({
    tenantId: id,
    action: 'tenant_deleted',
    resourceType: 'tenant',
    resourceId: id
  });
}

// ============================================
// USER FUNCTIONS
// ============================================

/**
 * Create a new user
 * @param {Object} params
 * @param {number|null} params.tenantId - Tenant ID (null for admin)
 * @param {string} params.email - User email
 * @param {string} params.password - Plain password (will be hashed)
 * @param {string} params.fullName - Full name
 * @param {string} params.role - Role (admin, user)
 * @returns {number} User ID
 */
async function createUser({ tenantId = null, email, password, fullName, role = 'user' }) {
  const now = Date.now();
  const passwordHash = await bcrypt.hash(password, 10);

  const result = stmts.insertUser.run(
    tenantId,
    email.toLowerCase(),
    passwordHash,
    fullName,
    role,
    'active',
    now,
    now
  );

  const userId = result.lastInsertRowid;

  logActivity({
    tenantId,
    userId,
    action: 'user_created',
    resourceType: 'user',
    resourceId: userId,
    details: JSON.stringify({ email, role })
  });

  return userId;
}

/**
 * Verify user credentials
 * @param {string} email - User email
 * @param {string} password - Plain password
 * @returns {Object|null} User object or null if invalid
 */
async function verifyUser(email, password) {
  const user = stmts.getUserByEmail.get(email.toLowerCase());

  if (!user || user.status !== 'active') {
    return null;
  }

  const validPassword = await bcrypt.compare(password, user.password_hash);

  if (!validPassword) {
    return null;
  }

  // Update last login
  stmts.updateUserLastLogin.run(Date.now(), user.id);

  // Don't return password hash
  const { password_hash, ...userWithoutPassword } = user;

  return userWithoutPassword;
}

/**
 * Get user by ID
 * @param {number} id - User ID
 * @returns {Object|null} User or null
 */
function getUserById(id) {
  const user = stmts.getUserById.get(id);
  if (!user) return null;

  const { password_hash, ...userWithoutPassword } = user;
  return userWithoutPassword;
}

/**
 * Get user by email
 * @param {string} email - User email
 * @returns {Object|null} User or null
 */
function getUserByEmail(email) {
  const user = stmts.getUserByEmail.get(email.toLowerCase());
  if (!user) return null;

  const { password_hash, ...userWithoutPassword } = user;
  return userWithoutPassword;
}

/**
 * Get all users for a tenant
 * @param {number} tenantId - Tenant ID
 * @returns {Array<Object>} Users
 */
function getUsersByTenant(tenantId) {
  return stmts.getUsersByTenant.all(tenantId).map(user => {
    const { password_hash, ...userWithoutPassword } = user;
    return userWithoutPassword;
  });
}

/**
 * Get all users (admin only)
 * @returns {Array<Object>} Users
 */
function getAllUsers() {
  return stmts.getAllUsers.all().map(user => {
    const { password_hash, ...userWithoutPassword } = user;
    return userWithoutPassword;
  });
}

// ============================================
// TENANT SETTINGS FUNCTIONS
// ============================================

/**
 * Create tenant settings
 * @param {Object} params
 * @param {number} params.tenantId - Tenant ID
 * @param {Object} params.settings - Settings object
 */
function createTenantSettings({ tenantId, ...settings }) {
  const now = Date.now();
  const defaults = {
    language: 'en',
    businessHours: null,
    escalationPhone: null,
    enableAutoEscalation: 1,
    maxConfusionCount: 3,
    maxClarificationCount: 4,
    minConfidenceThreshold: 0.4,
    openaiApiKey: null,
    elevenlabsApiKey: null,
    settingsJson: null
  };

  const merged = { ...defaults, ...settings };

  stmts.insertTenantSettings.run(
    tenantId,
    merged.language,
    merged.businessHours,
    merged.escalationPhone,
    merged.enableAutoEscalation,
    merged.maxConfusionCount,
    merged.maxClarificationCount,
    merged.minConfidenceThreshold,
    merged.openaiApiKey,
    merged.elevenlabsApiKey,
    merged.settingsJson,
    now,
    now
  );
}

/**
 * Get tenant settings
 * @param {number} tenantId - Tenant ID
 * @returns {Object|null} Settings or null
 */
function getTenantSettings(tenantId) {
  return stmts.getTenantSettings.get(tenantId) || null;
}

/**
 * Update tenant settings
 * @param {number} tenantId - Tenant ID
 * @param {Object} settings - Settings to update
 */
function updateTenantSettings(tenantId, settings) {
  let current = getTenantSettings(tenantId);

  // Ensure settings row exists before updating (handles tenants created before settings were tracked)
  if (!current) {
    createTenantSettings({ tenantId });
    current = getTenantSettings(tenantId);
  }

  const merged = { ...current, ...settings };
  const now = Date.now();

  stmts.updateTenantSettings.run(
    merged.language,
    merged.business_hours,
    merged.escalation_phone,
    merged.enable_auto_escalation,
    merged.max_confusion_count,
    merged.max_clarification_count,
    merged.min_confidence_threshold,
    merged.openai_api_key,
    merged.elevenlabs_api_key,
    merged.settings_json,
    merged.n8n_webhook_url,
    merged.n8n_webhook_enabled,
    merged.use_custom_twilio,
    merged.twilio_account_sid,
    merged.twilio_auth_token,
    now,
    tenantId
  );

  logActivity({
    tenantId,
    action: 'settings_updated',
    resourceType: 'settings',
    resourceId: tenantId
  });
}

// ============================================
// ACTIVITY LOG FUNCTIONS
// ============================================

/**
 * Log an activity
 * @param {Object} params
 * @param {number} params.tenantId - Tenant ID
 * @param {number} params.userId - User ID
 * @param {string} params.action - Action name
 * @param {string} params.resourceType - Resource type
 * @param {number} params.resourceId - Resource ID
 * @param {string} params.details - JSON details
 * @param {string} params.ipAddress - IP address
 */
function logActivity({ tenantId = null, userId = null, action, resourceType = null, resourceId = null, details = null, ipAddress = null }) {
  const now = Date.now();
  stmts.insertActivity.run(
    tenantId,
    userId,
    action,
    resourceType,
    resourceId,
    details,
    ipAddress,
    now
  );
}

/**
 * Get activity for a tenant
 * @param {number} tenantId - Tenant ID
 * @returns {Array<Object>} Activity logs
 */
function getActivityByTenant(tenantId) {
  return stmts.getActivityByTenant.all(tenantId);
}

/**
 * Get all activity (admin only)
 * @returns {Array<Object>} Activity logs
 */
function getAllActivity() {
  return stmts.getAllActivity.all();
}

// ============================================
// APPOINTMENT REQUEST FUNCTIONS (Dental)
// ============================================

/**
 * Create an appointment request
 * @param {Object} appointmentData - Appointment details
 * @returns {number} Appointment request ID
 */
function createAppointmentRequest(appointmentData) {
  const stmt = db.prepare(`
    INSERT INTO appointment_requests (
      tenant_id, call_sid, patient_name, patient_phone,
      service_type, preferred_date, preferred_time,
      is_emergency, is_new_patient, additional_notes,
      status, email_sent, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const result = stmt.run(
    appointmentData.tenantId,
    appointmentData.callSid || null,
    appointmentData.patientName,
    appointmentData.patientPhone,
    appointmentData.serviceType,
    appointmentData.preferredDate || null,
    appointmentData.preferredTime || null,
    appointmentData.isEmergency ? 1 : 0,
    appointmentData.isNewPatient ? 1 : 0,
    appointmentData.additionalNotes || null,
    'pending',
    0,
    Date.now()
  );

  logActivity({
    tenantId: appointmentData.tenantId,
    action: 'appointment_request_created',
    resourceType: 'appointment_request',
    resourceId: result.lastInsertRowid
  });

  return result.lastInsertRowid;
}

/**
 * Update appointment email sent status
 * @param {number} appointmentId - Appointment ID
 */
function updateAppointmentEmailSent(appointmentId) {
  const stmt = db.prepare(`
    UPDATE appointment_requests
    SET email_sent = 1, email_sent_at = ?
    WHERE id = ?
  `);
  stmt.run(Date.now(), appointmentId);
}

/**
 * Get appointment requests by tenant
 * @param {number} tenantId - Tenant ID
 * @returns {Array<Object>} Appointment requests
 */
function getAppointmentRequestsByTenant(tenantId) {
  const stmt = db.prepare(`
    SELECT * FROM appointment_requests
    WHERE tenant_id = ?
    ORDER BY created_at DESC
    LIMIT 100
  `);
  return stmt.all(tenantId);
}

/**
 * Get appointment request by ID
 * @param {number} id - Appointment request ID
 * @returns {Object|null} Appointment request or null
 */
function getAppointmentRequestById(id) {
  const stmt = db.prepare(`
    SELECT * FROM appointment_requests
    WHERE id = ?
  `);
  return stmt.get(id) || null;
}

/**
 * Update appointment request status
 * @param {number} id - Appointment request ID
 * @param {string} status - New status (pending, confirmed, cancelled)
 */
function updateAppointmentStatus(id, status) {
  const stmt = db.prepare(`
    UPDATE appointment_requests
    SET status = ?
    WHERE id = ?
  `);
  stmt.run(status, id);
}

module.exports = {
  db,
  // Tenant operations
  createTenant,
  updateTenant,
  getTenant,
  getTenantByPhone,
  getAllTenants,
  deleteTenant,
  // User operations
  createUser,
  verifyUser,
  getUserById,
  getUserByEmail,
  getUsersByTenant,
  getAllUsers,
  // Settings operations
  createTenantSettings,
  getTenantSettings,
  updateTenantSettings,
  // Activity log
  logActivity,
  getActivityByTenant,
  getAllActivity,
  // Appointment requests
  createAppointmentRequest,
  updateAppointmentEmailSent,
  getAppointmentRequestsByTenant,
  getAppointmentRequestById,
  updateAppointmentStatus,
  // Call logs (multi-tenant queries)
  getCallLogsByTenant: (tenantId) => {
    const stmt = db.prepare(`
      SELECT cl.*, cr.recording_url, cr.recording_sid
      FROM call_logs cl
      LEFT JOIN call_recordings cr ON cl.call_sid = cr.call_sid
      WHERE cl.tenant_id = ?
      ORDER BY cl.created_at DESC
      LIMIT 1000
    `);
    return stmt.all(tenantId).map(row => ({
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
      updatedAt: row.updated_at,
      isTestCall: Boolean(row.is_test_call),
      agentTemplateUsed: row.agent_template_used,
      recordingUrl: row.recording_url || null,
      recordingSid: row.recording_sid || null,
    }));
  },
  // Menu items (multi-tenant queries)
  getMenuItems: (tenantId) => {
    const stmt = db.prepare(`
      SELECT * FROM menu_items
      WHERE tenant_id = ?
      ORDER BY category, name
    `);
    const items = stmt.all(tenantId);
    return items.length > 0 ? items : []; // Return empty array if no items
  },

  getMenuItemForTenant: (id, tenantId) => {
    const stmt = db.prepare('SELECT * FROM menu_items WHERE id = ? AND tenant_id = ?');
    return stmt.get(id, tenantId) || null;
  },

  saveMenuItemForTenant: (tenantId, item) => {
    const now = Date.now();
    const stmt = db.prepare(`
      INSERT INTO menu_items (tenant_id, name, price_cents, category, description, aliases, required_choices, optional_modifiers, incompatible_with, available, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const result = stmt.run(
      tenantId,
      item.name,
      item.price_cents,
      item.category || null,
      item.description || null,
      JSON.stringify(item.aliases || []),
      JSON.stringify(item.required_choices || []),
      JSON.stringify(item.optional_modifiers || []),
      JSON.stringify(item.incompatible_with || []),
      item.available !== undefined ? (item.available ? 1 : 0) : 1,
      now,
      now
    );
    return result.lastInsertRowid;
  },

  updateMenuItemForTenant: (id, tenantId, item) => {
    const now = Date.now();
    const stmt = db.prepare(`
      UPDATE menu_items
      SET name = ?, price_cents = ?, category = ?, description = ?, aliases = ?, required_choices = ?, optional_modifiers = ?, incompatible_with = ?, available = ?, updated_at = ?
      WHERE id = ? AND tenant_id = ?
    `);
    return stmt.run(
      item.name,
      item.price_cents,
      item.category || null,
      item.description || null,
      JSON.stringify(item.aliases || []),
      JSON.stringify(item.required_choices || []),
      JSON.stringify(item.optional_modifiers || []),
      JSON.stringify(item.incompatible_with || []),
      item.available !== undefined ? (item.available ? 1 : 0) : 1,
      now,
      id,
      tenantId
    );
  },

  deleteMenuItemForTenant: (id, tenantId) => {
    const stmt = db.prepare('DELETE FROM menu_items WHERE id = ? AND tenant_id = ?');
    return stmt.run(id, tenantId);
  },

  // ====================
  // PHONE NUMBER REQUESTS
  // ====================
  createPhoneRequest: (tenantId, userId, notes) => {
    const now = Date.now();
    const stmt = db.prepare(`
      INSERT INTO phone_number_requests
      (tenant_id, requested_by_user_id, request_notes, status, created_at, updated_at)
      VALUES (?, ?, ?, 'pending', ?, ?)
    `);
    return stmt.run(tenantId, userId, notes, now, now);
  },

  getPhoneRequestsByTenant: (tenantId) => {
    const stmt = db.prepare(`
      SELECT pr.*, u.email as requester_email, u.full_name as requester_name
      FROM phone_number_requests pr
      JOIN users u ON pr.requested_by_user_id = u.id
      WHERE pr.tenant_id = ?
      ORDER BY pr.created_at DESC
    `);
    return stmt.all(tenantId);
  },

  getAllPhoneRequests: () => {
    const stmt = db.prepare(`
      SELECT pr.*, t.business_name, u.email as requester_email, u.full_name as requester_name
      FROM phone_number_requests pr
      JOIN tenants t ON pr.tenant_id = t.id
      JOIN users u ON pr.requested_by_user_id = u.id
      ORDER BY pr.created_at DESC
    `);
    return stmt.all();
  },

  getPhoneRequestById: (id) => {
    const stmt = db.prepare(`
      SELECT pr.*, t.business_name, t.business_type, t.email as tenant_email,
             u.email as requester_email, u.full_name as requester_name
      FROM phone_number_requests pr
      JOIN tenants t ON pr.tenant_id = t.id
      JOIN users u ON pr.requested_by_user_id = u.id
      WHERE pr.id = ?
    `);
    return stmt.get(id);
  },

  updatePhoneRequest: (id, status, adminNotes, adminId) => {
    const now = Date.now();
    const stmt = db.prepare(`
      UPDATE phone_number_requests
      SET status = ?, admin_notes = ?, reviewed_by_admin_id = ?, reviewed_at = ?, updated_at = ?
      WHERE id = ?
    `);
    return stmt.run(status, adminNotes, adminId, now, now, id);
  },

  // ====================
  // AGENT TEMPLATES
  // ====================
  getAllAgentTemplates: () => {
    const stmt = db.prepare(`
      SELECT * FROM agent_templates WHERE is_active = 1 ORDER BY display_name
    `);
    return stmt.all();
  },

  getAgentTemplateByKey: (key) => {
    const stmt = db.prepare(`
      SELECT * FROM agent_templates WHERE template_key = ?
    `);
    return stmt.get(key);
  },

  // ====================
  // ADMIN NOTIFICATIONS
  // ====================
  createNotification: (type, title, message, resourceType, resourceId, priority, actionUrl) => {
    const stmt = db.prepare(`
      INSERT INTO admin_notifications
      (notification_type, title, message, related_resource_type, related_resource_id, priority, action_url, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    return stmt.run(type, title, message, resourceType, resourceId, priority || 'normal', actionUrl, Date.now());
  },

  getUnreadNotifications: (limit) => {
    const stmt = db.prepare(`
      SELECT * FROM admin_notifications WHERE is_read = 0 ORDER BY created_at DESC LIMIT ?
    `);
    return stmt.all(limit || 20);
  },

  getAllNotifications: (limit) => {
    const stmt = db.prepare(`
      SELECT * FROM admin_notifications ORDER BY created_at DESC LIMIT ?
    `);
    return stmt.all(limit || 50);
  },

  getUnreadNotificationCount: () => {
    const stmt = db.prepare(`
      SELECT COUNT(*) as count FROM admin_notifications WHERE is_read = 0
    `);
    return stmt.get().count;
  },

  markNotificationRead: (id) => {
    const stmt = db.prepare(`
      UPDATE admin_notifications SET is_read = 1, read_at = ? WHERE id = ?
    `);
    return stmt.run(Date.now(), id);
  },

  markAllNotificationsRead: () => {
    const stmt = db.prepare(`
      UPDATE admin_notifications SET is_read = 1, read_at = ? WHERE is_read = 0
    `);
    return stmt.run(Date.now());
  },

  // ====================
  // TENANT AGENT SETTINGS
  // ====================
  updateTenantAgent: (tenantId, templateKey, customPrompt) => {
    const stmt = db.prepare(`
      UPDATE tenants SET agent_template_key = ?, agent_custom_prompt = ?, updated_at = ? WHERE id = ?
    `);
    return stmt.run(templateKey, customPrompt, Date.now(), tenantId);
  },

  updateTenantGoLive: (tenantId) => {
    const now = Date.now();
    const stmt = db.prepare(`
      UPDATE tenants SET test_mode_enabled = 0, go_live_at = ?, updated_at = ? WHERE id = ?
    `);
    return stmt.run(now, now, tenantId);
  },

  incrementTestCallCount: (tenantId) => {
    const stmt = db.prepare(`
      UPDATE tenants SET test_calls_completed = test_calls_completed + 1, updated_at = ? WHERE id = ?
    `);
    return stmt.run(Date.now(), tenantId);
  },

  // Update tenant phone number (existing function, used during approval)
  updateTenantPhone: (tenantId, phoneNumber) => {
    const stmt = db.prepare(`
      UPDATE tenants SET twilio_phone_number = ?, updated_at = ? WHERE id = ?
    `);
    return stmt.run(phoneNumber, Date.now(), tenantId);
  },

  // ====================
  // CRM CONFIGURATION
  // ====================

  /**
   * Get CRM configuration for a tenant
   * Returns null if CRM is not configured (provider = 'none')
   */
  getCrmConfig: (tenantId) => {
    const settings = stmts.getTenantSettings.get(tenantId);
    if (!settings || settings.crm_provider === 'none') {
      return null;
    }

    return {
      provider: settings.crm_provider,
      apiKey: settings.crm_api_key,
      locationId: settings.crm_location_id,
      endpoint: settings.crm_endpoint,
      syncEnabled: settings.crm_sync_enabled === 1,
      syncContacts: settings.crm_sync_contacts === 1,
      syncCalls: settings.crm_sync_calls === 1,
      syncAppointments: settings.crm_sync_appointments === 1
    };
  },

  /**
   * Update CRM configuration for a tenant
   */
  updateCrmConfig: (tenantId, crmConfig) => {
    const stmt = db.prepare(`
      UPDATE tenant_settings
      SET crm_provider = ?,
          crm_api_key = ?,
          crm_location_id = ?,
          crm_endpoint = ?,
          crm_sync_enabled = ?,
          crm_sync_contacts = ?,
          crm_sync_calls = ?,
          crm_sync_appointments = ?,
          updated_at = ?
      WHERE tenant_id = ?
    `);

    stmt.run(
      crmConfig.provider || 'none',
      crmConfig.apiKey || null,
      crmConfig.locationId || null,
      crmConfig.endpoint || null,
      crmConfig.syncEnabled ? 1 : 0,
      crmConfig.syncContacts ? 1 : 0,
      crmConfig.syncCalls ? 1 : 0,
      crmConfig.syncAppointments ? 1 : 0,
      Date.now(),
      tenantId
    );

    logActivity({
      tenantId,
      action: 'crm_config_updated',
      resourceType: 'settings',
      resourceId: tenantId,
      details: `Updated CRM config to provider: ${crmConfig.provider || 'none'}`
    });
  }
};
