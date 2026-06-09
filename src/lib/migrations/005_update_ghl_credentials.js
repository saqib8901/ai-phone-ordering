/**
 * Migration 005: Update GHL credentials for AHAD&CO CPA tenant
 *
 * Rotates the Private Integration Token (expires every ~3 months)
 * Finds the tenant by CRM provider so it works regardless of tenant ID
 */

const Database = require('better-sqlite3');
const path = require('path');

function run() {
  const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../../data/customers.db');
  const db = new Database(dbPath);

  console.log('[Migration 005] Updating GHL API key for AHAD&CO...');

  try {
    const stmt = db.prepare(`
      UPDATE tenant_settings
      SET crm_api_key = ?,
          updated_at = ?
      WHERE crm_provider = 'gohighlevel'
    `);

    const result = stmt.run(
      'pit-cf2cbd1e-5fc8-4b16-82ec-d24245ea3e16',  // Rotated June 2026
      Date.now()
    );

    if (result.changes > 0) {
      console.log(`[Migration 005] ✅ GHL API key updated (${result.changes} tenant(s))`);
    } else {
      console.log('[Migration 005] ⚠️ No GHL tenants found to update');
    }

    db.close();
  } catch (err) {
    console.error('[Migration 005] Failed to update GHL credentials:', err.message);
    db.close();
  }
}

module.exports = { run };
