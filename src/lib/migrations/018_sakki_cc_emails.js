/**
 * Migration 018: Add CC emails to Sakki voicemail notifications
 *
 * Stores additional recipients in settings_json.ccEmails so voicemails
 * go to multiple addresses without hardcoding env vars.
 */

const Database = require('better-sqlite3');
const path = require('path');

function run() {
  const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../../data/customers.db');
  const db = new Database(dbPath);

  console.log('[Migration 018] Adding CC emails to Sakki settings...');

  try {
    const tenant = db.prepare(`
      SELECT id FROM tenants WHERE business_name = 'Sakki Computers & Security'
    `).get();

    if (!tenant) {
      console.log('[Migration 018] Sakki tenant not found, skipping');
      db.close();
      return;
    }

    const row = db.prepare(`
      SELECT settings_json FROM tenant_settings WHERE tenant_id = ?
    `).get(tenant.id);

    let sj = {};
    try { sj = JSON.parse(row?.settings_json || '{}'); } catch (_) {}

    sj.ccEmails = ['retroactiveais@gmail.com'];

    db.prepare(`
      UPDATE tenant_settings SET settings_json = ?, updated_at = ? WHERE tenant_id = ?
    `).run(JSON.stringify(sj), Date.now(), tenant.id);

    console.log('[Migration 018] ✅ CC emails saved:', sj.ccEmails);
    db.close();
  } catch (err) {
    console.error('[Migration 018] ❌ Migration failed:', err.message);
    db.close();
    throw err;
  }
}

module.exports = { run };
