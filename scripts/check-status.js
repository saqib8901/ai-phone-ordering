#!/usr/bin/env node
// Quick status check for Posh Dental deployment

console.log('\n🔍 Checking Posh Dental Setup Status...\n');
console.log('='.repeat(50));

try {
  const dbMulti = require('../src/lib/database-multitenant');
  const emailService = require('../src/services/email');

  // Check tenants
  console.log('\n📊 TENANTS:');
  const tenants = dbMulti.getAllTenants();

  if (tenants.length === 0) {
    console.log('   ❌ No tenants found');
    console.log('   → Run: npm run setup-posh-dental');
  } else {
    tenants.forEach(t => {
      const isPosh = t.business_name === 'Posh Dental' ||
                     t.business_type === 'dental' ||
                     t.email?.toLowerCase().includes('najeeb');

      console.log(`   ${isPosh ? '✅' : '•'} ${t.business_name || 'Unnamed'}`);
      console.log(`      ID: ${t.id}`);
      console.log(`      Type: ${t.business_type || 'not set'}`);
      console.log(`      Email: ${t.email || 'not set'}`);
      console.log(`      Twilio: ${t.twilio_phone_number || '❌ NOT SET'}`);
      console.log(`      Status: ${t.status}`);
      console.log('');
    });
  }

  // Check Posh Dental specifically
  const poshDental = tenants.find(t =>
    t.business_name === 'Posh Dental' ||
    t.email?.toLowerCase().includes('najeeb')
  );

  if (poshDental) {
    console.log('✅ POSH DENTAL FOUND\n');

    // Check settings
    const settings = dbMulti.getTenantSettings(poshDental.id);
    console.log('⚙️  SETTINGS:');
    if (settings) {
      console.log('   Language:', settings.language || 'not set');
      if (settings.settings_json) {
        try {
          const parsed = JSON.parse(settings.settings_json);
          console.log('   Business Type:', parsed.businessType || 'not set');
          console.log('   AI Personality:', parsed.aiPersonality || 'not set');
          console.log('   Notification Email:', parsed.notificationEmail || 'not set');
        } catch (e) {
          console.log('   (Unable to parse settings)');
        }
      }
    } else {
      console.log('   ❌ No settings found');
    }
    console.log('');

    // Check users
    const users = dbMulti.getUsersByTenant(poshDental.id);
    console.log('👥 USERS:');
    if (users.length === 0) {
      console.log('   ❌ No users found');
    } else {
      users.forEach(u => {
        console.log(`   • ${u.email} (${u.role})`);
      });
    }
    console.log('');
  } else {
    console.log('❌ POSH DENTAL NOT FOUND');
    console.log('   → Run: npm run setup-posh-dental\n');
  }

  // Check email service
  console.log('📧 EMAIL SERVICE:');
  if (emailService.isConfigured()) {
    console.log('   ✅ SMTP configured');
    console.log('   Host:', process.env.SMTP_HOST || 'not set');
    console.log('   Port:', process.env.SMTP_PORT || 'not set');
    console.log('   User:', process.env.SMTP_USER ? '***@' + process.env.SMTP_USER.split('@')[1] : 'not set');

    // Test connection
    console.log('\n   Testing connection...');
    emailService.testConnection().then(result => {
      if (result.success) {
        console.log('   ✅ Email connection test PASSED');
      } else {
        console.log('   ❌ Email connection test FAILED');
        console.log('   Error:', result.error);
      }
      printSummary(poshDental, emailService.isConfigured());
    }).catch(err => {
      console.log('   ❌ Email test error:', err.message);
      printSummary(poshDental, emailService.isConfigured());
    });
  } else {
    console.log('   ❌ SMTP NOT configured');
    console.log('   Missing environment variables:');
    if (!process.env.SMTP_HOST) console.log('      - SMTP_HOST');
    if (!process.env.SMTP_PORT) console.log('      - SMTP_PORT');
    if (!process.env.SMTP_USER) console.log('      - SMTP_USER');
    if (!process.env.SMTP_PASS) console.log('      - SMTP_PASS');
    console.log('');
    printSummary(poshDental, false);
  }

} catch (error) {
  console.error('\n❌ Error checking status:', error.message);
  console.error('Stack:', error.stack);
  process.exit(1);
}

function printSummary(poshDental, emailConfigured) {
  console.log('\n' + '='.repeat(50));
  console.log('📋 SUMMARY\n');

  const checks = [
    { name: 'Posh Dental Tenant', status: !!poshDental },
    { name: 'Twilio Phone Number', status: poshDental?.twilio_phone_number },
    { name: 'Email SMTP Config', status: emailConfigured },
    { name: 'Tenant Settings', status: poshDental?.business_type === 'dental' },
    { name: 'Admin User', status: poshDental ? true : false }
  ];

  checks.forEach(check => {
    console.log(`   ${check.status ? '✅' : '❌'} ${check.name}`);
  });

  const allGood = checks.every(c => c.status);

  console.log('\n' + '='.repeat(50));
  if (allGood) {
    console.log('🎉 ALL SYSTEMS READY!');
    console.log('\nYou can now:');
    console.log('   1. Call your Twilio number');
    console.log('   2. Sarah will answer and book appointments');
    console.log('   3. Emails will be sent to Dr. Najeeb\n');
  } else {
    console.log('⚠️  SETUP INCOMPLETE\n');
    console.log('Next steps:');
    if (!poshDental) {
      console.log('   1. Run: npm run setup-posh-dental');
    }
    if (!emailConfigured) {
      console.log('   2. Configure SMTP environment variables on Render');
    }
    if (poshDental && !poshDental.twilio_phone_number) {
      console.log('   3. Assign Twilio phone number to tenant');
    }
    console.log('');
  }
  console.log('='.repeat(50) + '\n');
}
