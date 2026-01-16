#!/usr/bin/env node
// scripts/force-create-demo-users.js
// Force recreate demo users even if they exist (for troubleshooting)

const dbMulti = require('../src/lib/database-multitenant');
const db = require('../src/lib/database');

async function forceCreateDemoUsers() {
  console.log('\n=== Force Create Demo Users ===');
  console.log('[Force Demo] Checking existing users...\n');

  try {
    // Delete existing demo users if they exist
    const adminExists = dbMulti.getUserByEmail('admin@demo.com');
    const businessExists = dbMulti.getUserByEmail('business@demo.com');

    if (adminExists) {
      console.log('[Force Demo] Found existing admin user, deleting...');
      db.prepare('DELETE FROM users WHERE email = ?').run('admin@demo.com');
      console.log('[Force Demo] ✅ Deleted admin@demo.com');
    }

    if (businessExists) {
      console.log('[Force Demo] Found existing business user, deleting...');
      db.prepare('DELETE FROM users WHERE email = ?').run('business@demo.com');
      console.log('[Force Demo] ✅ Deleted business@demo.com');
    }

    if (!adminExists && !businessExists) {
      console.log('[Force Demo] No existing demo users found');
    }

    console.log('\n[Force Demo] Creating fresh demo data...\n');

    // Check if demo tenant exists, create if not
    let demoTenantId = 1;
    const existingTenant = dbMulti.getTenant(1);

    if (!existingTenant) {
      console.log('[Force Demo] Creating demo tenant...');
      demoTenantId = dbMulti.createTenant({
        businessName: 'Demo Pizza Restaurant',
        businessType: 'restaurant',
        phoneNumber: '+1-555-DEMO-001',
        email: 'contact@demopizza.com',
        twilioPhoneNumber: null
      });
      console.log(`[Force Demo] ✅ Created demo tenant with ID: ${demoTenantId}`);
    } else {
      demoTenantId = existingTenant.id;
      console.log(`[Force Demo] ✅ Using existing demo tenant with ID: ${demoTenantId}`);
    }

    // Create admin user
    console.log('\n[Force Demo] Creating admin user...');
    const adminId = await dbMulti.createUser({
      tenantId: null, // Platform admin
      email: 'admin@demo.com',
      password: 'demo123',
      fullName: 'Demo Administrator',
      role: 'admin'
    });
    console.log(`[Force Demo] ✅ Created admin user with ID: ${adminId}`);

    // Create business user
    console.log('[Force Demo] Creating business user...');
    const businessId = await dbMulti.createUser({
      tenantId: demoTenantId,
      email: 'business@demo.com',
      password: 'demo123',
      fullName: 'Demo Business Owner',
      role: 'user'
    });
    console.log(`[Force Demo] ✅ Created business user with ID: ${businessId}`);

    // Wait a moment for DB commit
    console.log('\n[Force Demo] Waiting for database commit...');
    await new Promise(resolve => setTimeout(resolve, 100));

    // Test logins
    console.log('\n[Force Demo] Testing logins...\n');

    console.log('[Force Demo] Testing admin@demo.com login...');
    const adminTest = await dbMulti.verifyUser('admin@demo.com', 'demo123');
    if (adminTest) {
      console.log('[Force Demo] ✅ Admin login SUCCESS');
      console.log(`[Force Demo]    User ID: ${adminTest.id}, Role: ${adminTest.role}, Status: ${adminTest.status}`);
    } else {
      console.error('[Force Demo] ❌ Admin login FAILED');
    }

    console.log('\n[Force Demo] Testing business@demo.com login...');
    const businessTest = await dbMulti.verifyUser('business@demo.com', 'demo123');
    if (businessTest) {
      console.log('[Force Demo] ✅ Business login SUCCESS');
      console.log(`[Force Demo]    User ID: ${businessTest.id}, Role: ${businessTest.role}, Status: ${businessTest.status}`);
    } else {
      console.error('[Force Demo] ❌ Business login FAILED');
    }

    // Summary
    console.log('\n=== Summary ===');
    console.log('✅ Demo users forcefully recreated!\n');
    console.log('Demo Credentials:');
    console.log('=====================================');
    console.log('Admin User:');
    console.log('  Email: admin@demo.com');
    console.log('  Password: demo123');
    console.log('  Role: admin (full access)');
    console.log('');
    console.log('Business User:');
    console.log('  Email: business@demo.com');
    console.log('  Password: demo123');
    console.log('  Role: user (tenant-specific access)');
    console.log('=====================================');

    if (!adminTest || !businessTest) {
      console.error('\n⚠️  WARNING: Some logins failed! Check error logs above.');
      process.exit(1);
    }

  } catch (error) {
    console.error('\n❌ FAILED to create demo users:', error);
    console.error('Error details:', error.message);
    console.error('Stack trace:', error.stack);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  forceCreateDemoUsers()
    .then(() => {
      console.log('\n✅ Script completed successfully!');
      process.exit(0);
    })
    .catch(err => {
      console.error('\n❌ Script failed:', err);
      process.exit(1);
    });
}

module.exports = { forceCreateDemoUsers };
