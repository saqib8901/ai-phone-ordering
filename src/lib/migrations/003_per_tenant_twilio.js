// src/lib/migrations/003_per_tenant_twilio.js
// Migration: Add per-tenant Twilio credential support

const Database = require('better-sqlite3');
const path = require('path');

function run() {
  const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../../data/customers.db');
  const db = new Database(dbPath);

  console.log('[Migration 003] Adding per-tenant Twilio credential columns...');

  try {
    // Check if columns already exist
    const columns = db.prepare('PRAGMA table_info(tenant_settings)').all();
    const hasCustomTwilio = columns.some(col => col.name === 'use_custom_twilio');

    if (hasCustomTwilio) {
      console.log('[Migration 003] Twilio columns already exist, skipping...');
      db.close();
      return;
    }

    // Add Twilio credential columns to tenant_settings
    db.exec(`
      ALTER TABLE tenant_settings ADD COLUMN twilio_account_sid TEXT;
      ALTER TABLE tenant_settings ADD COLUMN twilio_auth_token TEXT;
      ALTER TABLE tenant_settings ADD COLUMN use_custom_twilio INTEGER DEFAULT 0;
    `);

    console.log('[Migration 003] ✅ Successfully added Twilio credential columns');

    db.close();
  } catch (error) {
    console.error('[Migration 003] ❌ Error:', error.message);
    db.close();
    throw error;
  }
}

module.exports = { run };
