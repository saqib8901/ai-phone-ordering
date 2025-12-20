// src/routes/setup.js
const express = require('express');
const router = express.Router();
const dbMulti = require('../lib/database-multitenant');

/**
 * POST /api/setup/init
 * One-time setup to create initial admin and demo users
 * This should be called once after deployment
 */
router.post('/init', async (req, res) => {
  try {
    // Check if admin already exists
    const existingAdmin = dbMulti.getUserByEmail('admin@example.com');

    if (existingAdmin) {
      return res.json({
        success: true,
        message: 'Setup already completed',
        users: {
          admin: 'admin@example.com',
          demo: 'demo@restaurant.com'
        }
      });
    }

    // Create admin user
    const adminId = await dbMulti.createUser({
      tenantId: null,
      email: 'admin@example.com',
      password: 'admin123',
      fullName: 'Platform Administrator',
      role: 'admin'
    });

    // Create demo tenant
    const tenantId = dbMulti.createTenant({
      businessName: 'Demo Restaurant',
      businessType: 'restaurant',
      phoneNumber: '+1234567890',
      email: 'demo@restaurant.com',
      twilioPhoneNumber: '+1234567890'
    });

    // Create demo user
    const userId = await dbMulti.createUser({
      tenantId: tenantId,
      email: 'demo@restaurant.com',
      password: 'demo123',
      fullName: 'Demo User',
      role: 'user'
    });

    res.json({
      success: true,
      message: 'Setup completed successfully',
      users: {
        admin: {
          id: adminId,
          email: 'admin@example.com',
          password: 'admin123'
        },
        demo: {
          id: userId,
          email: 'demo@restaurant.com',
          password: 'demo123',
          tenantId: tenantId
        }
      }
    });

  } catch (error) {
    console.error('[Setup] Error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
