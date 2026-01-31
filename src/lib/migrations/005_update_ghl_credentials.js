/**
 * Migration 005: Update GHL credentials for tenant 8 (AHAD&CO)
 *
 * This fixes the "Invalid JWT" error by updating to the correct API key
 */

const Database = require('better-sqlite3');
const path = require('path');

function run() {
  const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../../data/customers.db');
  const db = new Database(dbPath);

  console.log('[Migration 005] Updating GHL credentials for tenant 8...');

  try {
    // Update the CRM credentials for tenant 8
    const stmt = db.prepare(`
      UPDATE tenant_settings
      SET crm_api_key = ?,
          crm_location_id = ?,
          crm_endpoint = ?,
          updated_at = ?
      WHERE tenant_id = ?
    `);

    const result = stmt.run(
      'pit-da2697e0-e377-4ea3-b9a4-28a4ff0929e1',  // New API key
      'xAZ39mbkNqcoFR0MjyCX',                       // Location ID
      'https://services.leadconnectorhq.com',       // Endpoint
      Date.now(),
      8  // Tenant ID for AHAD&CO
    );

    if (result.changes > 0) {
      console.log('[Migration 005] ✅ GHL credentials updated successfully');
    } else {
      console.log('[Migration 005] ⚠️ No rows updated (tenant 8 may not exist yet)');
    }

    db.close();
  } catch (err) {
    console.error('[Migration 005] Failed to update GHL credentials:', err.message);
    db.close();
  }
}

module.exports = { run };
