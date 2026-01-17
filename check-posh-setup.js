#!/usr/bin/env node
// Quick script to check Posh Dental setup

const dbMulti = require('./src/lib/database-multitenant');
const db = require('./src/lib/database');

console.log('=== Checking Posh Dental Setup ===\n');

// Check all tenants
const tenants = dbMulti.getAllTenants();
console.log('All tenants in database:');
tenants.forEach(t => {
  console.log(`  - ID: ${t.id}, Name: ${t.business_name}, Phone: ${t.twilio_phone_number || 'NOT SET'}, Email: ${t.email}`);
});

console.log('\n--- Looking for Posh Dental ---');
const poshDental = tenants.find(t =>
  t.business_name?.toLowerCase().includes('posh') ||
  t.email?.toLowerCase().includes('najeeb')
);

if (poshDental) {
  console.log('✅ Posh Dental tenant found!');
  console.log(`   ID: ${poshDental.id}`);
  console.log(`   Name: ${poshDental.business_name}`);
  console.log(`   Type: ${poshDental.business_type}`);
  console.log(`   Phone: ${poshDental.phone_number}`);
  console.log(`   Email: ${poshDental.email}`);
  console.log(`   Twilio #: ${poshDental.twilio_phone_number || 'NOT CONFIGURED'}`);
  console.log(`   Status: ${poshDental.status}`);

  // Check settings
  const settings = dbMulti.getTenantSettings(poshDental.id);
  console.log('\n   Settings:', settings);

  // Check users
  const users = dbMulti.getUsersByTenant(poshDental.id);
  console.log('\n   Users:');
  users.forEach(u => {
    console.log(`     - ${u.email} (${u.role})`);
  });
} else {
  console.log('❌ Posh Dental tenant NOT FOUND');
  console.log('\nRun: npm run setup-posh-dental');
}

console.log('\n--- Email Service Check ---');
const emailService = require('./src/services/email');
if (emailService.isConfigured()) {
  console.log('✅ Email service configured');
} else {
  console.log('❌ Email service NOT configured');
  console.log('   Need SMTP_HOST, SMTP_USER, SMTP_PASS environment variables');
}
