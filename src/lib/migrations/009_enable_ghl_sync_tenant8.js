/**
 * Migration 009: Enable GHL sync for tenant 8 (AHAD CPA)
 *
 * Sets crm_provider and crm_sync_enabled which are required for CRM sync to work
 */

const Database = require('better-sqlite3');
const path = require('path');

function run() {
  const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../../data/customers.db');
  const db = new Database(dbPath);

  console.log('[Migration 009] Enabling GHL sync for tenant 8...');

  try {
    // Update CRM sync settings for tenant 8
    const stmt = db.prepare(`
      UPDATE tenant_settings
      SET crm_provider = 'gohighlevel',
          crm_sync_enabled = 1,
          crm_sync_contacts = 1,
          crm_sync_appointments = 1,
          updated_at = ?
      WHERE tenant_id = ?
    `);

    const result = stmt.run(Date.now(), 8);

    if (result.changes > 0) {
      console.log('[Migration 009] GHL sync enabled successfully');

      // Verify the settings
      const check = db.prepare(`
        SELECT crm_provider, crm_sync_enabled, crm_sync_contacts, crm_sync_appointments,
               crm_api_key, crm_location_id, settings_json
        FROM tenant_settings WHERE tenant_id = ?
      `).get(8);

      console.log('[Migration 009] Current CRM settings:');
      console.log('  crm_provider:', check.crm_provider);
      console.log('  crm_sync_enabled:', check.crm_sync_enabled);
      console.log('  crm_sync_contacts:', check.crm_sync_contacts);
      console.log('  crm_sync_appointments:', check.crm_sync_appointments);
      console.log('  crm_api_key:', check.crm_api_key ? check.crm_api_key.substring(0, 10) + '...' : 'NOT SET');
      console.log('  crm_location_id:', check.crm_location_id || 'NOT SET');
      console.log('  settings_json:', check.settings_json);
    } else {
      console.log('[Migration 009] No rows updated - tenant 8 may not exist');
    }

    db.close();
  } catch (err) {
    console.error('[Migration 009] Failed:', err.message);
    db.close();
  }
}

// Run if called directly
if (require.main === module) {
  run();
}

module.exports = { run };
