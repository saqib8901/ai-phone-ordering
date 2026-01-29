// src/lib/migrations/001_multi_tenant_enhancements.js
// Use base database directly to avoid circular dependency with prepared statements
const { db } = require('../database');

function run() {
  console.log('[Migration] Running multi-tenant enhancements...');

  try {
    // 1. Create phone_number_requests table
    db.exec(`
      CREATE TABLE IF NOT EXISTS phone_number_requests (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tenant_id INTEGER NOT NULL,
        requested_by_user_id INTEGER NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        request_notes TEXT,
        admin_notes TEXT,
        reviewed_by_admin_id INTEGER,
        reviewed_at INTEGER,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL,
        FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE,
        FOREIGN KEY (requested_by_user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (reviewed_by_admin_id) REFERENCES users(id) ON DELETE SET NULL
      );
    `);
    console.log('[Migration] Created phone_number_requests table');

    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_phone_requests_tenant ON phone_number_requests(tenant_id);
      CREATE INDEX IF NOT EXISTS idx_phone_requests_status ON phone_number_requests(status);
      CREATE INDEX IF NOT EXISTS idx_phone_requests_created ON phone_number_requests(created_at);
    `);
    console.log('[Migration] Created indexes for phone_number_requests');

    // 2. Create agent_templates table
    db.exec(`
      CREATE TABLE IF NOT EXISTS agent_templates (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        template_key TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        description TEXT NOT NULL,
        system_prompt_template TEXT NOT NULL,
        category TEXT,
        icon_name TEXT,
        is_active INTEGER DEFAULT 1,
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `);
    console.log('[Migration] Created agent_templates table');

    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_agent_templates_active ON agent_templates(is_active);
      CREATE INDEX IF NOT EXISTS idx_agent_templates_key ON agent_templates(template_key);
    `);
    console.log('[Migration] Created indexes for agent_templates');

    // 3. Create admin_notifications table
    db.exec(`
      CREATE TABLE IF NOT EXISTS admin_notifications (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        notification_type TEXT NOT NULL,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        related_resource_type TEXT,
        related_resource_id INTEGER,
        is_read INTEGER DEFAULT 0,
        read_at INTEGER,
        priority TEXT DEFAULT 'normal',
        action_url TEXT,
        created_at INTEGER NOT NULL
      );
    `);
    console.log('[Migration] Created admin_notifications table');

    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_admin_notifs_read ON admin_notifications(is_read);
      CREATE INDEX IF NOT EXISTS idx_admin_notifs_created ON admin_notifications(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_admin_notifs_type ON admin_notifications(notification_type);
    `);
    console.log('[Migration] Created indexes for admin_notifications');

    // 4. Add columns to tenants table (check if they exist first)
    const tenantColumns = db.prepare("PRAGMA table_info(tenants)").all();
    const hasAgentTemplate = tenantColumns.some(col => col.name === 'agent_template_key');

    if (!hasAgentTemplate) {
      db.exec(`
        ALTER TABLE tenants ADD COLUMN agent_template_key TEXT DEFAULT 'general';
        ALTER TABLE tenants ADD COLUMN agent_custom_prompt TEXT;
        ALTER TABLE tenants ADD COLUMN test_mode_enabled INTEGER DEFAULT 1;
        ALTER TABLE tenants ADD COLUMN test_calls_completed INTEGER DEFAULT 0;
        ALTER TABLE tenants ADD COLUMN go_live_at INTEGER;
      `);
      console.log('[Migration] Added new columns to tenants table');

      db.exec(`
        CREATE INDEX IF NOT EXISTS idx_tenants_agent_template ON tenants(agent_template_key);
        CREATE INDEX IF NOT EXISTS idx_tenants_test_mode ON tenants(test_mode_enabled);
      `);
      console.log('[Migration] Created indexes for new tenant columns');
    } else {
      console.log('[Migration] Tenant columns already exist, skipping');
    }

    // 5. Add columns to call_logs table (check if they exist first)
    const callLogColumns = db.prepare("PRAGMA table_info(call_logs)").all();
    const hasTestFlag = callLogColumns.some(col => col.name === 'is_test_call');

    if (!hasTestFlag) {
      db.exec(`
        ALTER TABLE call_logs ADD COLUMN is_test_call INTEGER DEFAULT 0;
        ALTER TABLE call_logs ADD COLUMN agent_template_used TEXT;
      `);
      console.log('[Migration] Added new columns to call_logs table');

      db.exec(`
        CREATE INDEX IF NOT EXISTS idx_call_logs_test ON call_logs(is_test_call);
        CREATE INDEX IF NOT EXISTS idx_call_logs_agent_template ON call_logs(agent_template_used);
      `);
      console.log('[Migration] Created indexes for new call_logs columns');
    } else {
      console.log('[Migration] Call log columns already exist, skipping');
    }

    // 6. Seed agent templates
    const now = Date.now();
    const templates = [
      {
        key: 'restaurant',
        name: 'Restaurant Receptionist',
        desc: 'Takes orders, answers menu questions, handles delivery and pickup',
        category: 'hospitality',
        icon: 'utensils',
        prompt: 'AI Agent Template - Restaurant Receptionist'
      },
      {
        key: 'dental',
        name: 'Dental Receptionist',
        desc: 'Books appointments, handles emergencies, collects patient information',
        category: 'medical',
        icon: 'tooth',
        prompt: 'AI Agent Template - Dental Receptionist'
      },
      {
        key: 'salon',
        name: 'Salon Booking Assistant',
        desc: 'Schedules haircuts, spa treatments, manages bookings',
        category: 'professional_services',
        icon: 'scissors',
        prompt: 'AI Agent Template - Salon Booking Assistant'
      },
      {
        key: 'general',
        name: 'General Business Receptionist',
        desc: 'Handles inquiries, transfers calls, takes messages',
        category: 'general',
        icon: 'building',
        prompt: 'AI Agent Template - General Business Receptionist'
      }
    ];

    const insertTemplate = db.prepare(`
      INSERT OR IGNORE INTO agent_templates
      (template_key, display_name, description, category, icon_name, system_prompt_template, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);

    let templatesInserted = 0;
    templates.forEach(t => {
      const result = insertTemplate.run(t.key, t.name, t.desc, t.category, t.icon, t.prompt, now, now);
      if (result.changes > 0) templatesInserted++;
    });

    console.log(`[Migration] Seeded ${templatesInserted} agent templates`);

    console.log('[Migration] ✅ Completed successfully');
    return { success: true };
  } catch (error) {
    console.error('[Migration] ❌ Error:', error);
    throw error;
  }
}

module.exports = { run };
