/**
 * Migration 007: Add GHL calendar ID to tenant 8 (AHAD CPA on Render)
 *
 * Sets the ghl_calendar_id in settings_json for tenant 8
 */

const Database = require('better-sqlite3');
const path = require('path');

function run() {
  const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../../data/customers.db');
  const db = new Database(dbPath);

  console.log('[Migration 007] Adding GHL calendar ID to tenant 8...');

  try {
    // First check current settings_json
    const current = db.prepare('SELECT settings_json FROM tenant_settings WHERE tenant_id = ?').get(8);
    console.log('[Migration 007] Current settings_json:', current?.settings_json);

    // Parse existing settings or create new object
    let settings = {};
    if (current?.settings_json) {
      try {
        settings = JSON.parse(current.settings_json);
      } catch (e) {
        console.log('[Migration 007] Could not parse existing settings_json, starting fresh');
      }
    }

    // Add calendar ID
    settings.ghl_calendar_id = 'M7LtysuL5bAd5H2fq9Dg';

    // Update the settings
    const stmt = db.prepare(`
      UPDATE tenant_settings
      SET settings_json = ?,
          updated_at = ?
      WHERE tenant_id = ?
    `);

    const result = stmt.run(
      JSON.stringify(settings),
      Date.now(),
      8
    );

    if (result.changes > 0) {
      console.log('[Migration 007] Calendar ID added successfully');
      console.log('[Migration 007] New settings_json:', JSON.stringify(settings));
    } else {
      console.log('[Migration 007] No rows updated - tenant 8 may not exist');

      // Try to insert if tenant_settings row doesn't exist
      const insertStmt = db.prepare(`
        INSERT OR IGNORE INTO tenant_settings (tenant_id, settings_json, created_at, updated_at)
        VALUES (?, ?, ?, ?)
      `);

      const insertResult = insertStmt.run(
        8,
        JSON.stringify(settings),
        Date.now(),
        Date.now()
      );

      if (insertResult.changes > 0) {
        console.log('[Migration 007] Created new tenant_settings row for tenant 8');
      }
    }

    db.close();
  } catch (err) {
    console.error('[Migration 007] Failed:', err.message);
    db.close();
  }
}

// Run if called directly
if (require.main === module) {
  run();
}

module.exports = { run };
