/**
 * Migration 012: Demo Leads Transcript
 *
 * Adds retell_call_id and call_transcript columns to demo_leads
 * to store the Retell call ID and full call transcript.
 */

const Database = require('better-sqlite3');
const path = require('path');

function run() {
  const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../../data/customers.db');
  const db = new Database(dbPath);

  console.log('[Migration 012] Adding transcript columns to demo_leads...');

  try {
    const cols = db.pragma('table_info(demo_leads)').map(c => c.name);

    if (!cols.includes('retell_call_id')) {
      db.exec('ALTER TABLE demo_leads ADD COLUMN retell_call_id TEXT');
    }
    if (!cols.includes('call_transcript')) {
      db.exec('ALTER TABLE demo_leads ADD COLUMN call_transcript TEXT');
    }

    console.log('[Migration 012] demo_leads transcript columns added successfully');
  } catch (err) {
    console.error('[Migration 012] Error:', err);
    throw err;
  } finally {
    db.close();
  }
}

module.exports = { run };
