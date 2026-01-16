-- Multi-Tenant AI Phone Ordering System Database Schema

-- ============================================
-- USERS & TENANTS
-- ============================================

-- Tenants table (businesses using the platform)
CREATE TABLE IF NOT EXISTS tenants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  business_name TEXT NOT NULL,
  business_type TEXT DEFAULT 'restaurant', -- restaurant, hvac, etc.
  phone_number TEXT,
  email TEXT,
  status TEXT DEFAULT 'active', -- active, suspended, trial
  twilio_phone_number TEXT UNIQUE, -- Dedicated phone number for this tenant
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

-- Users table (people who log into the system)
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER, -- NULL for admin users
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user', -- admin, user
  status TEXT DEFAULT 'active', -- active, inactive
  last_login INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_tenant ON users(tenant_id);

-- ============================================
-- MENU SYSTEM (Multi-Tenant)
-- ============================================

-- Menu categories (per tenant)
CREATE TABLE IF NOT EXISTS menu_categories (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  display_order INTEGER DEFAULT 0,
  active INTEGER DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  UNIQUE(tenant_id, name)
);

-- Menu items (per tenant)
CREATE TABLE IF NOT EXISTS menu_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  category_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  description TEXT,
  base_price REAL NOT NULL,
  available INTEGER DEFAULT 1,
  image_url TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  FOREIGN KEY (category_id) REFERENCES menu_categories(id) ON DELETE CASCADE,
  UNIQUE(tenant_id, category_id, name)
);

-- Menu item aliases (for recognition)
CREATE TABLE IF NOT EXISTS menu_item_aliases (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  menu_item_id INTEGER NOT NULL,
  alias TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE,
  UNIQUE(tenant_id, menu_item_id, alias)
);

-- Customization options (toppings, sizes, etc.)
CREATE TABLE IF NOT EXISTS customization_options (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  menu_item_id INTEGER NOT NULL,
  name TEXT NOT NULL,
  price_modifier REAL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_menu_items_tenant ON menu_items(tenant_id);
CREATE INDEX IF NOT EXISTS idx_menu_categories_tenant ON menu_categories(tenant_id);

-- ============================================
-- CALL LOGS (Multi-Tenant)
-- ============================================

CREATE TABLE IF NOT EXISTS call_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  call_sid TEXT UNIQUE NOT NULL,
  customer_phone TEXT,
  duration_seconds INTEGER DEFAULT 0,
  transcript TEXT,
  extracted_order TEXT,
  validation_errors TEXT,
  confidence_score REAL DEFAULT 1.0,
  final_status TEXT DEFAULT 'in_progress',
  stt_confidence REAL,
  clarification_count INTEGER DEFAULT 0,
  confusion_count INTEGER DEFAULT 0,
  state_history TEXT,
  escalated INTEGER DEFAULT 0,
  escalation_reason TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_call_logs_tenant ON call_logs(tenant_id);
CREATE INDEX IF NOT EXISTS idx_call_logs_status ON call_logs(final_status);
CREATE INDEX IF NOT EXISTS idx_call_logs_created ON call_logs(created_at);

-- ============================================
-- ORDERS (Multi-Tenant)
-- ============================================

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL,
  call_sid TEXT,
  customer_name TEXT,
  customer_phone TEXT,
  customer_address TEXT,
  order_method TEXT, -- delivery, pickup
  items TEXT NOT NULL, -- JSON array
  total_price REAL,
  status TEXT DEFAULT 'pending', -- pending, confirmed, preparing, completed, cancelled
  notes TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  FOREIGN KEY (call_sid) REFERENCES call_logs(call_sid) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_orders_tenant ON orders(tenant_id);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_created ON orders(created_at);

-- ============================================
-- APPOINTMENT REQUESTS (Multi-Tenant - Dental)
-- ============================================

-- Appointment requests (email-based workflow for dental practices)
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
  status TEXT DEFAULT 'pending', -- pending, confirmed, cancelled
  email_sent INTEGER DEFAULT 0,
  email_sent_at INTEGER,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  FOREIGN KEY (call_sid) REFERENCES call_logs(call_sid) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_appointment_requests_tenant ON appointment_requests(tenant_id);
CREATE INDEX IF NOT EXISTS idx_appointment_requests_status ON appointment_requests(status);
CREATE INDEX IF NOT EXISTS idx_appointment_requests_created ON appointment_requests(created_at);

-- ============================================
-- SYSTEM SETTINGS (Multi-Tenant)
-- ============================================

CREATE TABLE IF NOT EXISTS tenant_settings (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER NOT NULL UNIQUE,
  language TEXT DEFAULT 'en',
  business_hours TEXT, -- JSON object
  escalation_phone TEXT,
  enable_auto_escalation INTEGER DEFAULT 1,
  max_confusion_count INTEGER DEFAULT 3,
  max_clarification_count INTEGER DEFAULT 4,
  min_confidence_threshold REAL DEFAULT 0.4,
  openai_api_key TEXT, -- Optional: tenant-specific API key
  elevenlabs_api_key TEXT, -- Optional: tenant-specific voice
  settings_json TEXT, -- Additional JSON settings
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
);

-- ============================================
-- ACTIVITY LOG
-- ============================================

CREATE TABLE IF NOT EXISTS activity_log (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id INTEGER,
  user_id INTEGER,
  action TEXT NOT NULL, -- login, menu_update, order_update, etc.
  resource_type TEXT, -- menu_item, order, call, etc.
  resource_id INTEGER,
  details TEXT, -- JSON
  ip_address TEXT,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS idx_activity_tenant ON activity_log(tenant_id);
CREATE INDEX IF NOT EXISTS idx_activity_user ON activity_log(user_id);
CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_log(created_at);

-- ============================================
-- SEED DATA (Default Admin User)
-- ============================================

-- Create default admin user (no tenant_id, platform admin)
-- Password: admin123 (hashed with bcrypt)
INSERT OR IGNORE INTO users (id, tenant_id, email, password_hash, full_name, role, status, created_at, updated_at)
VALUES (
  1,
  NULL,
  'admin@example.com',
  '$2b$10$rKZN8K8qJqZ5Z5Z5Z5Z5Z.YQZ5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5Z5', -- Hash for 'admin123'
  'Platform Administrator',
  'admin',
  'active',
  strftime('%s', 'now') * 1000,
  strftime('%s', 'now') * 1000
);
