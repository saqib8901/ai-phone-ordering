#!/usr/bin/env node
// Quick script to assign Twilio number to Posh Dental tenant

const dbMulti = require('../src/lib/database-multitenant');

const TWILIO_NUMBER = '+18447100365';

console.log('\n🔧 Assigning Twilio Number to Posh Dental\n');
console.log('='.repeat(50));

try {
  // Find Posh Dental tenant
  const tenants = dbMulti.getAllTenants();
  console.log(`\nFound ${tenants.length} tenant(s) in database:`);

  tenants.forEach(t => {
    console.log(`  - ${t.business_name} (ID: ${t.id})`);
  });

  const poshDental = tenants.find(t =>
    t.business_name === 'Posh Dental' ||
    t.email?.toLowerCase().includes('najeeb')
  );

  if (!poshDental) {
    console.error('\n❌ Posh Dental tenant not found!');
    console.log('\n→ Run: npm run setup-posh-dental\n');
    process.exit(1);
  }

  console.log(`\n✅ Found Posh Dental tenant (ID: ${poshDental.id})`);
  console.log(`   Current phone: ${poshDental.twilio_phone_number || 'NOT SET'}`);

  // Update tenant with Twilio number
  dbMulti.updateTenant(poshDental.id, {
    ...poshDental,
    twilioPhoneNumber: TWILIO_NUMBER
  });

  console.log(`\n✅ Assigned Twilio number: ${TWILIO_NUMBER}`);

  // Verify
  const updated = dbMulti.getTenant(poshDental.id);
  console.log(`   Verified: ${updated.twilio_phone_number}`);

  console.log('\n' + '='.repeat(50));
  console.log('✅ SUCCESS! Phone number assigned');
  console.log('\n📞 Call this number to reach Sarah:');
  console.log(`   ${TWILIO_NUMBER}\n`);
  console.log('='.repeat(50) + '\n');

} catch (error) {
  console.error('\n❌ Error:', error.message);
  console.error(error.stack);
  process.exit(1);
}
