/**
 * Migration 006: Configure N8N webhook for tenant 8 (AHAD&CO)
 *
 * Enables the n8n webhook integration for appointment and message notifications
 */

const Database = require('better-sqlite3');
const path = require('path');

function run() {
  const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../../data/customers.db');
  const db = new Database(dbPath);

  console.log('[Migration 006] Configuring N8N webhook for tenant 8...');

  try {
    // Update the webhook settings for tenant 8
    const stmt = db.prepare(`
      UPDATE tenant_settings
      SET n8n_webhook_enabled = ?,
          n8n_webhook_url = ?,
          updated_at = ?
      WHERE tenant_id = ?
    `);

    const result = stmt.run(
      1,  // Enable webhooks
      'https://scottde.app.n8n.cloud/webhook/TestAhadCPA',  // N8N webhook URL
      Date.now(),
      8  // Tenant ID for AHAD&CO
    );

    if (result.changes > 0) {
      console.log('[Migration 006] N8N webhook configured successfully');
      console.log('[Migration 006] URL: https://scottde.app.n8n.cloud/webhook/TestAhadCPA');
    } else {
      console.log('[Migration 006] No rows updated (tenant 8 may not exist yet)');
    }

    db.close();
  } catch (err) {
    console.error('[Migration 006] Failed to configure N8N webhook:', err.message);
    db.close();
  }
}

module.exports = { run };
