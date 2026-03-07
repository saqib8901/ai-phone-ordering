/**
 * Migration 011: Demo Leads
 *
 * Creates demo_leads table for storing landing page lead capture submissions.
 */

const Database = require('better-sqlite3');
const path = require('path');

function run() {
  const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../../data/customers.db');
  const db = new Database(dbPath);

  console.log('[Migration 011] Creating demo_leads table...');

  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS demo_leads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        business_name TEXT,
        business_address TEXT,
        business_type TEXT,
        locations TEXT,
        pos_system TEXT,
        features TEXT,
        contact_name TEXT,
        phone TEXT,
        email TEXT,
        source TEXT DEFAULT 'landing_demo',
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    console.log('[Migration 011] demo_leads table created successfully');
  } catch (err) {
    console.error('[Migration 011] Error:', err);
    throw err;
  } finally {
    db.close();
  }
}

module.exports = { run };
