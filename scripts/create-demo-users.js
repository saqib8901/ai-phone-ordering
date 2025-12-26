#!/usr/bin/env node
// scripts/create-demo-users.js
// Create demo users for testing the dashboard

const dbMulti = require('../src/lib/database-multitenant');

async function createDemoUsers() {
  console.log('[Demo Users] Creating demo users...');

  try {
    // Check if demo users already exist
    const existingAdmin = dbMulti.getUserByEmail('admin@demo.com');
    const existingBusiness = dbMulti.getUserByEmail('business@demo.com');

    if (existingAdmin && existingBusiness) {
      console.log('[Demo Users] Demo users already exist. Skipping creation.');
      console.log('\nDemo Credentials:');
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
      return;
    }

    // Create demo tenant (restaurant)
    let demoTenantId = 1;
    const existingTenant = dbMulti.getTenant(1);

    if (!existingTenant) {
      console.log('[Demo Users] Creating demo tenant...');
      demoTenantId = dbMulti.createTenant({
        businessName: 'Demo Pizza Restaurant',
        businessType: 'restaurant',
        phoneNumber: '+1-555-DEMO-001',
        email: 'contact@demopizza.com',
        twilioPhoneNumber: null // Can be set later
      });
      console.log(`[Demo Users] Created demo tenant with ID: ${demoTenantId}`);
    } else {
      demoTenantId = existingTenant.id;
      console.log(`[Demo Users] Using existing demo tenant with ID: ${demoTenantId}`);
    }

    // Create admin user (platform admin, no tenant)
    if (!existingAdmin) {
      console.log('[Demo Users] Creating admin user...');
      const adminId = await dbMulti.createUser({
        tenantId: null, // Platform admin, not tied to specific tenant
        email: 'admin@demo.com',
        password: 'demo123',
        fullName: 'Demo Administrator',
        role: 'admin'
      });
      console.log(`[Demo Users] Created admin user with ID: ${adminId}`);
    } else {
      console.log('[Demo Users] Admin user already exists');
    }

    // Create business user (tenant-specific)
    if (!existingBusiness) {
      console.log('[Demo Users] Creating business user...');
      const businessId = await dbMulti.createUser({
        tenantId: demoTenantId,
        email: 'business@demo.com',
        password: 'demo123',
        fullName: 'Demo Business Owner',
        role: 'user'
      });
      console.log(`[Demo Users] Created business user with ID: ${businessId}`);
    } else {
      console.log('[Demo Users] Business user already exists');
    }

    console.log('\n✅ Demo users created successfully!');
    console.log('\nDemo Credentials:');
    console.log('=====================================');
    console.log('Admin User:');
    console.log('  Email: admin@demo.com');
    console.log('  Password: demo123');
    console.log('  Role: admin (full access)');
    console.log('  Access: All tenants, all data, admin functions');
    console.log('');
    console.log('Business User:');
    console.log('  Email: business@demo.com');
    console.log('  Password: demo123');
    console.log('  Role: user (tenant-specific access)');
    console.log('  Access: Demo Pizza Restaurant tenant data only');
    console.log('=====================================');
    console.log('\nUse these credentials to test the Lovable.dev dashboard!');

  } catch (error) {
    console.error('[Demo Users] Error creating demo users:', error);
    process.exit(1);
  }
}

// Run if called directly
if (require.main === module) {
  createDemoUsers().then(() => {
    process.exit(0);
  }).catch(err => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { createDemoUsers };
