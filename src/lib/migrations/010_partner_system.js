/**
 * Migration 010: Partner System
 *
 * Adds partner organization and user tables for the partner dashboard.
 * - Adds organization_id column to tenants table
 * - Creates partner_organizations table
 * - Creates partner_users table
 */

const Database = require('better-sqlite3');
const path = require('path');

function run() {
  const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../../data/customers.db');
  const db = new Database(dbPath);

  console.log('[Migration 010] Starting partner system migration...');

  try {
    // 1. Add organization_id column to tenants table
    const tenantColumns = db.prepare("PRAGMA table_info(tenants)").all();
    const hasOrgId = tenantColumns.some(col => col.name === 'organization_id');

    if (!hasOrgId) {
      db.exec(`ALTER TABLE tenants ADD COLUMN organization_id INTEGER DEFAULT NULL`);
      db.exec(`CREATE INDEX IF NOT EXISTS idx_tenants_organization_id ON tenants(organization_id)`);
      console.log('[Migration 010] Added organization_id column to tenants table');
    } else {
      console.log('[Migration 010] tenants.organization_id already exists, skipping');
    }

    // 2. Create partner_organizations table
    const orgTableExists = db.prepare(`
      SELECT name FROM sqlite_master WHERE type='table' AND name='partner_organizations'
    `).get();

    if (!orgTableExists) {
      db.exec(`
        CREATE TABLE partner_organizations (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT NOT NULL,
          slug TEXT UNIQUE NOT NULL,
          status TEXT DEFAULT 'active',
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        )
      `);
      console.log('[Migration 010] Created partner_organizations table');
    } else {
      console.log('[Migration 010] partner_organizations table already exists, skipping');
    }

    // 3. Create partner_users table
    const userTableExists = db.prepare(`
      SELECT name FROM sqlite_master WHERE type='table' AND name='partner_users'
    `).get();

    if (!userTableExists) {
      db.exec(`
        CREATE TABLE partner_users (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          organization_id INTEGER NOT NULL,
          email TEXT UNIQUE NOT NULL,
          password_hash TEXT NOT NULL,
          full_name TEXT NOT NULL,
          role TEXT DEFAULT 'partner',
          status TEXT DEFAULT 'active',
          last_login INTEGER,
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL,
          FOREIGN KEY (organization_id) REFERENCES partner_organizations(id) ON DELETE CASCADE
        )
      `);
      console.log('[Migration 010] Created partner_users table');

      db.exec(`
        CREATE INDEX IF NOT EXISTS idx_partner_users_email ON partner_users(email);
        CREATE INDEX IF NOT EXISTS idx_partner_users_organization_id ON partner_users(organization_id);
      `);
      console.log('[Migration 010] Created indexes for partner_users');
    } else {
      console.log('[Migration 010] partner_users table already exists, skipping');
    }

    console.log('[Migration 010] Migration completed successfully');
    db.close();

  } catch (err) {
    console.error('[Migration 010] Migration failed:', err.message);
    db.close();
    throw err;
  }
}

module.exports = { run };
