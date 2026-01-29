/**
 * Migration 004: Ahad CPA Agent Enhancements
 *
 * Adds support for:
 * - N8N webhook integration
 * - Tenant-aware caller recognition
 * - Business hours configuration
 */

const Database = require('better-sqlite3');
const path = require('path');

function run() {
  const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../../data/customers.db');
  const db = new Database(dbPath);

  console.log('[Migration 004] Starting Ahad CPA enhancements migration...');

  try {
    // Check if columns already exist
    const columns = db.prepare('PRAGMA table_info(tenant_settings)').all();
    const hasWebhookUrl = columns.some(col => col.name === 'n8n_webhook_url');
    const hasWebhookEnabled = columns.some(col => col.name === 'n8n_webhook_enabled');

    if (hasWebhookUrl && hasWebhookEnabled) {
      console.log('[Migration 004] Webhook columns already exist, skipping...');
      db.close();
      return;
    }

    // 1. Add webhook support to tenant_settings
    console.log('[Migration 004] Adding N8N webhook columns to tenant_settings...');

    if (!hasWebhookUrl) {
      db.exec('ALTER TABLE tenant_settings ADD COLUMN n8n_webhook_url TEXT');
      console.log('[Migration 004] ✅ Added n8n_webhook_url column');
    }

    if (!hasWebhookEnabled) {
      db.exec('ALTER TABLE tenant_settings ADD COLUMN n8n_webhook_enabled INTEGER DEFAULT 0');
      console.log('[Migration 004] ✅ Added n8n_webhook_enabled column');
    }

    // 2. Enhance customers table for tenant-aware lookup
    console.log('[Migration 004] Checking customers table for tenant_id...');

    const customerColumns = db.prepare('PRAGMA table_info(customers)').all();
    const hasTenantId = customerColumns.some(col => col.name === 'tenant_id');

    if (!hasTenantId) {
      db.exec('ALTER TABLE customers ADD COLUMN tenant_id INTEGER');
      console.log('[Migration 004] ✅ Added tenant_id column to customers');

      // Attempt to populate tenant_id for existing customers based on phone number
      console.log('[Migration 004] Attempting to populate tenant_id for existing customers...');

      const existingCustomers = db.prepare(`
        SELECT phone
        FROM customers
        WHERE tenant_id IS NULL
      `).all();

      const updateStmt = db.prepare('UPDATE customers SET tenant_id = ? WHERE phone = ?');
      const findTenantStmt = db.prepare('SELECT tenant_id FROM call_logs WHERE customer_phone = ? LIMIT 1');

      for (const customer of existingCustomers) {
        const tenant = findTenantStmt.get(customer.phone);
        if (tenant) {
          updateStmt.run(tenant.tenant_id, customer.phone);
        }
      }

      console.log('[Migration 004] ✅ Populated tenant_id for existing customers where possible');
    }

    // 3. Create index for fast tenant-aware customer lookup
    console.log('[Migration 004] Creating index on (tenant_id, phone)...');
    db.exec('CREATE INDEX IF NOT EXISTS idx_customers_tenant_phone ON customers(tenant_id, phone)');
    console.log('[Migration 004] ✅ Created index idx_customers_tenant_phone');

    // 4. Verify business_hours column exists in tenant_settings (should already exist from earlier migrations)
    const hasBusinessHours = columns.some(col => col.name === 'business_hours');
    if (!hasBusinessHours) {
      db.exec('ALTER TABLE tenant_settings ADD COLUMN business_hours TEXT');
      console.log('[Migration 004] ✅ Added business_hours column');
    }

    console.log('[Migration 004] ✅ Migration completed successfully');
    db.close();

  } catch (err) {
    console.error('[Migration 004] ❌ Migration failed:', err.message);
    db.close();
    throw err;
  }
}

module.exports = { run };
