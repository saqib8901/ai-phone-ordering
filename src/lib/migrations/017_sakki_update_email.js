/**
 * Migration 017: Update Sakki notification email to rabie@sakki.com
 */

const Database = require('better-sqlite3');
const path = require('path');

function run() {
  const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../../data/customers.db');
  const db = new Database(dbPath);

  console.log('[Migration 017] Updating Sakki notification email...');

  try {
    const result = db.prepare(`
      UPDATE tenants
      SET email = 'rabie@sakki.com', updated_at = ?
      WHERE business_name = 'Sakki Computers & Security'
        AND email != 'rabie@sakki.com'
    `).run(Date.now());

    if (result.changes > 0) {
      console.log('[Migration 017] ✅ Sakki email updated to rabie@sakki.com');
    } else {
      console.log('[Migration 017] Email already set correctly, no update needed');
    }

    db.close();
  } catch (err) {
    console.error('[Migration 017] ❌ Migration failed:', err.message);
    db.close();
    throw err;
  }
}

module.exports = { run };
