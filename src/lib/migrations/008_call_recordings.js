/**
 * Migration 008: Call Recordings Table
 *
 * Adds support for storing call recording metadata
 * to enable linking recordings to GHL appointments
 */

const Database = require('better-sqlite3');
const path = require('path');

function run() {
  const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../../data/customers.db');
  const db = new Database(dbPath);

  console.log('[Migration 008] Starting call recordings migration...');

  try {
    // Check if table already exists
    const tableExists = db.prepare(`
      SELECT name FROM sqlite_master WHERE type='table' AND name='call_recordings'
    `).get();

    if (tableExists) {
      console.log('[Migration 008] call_recordings table already exists, skipping...');
      db.close();
      return;
    }

    // Create call_recordings table
    console.log('[Migration 008] Creating call_recordings table...');
    db.exec(`
      CREATE TABLE call_recordings (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        call_sid TEXT UNIQUE NOT NULL,
        recording_sid TEXT NOT NULL,
        recording_url TEXT,
        duration INTEGER,
        status TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        updated_at TEXT DEFAULT (datetime('now'))
      )
    `);
    console.log('[Migration 008] Created call_recordings table');

    // Create index for fast lookup by call_sid
    db.exec('CREATE INDEX IF NOT EXISTS idx_call_recordings_call_sid ON call_recordings(call_sid)');
    console.log('[Migration 008] Created index idx_call_recordings_call_sid');

    // Create index for recording_sid
    db.exec('CREATE INDEX IF NOT EXISTS idx_call_recordings_recording_sid ON call_recordings(recording_sid)');
    console.log('[Migration 008] Created index idx_call_recordings_recording_sid');

    console.log('[Migration 008] Migration completed successfully');
    db.close();

  } catch (err) {
    console.error('[Migration 008] Migration failed:', err.message);
    db.close();
    throw err;
  }
}

module.exports = { run };
