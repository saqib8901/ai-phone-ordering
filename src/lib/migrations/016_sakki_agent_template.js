/**
 * Migration 016: Switch Sakki Computers & Security to the 'sakki' agent template
 *
 * Replaces the generic 'general' template with the purpose-built 'sakki' template
 * which has Google Calendar booking, intent-based routing, and English-only mode.
 */

const Database = require('better-sqlite3');
const path = require('path');

function run() {
  const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../../data/customers.db');
  const db = new Database(dbPath);

  console.log('[Migration 016] Switching Sakki tenant to sakki agent template...');

  try {
    const result = db.prepare(`
      UPDATE tenants
      SET agent_template_key = 'sakki',
          agent_custom_prompt = NULL,
          updated_at = ?
      WHERE business_name = 'Sakki Computers & Security'
    `).run(Date.now());

    if (result.changes > 0) {
      console.log('[Migration 016] ✅ Sakki tenant switched to sakki template');
    } else {
      console.log('[Migration 016] ⚠️ Sakki tenant not found — run migration 014 first');
    }

    // Also store SAKKI_TRANSFER_PHONE in settings_json if not already set
    const tenant = db.prepare(`
      SELECT id FROM tenants WHERE business_name = 'Sakki Computers & Security'
    `).get();

    if (tenant) {
      const settings = db.prepare(`
        SELECT settings_json FROM tenant_settings WHERE tenant_id = ?
      `).get(tenant.id);

      if (settings) {
        let sj = {};
        try { sj = JSON.parse(settings.settings_json || '{}'); } catch (_) {}
        if (!sj.transferPhone) {
          sj.transferPhone = '+19293786762';
          db.prepare(`
            UPDATE tenant_settings SET settings_json = ?, updated_at = ? WHERE tenant_id = ?
          `).run(JSON.stringify(sj), Date.now(), tenant.id);
          console.log('[Migration 016] ✅ Transfer phone saved to settings_json');
        }
      }
    }

    db.close();
  } catch (err) {
    console.error('[Migration 016] ❌ Migration failed:', err.message);
    db.close();
    throw err;
  }
}

module.exports = { run };
