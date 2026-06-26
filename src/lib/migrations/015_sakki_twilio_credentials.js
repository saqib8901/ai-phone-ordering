/**
 * Migration 015: Save per-tenant Twilio credentials for Sakki Computers & Security
 *
 * Allows Sakki's dedicated Twilio account to be used for per-tenant call handling.
 */

const Database = require('better-sqlite3');
const path = require('path');

function run() {
  const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../../data/customers.db');
  const db = new Database(dbPath);

  console.log('[Migration 015] Saving Twilio credentials for Sakki Computers & Security...');

  try {
    const tenant = db.prepare(`
      SELECT id FROM tenants WHERE business_name = 'Sakki Computers & Security'
    `).get();

    if (!tenant) {
      console.log('[Migration 015] Sakki tenant not found — skipping. Run migration 014 first.');
      db.close();
      return;
    }

    const result = db.prepare(`
      UPDATE tenant_settings
      SET use_custom_twilio    = 1,
          twilio_account_sid   = ?,
          twilio_auth_token    = ?,
          updated_at           = ?
      WHERE tenant_id = ?
    `).run(
      'ACc1507e623b22fbc30ce388acb038da1a',
      'daf45cdc6fb28de0128319beab53bf83',
      Date.now(),
      tenant.id
    );

    if (result.changes > 0) {
      console.log(`[Migration 015] ✅ Twilio credentials saved for tenant id=${tenant.id}`);
    } else {
      console.log('[Migration 015] ⚠️ No settings row found for Sakki tenant');
    }

    db.close();
  } catch (err) {
    console.error('[Migration 015] ❌ Migration failed:', err.message);
    db.close();
    throw err;
  }
}

module.exports = { run };
