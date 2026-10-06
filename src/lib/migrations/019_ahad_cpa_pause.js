/**
 * Migration 019: Pause / resume the AHAD&CO CPA tenant (tenant 8)
 *
 * While paused, /twilio/voice answers with "This service is currently unavailable"
 * and hangs up (see tenant.status check in src/routes/voice.js).
 *
 * Runs on every deploy. To resume, set PAUSED = false and redeploy.
 */

const Database = require('better-sqlite3');
const path = require('path');

const PAUSED = true;
const TENANT_ID = 8;

function run() {
  const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../../data/customers.db');
  const db = new Database(dbPath);

  const status = PAUSED ? 'paused' : 'active';
  console.log(`[Migration 019] Setting AHAD&CO CPA tenant status to '${status}'...`);

  try {
    const tenant = db.prepare('SELECT id, business_name, status FROM tenants WHERE id = ?').get(TENANT_ID);

    if (!tenant || !/ahad/i.test(tenant.business_name)) {
      console.log(`[Migration 019] Tenant ${TENANT_ID} is not AHAD&CO (found: ${tenant?.business_name || 'none'}), skipping`);
      db.close();
      return;
    }

    if (tenant.status === status) {
      console.log(`[Migration 019] Already '${status}', nothing to do`);
      db.close();
      return;
    }

    db.prepare('UPDATE tenants SET status = ?, updated_at = ? WHERE id = ?').run(status, Date.now(), TENANT_ID);
    console.log(`[Migration 019] ✅ ${tenant.business_name}: '${tenant.status}' -> '${status}'`);
    db.close();
  } catch (err) {
    console.error('[Migration 019] ❌ Migration failed:', err.message);
    db.close();
    throw err;
  }
}

module.exports = { run };
