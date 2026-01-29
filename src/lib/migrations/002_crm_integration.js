// src/lib/migrations/002_crm_integration.js
// Add CRM integration columns to tenant_settings table

// Use base database directly to avoid circular dependency with prepared statements
const { db } = require('../database');

function run() {
  console.log('[Migration 002] Running CRM integration migration...');

  try {
    // Check if columns already exist
    const columns = db.prepare("PRAGMA table_info(tenant_settings)").all();
    const hasCrmProvider = columns.some(col => col.name === 'crm_provider');

    if (!hasCrmProvider) {
      console.log('[Migration 002] Adding CRM configuration columns...');

      db.exec(`
        ALTER TABLE tenant_settings ADD COLUMN crm_provider TEXT DEFAULT 'none';
        ALTER TABLE tenant_settings ADD COLUMN crm_api_key TEXT;
        ALTER TABLE tenant_settings ADD COLUMN crm_location_id TEXT;
        ALTER TABLE tenant_settings ADD COLUMN crm_endpoint TEXT;
        ALTER TABLE tenant_settings ADD COLUMN crm_sync_enabled INTEGER DEFAULT 0;
        ALTER TABLE tenant_settings ADD COLUMN crm_sync_contacts INTEGER DEFAULT 1;
        ALTER TABLE tenant_settings ADD COLUMN crm_sync_calls INTEGER DEFAULT 1;
        ALTER TABLE tenant_settings ADD COLUMN crm_sync_appointments INTEGER DEFAULT 1;
      `);

      console.log('[Migration 002] ✅ Added CRM configuration columns to tenant_settings');

      // Create indexes for common queries
      db.exec(`
        CREATE INDEX IF NOT EXISTS idx_tenant_settings_crm_provider ON tenant_settings(crm_provider);
        CREATE INDEX IF NOT EXISTS idx_tenant_settings_crm_enabled ON tenant_settings(crm_sync_enabled);
      `);

      console.log('[Migration 002] ✅ Created indexes for CRM columns');
    } else {
      console.log('[Migration 002] CRM columns already exist, skipping');
    }

    console.log('[Migration 002] ✅ Completed successfully');
    return { success: true };
  } catch (error) {
    console.error('[Migration 002] ❌ Error:', error);
    throw error;
  }
}

module.exports = { run };
