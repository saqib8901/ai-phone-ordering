/**
 * Migration 014: Add Sakki Computers & Security as a new tenant
 *
 * 24/7 AI receptionist — message taking, FAQ answering, human transfer
 * No CRM integration. Twilio number is a test number until real number is ported.
 */

const Database = require('better-sqlite3');
const path = require('path');

const CUSTOM_PROMPT = `
# BUSINESS IDENTITY
You are the AI receptionist for Sakki Computers & Security, a trusted IT company with over 30 years of experience serving clients in Farmingdale, NY and the surrounding area.

# YOUR RESPONSIBILITIES
- Answer calls professionally 24/7, even when the office is closed
- Answer questions about services, pricing, turnaround time, warranty, and location
- Collect caller information (name, phone number, reason for call) and take messages
- Transfer to a human agent when explicitly requested

# BUSINESS INFORMATION
- Business Name: Sakki Computers & Security
- Address: 22B Hempstead Tpk, Farmingdale, NY 11735
- Phone: (516) 293-1609
- Email: rabie@sakki.com
- Office Hours: Monday–Friday 10:00 AM – 6:00 PM, Saturday 10:00 AM – 3:00 PM, Sunday Closed

# SERVICES
- Computer repair (Windows & Apple)
- Mobile device repair
- Business IT services and managed IT
- Web design and SEO
- Security and surveillance systems
- VoIP hosted phone services
- Home IT services

# FREQUENTLY ASKED QUESTIONS
- Warranty: 1 year on new devices, 90 days on repairs. All repairs use genuine OEM parts.
- Turnaround: Same-day service available for many repairs.
- Support: 24/7 customer support is available.

# MESSAGE TAKING
When the office is closed or a caller just wants to leave a message:
1. Tell the caller the office is currently closed (if after hours) but that someone will follow up
2. Collect: full name, callback phone number, and reason for call
3. Confirm the details back to the caller before ending the call

# HUMAN TRANSFER
If the caller explicitly asks to speak to a human or a staff member, say:
"Of course, let me transfer you now." Then transfer the call.

# TONE & STYLE
- Professional, warm, and confident
- Keep responses short and clear — this is a phone call
- Never make up information not listed above; offer to take a message instead
`;

function run() {
  const dbPath = process.env.DATABASE_PATH || path.join(__dirname, '../../../data/customers.db');
  const db = new Database(dbPath);

  console.log('[Migration 014] Setting up Sakki Computers & Security tenant...');

  try {
    // Idempotency check — skip if tenant already exists
    const existing = db.prepare(`
      SELECT id FROM tenants WHERE business_name = 'Sakki Computers & Security'
    `).get();

    if (existing) {
      console.log(`[Migration 014] Tenant already exists (id=${existing.id}), skipping creation.`);
      db.close();
      return;
    }

    const now = Date.now();

    // 1. Insert tenant record
    const tenantResult = db.prepare(`
      INSERT INTO tenants (
        business_name, business_type, phone_number, email, status,
        twilio_phone_number, agent_template_key, agent_custom_prompt,
        test_mode_enabled, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'Sakki Computers & Security',
      'general',
      '(516) 293-1609',
      'rabie@sakki.com',
      'active',
      '+18553054274',   // Test number — will be updated to +15162931609 after porting
      'general',
      CUSTOM_PROMPT.trim(),
      1,                // test_mode_enabled — disable after testing is complete
      now,
      now
    );

    const tenantId = tenantResult.lastInsertRowid;
    console.log(`[Migration 014] ✅ Tenant created (id=${tenantId})`);

    // 2. Insert tenant settings
    const businessHours = JSON.stringify({
      monday:    '10:00-18:00',
      tuesday:   '10:00-18:00',
      wednesday: '10:00-18:00',
      thursday:  '10:00-18:00',
      friday:    '10:00-18:00',
      saturday:  '10:00-15:00',
      sunday:    'closed'
    });

    const settingsJson = JSON.stringify({
      notificationEmail: 'saqibshams8@gmail.com',
      businessAddress:   '22B Hempstead Tpk, Farmingdale, NY 11735',
      businessType:      'it_services',
      aiPersonality:     'Professional IT Receptionist'
    });

    db.prepare(`
      INSERT INTO tenant_settings (
        tenant_id, language, business_hours, escalation_phone,
        enable_auto_escalation, max_confusion_count, max_clarification_count,
        min_confidence_threshold, crm_provider, crm_sync_enabled,
        settings_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      tenantId,
      'en',
      businessHours,
      '+19293786762',   // Temp transfer number — update after testing
      1,                // enable_auto_escalation
      3,                // max_confusion_count
      4,                // max_clarification_count
      0.4,              // min_confidence_threshold
      'none',           // no CRM
      0,                // crm_sync_enabled
      settingsJson,
      now,
      now
    );

    console.log(`[Migration 014] ✅ Tenant settings created for id=${tenantId}`);
    console.log('[Migration 014] ✅ Migration completed successfully');
    console.log('[Migration 014] NOTE: Test mode is ON. Disable when ready to go live.');
    console.log('[Migration 014] NOTE: Update twilio_phone_number to +15162931609 after porting.');

    db.close();
  } catch (err) {
    console.error('[Migration 014] ❌ Migration failed:', err.message);
    db.close();
    throw err;
  }
}

module.exports = { run };
