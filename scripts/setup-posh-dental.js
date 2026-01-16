#!/usr/bin/env node
// scripts/setup-posh-dental.js
// Setup script for Posh Dental tenant

const dbMulti = require('../src/lib/database-multitenant');

async function setupPoshDental() {
  console.log('\n=== Posh Dental Setup ===\n');
  console.log('Setting up Posh Dental tenant in the database...\n');

  try {
    // Check if Posh Dental tenant already exists
    const existingTenants = dbMulti.getAllTenants();
    const poshDentalExists = existingTenants.find(t =>
      t.business_name === 'Posh Dental' || t.email === 'Drnajlanajeeb@gmail.com'
    );

    if (poshDentalExists) {
      console.log('⚠️  Posh Dental tenant already exists!');
      console.log(`   Tenant ID: ${poshDentalExists.id}`);
      console.log(`   Business Name: ${poshDentalExists.business_name}`);
      console.log(`   Email: ${poshDentalExists.email}`);
      console.log(`   Twilio Number: ${poshDentalExists.twilio_phone_number || 'NOT SET'}\n`);

      // Check if user exists
      const existingUser = dbMulti.getUserByEmail('drnajlanajeeb@gmail.com');
      if (existingUser) {
        console.log('✅ Admin user already exists');
        console.log(`   Email: ${existingUser.email}`);
        console.log(`   Role: ${existingUser.role}\n`);
        console.log('Setup already complete. Use existing credentials to login.\n');
        return;
      } else {
        console.log('Creating admin user for existing tenant...\n');

        const userId = await dbMulti.createUser({
          tenantId: poshDentalExists.id,
          email: 'drnajlanajeeb@gmail.com',
          password: 'poshdental123',
          fullName: 'Dr. Najla Najeeb',
          role: 'owner'
        });

        console.log(`✅ Created admin user (ID: ${userId})\n`);
        console.log('=== Setup Complete ===');
        console.log('Login credentials:');
        console.log('  Email: drnajlanajeeb@gmail.com');
        console.log('  Password: poshdental123\n');
        return;
      }
    }

    // Create Posh Dental tenant
    console.log('[1/4] Creating Posh Dental tenant...');
    const tenantId = dbMulti.createTenant({
      businessName: 'Posh Dental',
      businessType: 'dental',
      phoneNumber: '(516) 265-7300',
      email: 'Drnajlanajeeb@gmail.com',
      twilioPhoneNumber: process.env.POSH_DENTAL_TWILIO_NUMBER || null,
      status: 'active'
    });
    console.log(`✅ Created Posh Dental tenant (ID: ${tenantId})\n`);

    // Create tenant settings (using settings_json for custom fields)
    console.log('[2/4] Configuring tenant settings...');
    dbMulti.createTenantSettings({
      tenantId,
      language: 'en',
      settingsJson: JSON.stringify({
        notificationEmail: 'Drnajlanajeeb@gmail.com',
        businessType: 'dental',
        aiPersonality: 'Sarah',
        languages: ['en', 'hi', 'ur'],
        emergencyPhone: '(516) 265-7300',
        address: '2900 Hempstead Turnpike, Suite #111, Levittown, NY 11756',
        hours: {
          monday: '9:30 AM - 6:00 PM',
          tuesday: '9:30 AM - 6:00 PM',
          wednesday: '9:30 AM - 6:00 PM',
          thursday: '9:30 AM - 6:00 PM',
          friday: '9:30 AM - 6:00 PM',
          saturday: '9:30 AM - 3:00 PM',
          sunday: 'Closed'
        }
      })
    });
    console.log('✅ Tenant settings configured\n');

    // Create admin user
    console.log('[3/4] Creating admin user...');
    const userId = await dbMulti.createUser({
      tenantId,
      email: 'drnajlanajeeb@gmail.com',
      password: 'poshdental123',
      fullName: 'Dr. Najla Najeeb',
      role: 'owner'
    });
    console.log(`✅ Created admin user (ID: ${userId})\n`);

    // Test email service configuration
    console.log('[4/4] Checking email service configuration...');
    const emailService = require('../src/services/email');
    if (emailService.isConfigured()) {
      console.log('✅ Email service is configured\n');
      const testResult = await emailService.testConnection();
      if (testResult.success) {
        console.log('✅ Email connection test PASSED\n');
      } else {
        console.warn('⚠️  Email connection test FAILED:', testResult.error);
        console.warn('   Emails will not be sent until SMTP is configured\n');
      }
    } else {
      console.warn('⚠️  Email service NOT configured');
      console.warn('   Set SMTP environment variables to enable email notifications:');
      console.warn('   - SMTP_HOST (e.g., smtp.gmail.com)');
      console.warn('   - SMTP_PORT (e.g., 587)');
      console.warn('   - SMTP_USER (your email)');
      console.warn('   - SMTP_PASS (your app password)\n');
    }

    // Summary
    console.log('=== Posh Dental Setup Complete ===\n');
    console.log('Tenant Details:');
    console.log('=====================================');
    console.log(`Tenant ID: ${tenantId}`);
    console.log('Business Name: Posh Dental');
    console.log('Email: Drnajlanajeeb@gmail.com');
    console.log('Phone: (516) 265-7300');
    console.log(`Twilio Number: ${process.env.POSH_DENTAL_TWILIO_NUMBER || 'NOT SET - Please configure'}`);
    console.log('Status: Active\n');

    console.log('Login Credentials:');
    console.log('=====================================');
    console.log('Email: drnajlanajeeb@gmail.com');
    console.log('Password: poshdental123');
    console.log('Role: Owner (full access)\n');

    console.log('Next Steps:');
    console.log('=====================================');
    console.log('1. Set POSH_DENTAL_TWILIO_NUMBER environment variable');
    console.log('2. Configure SMTP settings for email notifications');
    console.log('3. Test the system by calling the Twilio number');
    console.log('4. Login to dashboard with the credentials above\n');

    console.log('AI Receptionist: "Sarah"');
    console.log('Personality: Professional, warm, "posh"');
    console.log('Languages: English, Hindi, Urdu\n');

  } catch (error) {
    console.error('\n❌ Setup failed:', error.message);
    console.error('Error details:', error.stack);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  setupPoshDental()
    .then(() => {
      console.log('✅ Setup script completed successfully!\n');
      process.exit(0);
    })
    .catch(err => {
      console.error('❌ Setup script failed:', err);
      process.exit(1);
    });
}

module.exports = { setupPoshDental };
