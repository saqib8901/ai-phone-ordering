// scripts/create-admin.js
// Run this to create an initial admin user
const dbMulti = require('../src/lib/database-multitenant');

async function createAdmin() {
  try {
    console.log('Creating admin user...');

    // Check if admin already exists
    const existingAdmin = dbMulti.getUserByEmail('admin@example.com');

    if (existingAdmin) {
      console.log('✅ Admin user already exists');
      console.log('Email: admin@example.com');
      console.log('Password: admin123');
      return;
    }

    // Create admin user
    const adminId = await dbMulti.createUser({
      tenantId: null, // No tenant - platform admin
      email: 'admin@example.com',
      password: 'admin123',
      fullName: 'Platform Administrator',
      role: 'admin'
    });

    console.log('✅ Admin user created successfully!');
    console.log('Email: admin@example.com');
    console.log('Password: admin123');
    console.log('User ID:', adminId);
    console.log('\nIMPORTANT: Change this password after first login!');

  } catch (error) {
    console.error('Error creating admin:', error);
    process.exit(1);
  }
}

createAdmin();
