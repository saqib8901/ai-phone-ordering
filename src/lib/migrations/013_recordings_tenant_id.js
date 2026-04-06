/**
 * Migration 013: Add tenant_id to call_recordings
 *
 * Links recordings to tenants so the partner dashboard can
 * show per-tenant call recordings.
 */

const Database = require('better-sqlite3');
const path = require('path');

function run() {
  const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../../data/customers.db');
  const db = new Database(dbPath);

  console.log('[Migration 013] Starting recordings tenant_id migration...');

  try {
    // Check if column already exists
    const cols = db.pragma('table_info(call_recordings)');
    const hasTenantId = cols.some(c => c.name === 'tenant_id');

    if (!hasTenantId) {
      console.log('[Migration 013] Adding tenant_id column to call_recordings...');
      db.exec(`ALTER TABLE call_recordings ADD COLUMN tenant_id INTEGER`);
      db.exec(`CREATE INDEX IF NOT EXISTS idx_call_recordings_tenant_id ON call_recordings(tenant_id)`);
      console.log('[Migration 013] Added tenant_id column and index');

      // Backfill tenant_id from call_logs for existing rows
      const backfilled = db.prepare(`
        UPDATE call_recordings
        SET tenant_id = (
          SELECT tenant_id FROM call_logs WHERE call_logs.call_sid = call_recordings.call_sid LIMIT 1
        )
        WHERE tenant_id IS NULL
      `).run();
      console.log(`[Migration 013] Backfilled ${backfilled.changes} existing recordings with tenant_id`);
    } else {
      console.log('[Migration 013] tenant_id column already exists, skipping...');
    }

    console.log('[Migration 013] Migration completed successfully');
    db.close();

  } catch (err) {
    console.error('[Migration 013] Migration failed:', err.message);
    db.close();
    throw err;
  }
}

module.exports = { run };
