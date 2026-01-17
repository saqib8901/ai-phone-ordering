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

/**
 * POST /api/setup/assign-twilio-number
 * Assign Twilio number to Posh Dental tenant
 */
router.post('/assign-twilio-number', async (req, res) => {
  try {
    const twilioNumber = '+18447100365';

    // Find Posh Dental tenant
    const tenants = dbMulti.getAllTenants();
    const poshDental = tenants.find(t =>
      t.business_name === 'Posh Dental' ||
      t.email?.toLowerCase().includes('najeeb')
    );

    if (!poshDental) {
      return res.status(404).json({
        success: false,
        error: 'Posh Dental tenant not found. Run setup-posh-dental first.',
        hint: 'POST /api/setup/posh-dental'
      });
    }

    // Update tenant with Twilio number
    dbMulti.updateTenant(poshDental.id, {
      ...poshDental,
      twilioPhoneNumber: twilioNumber
    });

    // Verify
    const updated = dbMulti.getTenant(poshDental.id);

    res.json({
      success: true,
      message: 'Twilio number assigned successfully',
      tenant: {
        id: updated.id,
        name: updated.business_name,
        twilioNumber: updated.twilio_phone_number
      },
      nextStep: `Call ${twilioNumber} to test Sarah!`
    });

  } catch (error) {
    console.error('[Setup] Assign number error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/setup/posh-dental
 * Create Posh Dental tenant and admin user
 */
router.post('/posh-dental', async (req, res) => {
  try {
    // Check if already exists
    const existing = dbMulti.getAllTenants().find(t =>
      t.business_name === 'Posh Dental'
    );

    if (existing) {
      const user = dbMulti.getUserByEmail('drnajlanajeeb@gmail.com');
      return res.json({
        success: true,
        message: 'Posh Dental already exists',
        tenant: {
          id: existing.id,
          name: existing.business_name,
          twilioNumber: existing.twilio_phone_number || 'NOT SET'
        },
        user: user ? {
          email: user.email,
          role: user.role
        } : null,
        nextStep: 'POST /api/setup/assign-twilio-number'
      });
    }

    // Create tenant
    const tenantId = dbMulti.createTenant({
      businessName: 'Posh Dental',
      businessType: 'dental',
      phoneNumber: '(516) 265-7300',
      email: 'Drnajlanajeeb@gmail.com',
      twilioPhoneNumber: null,
      status: 'active'
    });

    // Create settings
    dbMulti.createTenantSettings({
      tenantId,
      language: 'en',
      settingsJson: JSON.stringify({
        notificationEmail: 'Drnajlanajeeb@gmail.com',
        businessType: 'dental',
        aiPersonality: 'Sarah',
        languages: ['en', 'hi', 'ur']
      })
    });

    // Create admin user
    const userId = await dbMulti.createUser({
      tenantId,
      email: 'drnajlanajeeb@gmail.com',
      password: 'poshdental123',
      fullName: 'Dr. Najla Najeeb',
      role: 'owner'
    });

    res.json({
      success: true,
      message: 'Posh Dental created successfully',
      tenant: {
        id: tenantId,
        name: 'Posh Dental'
      },
      user: {
        id: userId,
        email: 'drnajlanajeeb@gmail.com',
        password: 'poshdental123',
        role: 'owner'
      },
      nextStep: 'POST /api/setup/assign-twilio-number'
    });

  } catch (error) {
    console.error('[Setup] Posh Dental error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;
