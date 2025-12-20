// scripts/create-demo-tenant.js
// Run this to create a demo tenant with a user
const dbMulti = require('../src/lib/database-multitenant');

async function createDemoTenant() {
  try {
    console.log('Creating demo tenant...');

    // Check if demo tenant already exists
    const existingTenant = dbMulti.getTenantByPhone('+1234567890');

    if (existingTenant) {
      console.log('✅ Demo tenant already exists');
      console.log('Business:', existingTenant.business_name);
      console.log('Tenant ID:', existingTenant.id);

      // Check for user
      const users = dbMulti.getUsersByTenant(existingTenant.id);
      if (users.length > 0) {
        console.log('User email:', users[0].email);
        console.log('Password: demo123');
      }
      return;
    }

    // Create demo tenant
    const tenantId = dbMulti.createTenant({
      businessName: 'Demo Restaurant',
      businessType: 'restaurant',
      phoneNumber: '+1234567890',
      email: 'demo@restaurant.com',
      twilioPhoneNumber: '+1234567890'
    });

    console.log('✅ Demo tenant created!');
    console.log('Business: Demo Restaurant');
    console.log('Tenant ID:', tenantId);

    // Create user for this tenant
    const userId = await dbMulti.createUser({
      tenantId: tenantId,
      email: 'demo@restaurant.com',
      password: 'demo123',
      fullName: 'Demo User',
      role: 'user'
    });

    console.log('✅ Demo user created!');
    console.log('Email: demo@restaurant.com');
    console.log('Password: demo123');
    console.log('User ID:', userId);

  } catch (error) {
    console.error('Error creating demo tenant:', error);
    process.exit(1);
  }
}

createDemoTenant();
