// src/routes/auth.js
const express = require('express');
const router = express.Router();
const dbMulti = require('../lib/database-multitenant');
const { generateToken } = require('../lib/jwt');
const { requireAuth } = require('../middleware/auth');

/**
 * POST /api/auth/login
 * User login
 */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: 'Email and password required'
      });
    }

    const user = await dbMulti.verifyUser(email, password);

    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password'
      });
    }

    // Get tenant information if user belongs to one
    let tenant = null;
    if (user.tenant_id) {
      tenant = dbMulti.getTenant(user.tenant_id);
    }

    // Log activity
    dbMulti.logActivity({
      tenantId: user.tenant_id,
      userId: user.id,
      action: 'login',
      ipAddress: req.ip
    });

    // Generate JWT token
    const token = generateToken(user);

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        tenantId: user.tenant_id,
        tenant: tenant ? {
          id: tenant.id,
          businessName: tenant.business_name,
          businessType: tenant.business_type
        } : null
      }
    });

  } catch (error) {
    console.error('[Auth] Login error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * POST /api/auth/signup
 * Public signup - Creates new tenant + owner user
 */
router.post('/signup', async (req, res) => {
  try {
    const {
      email,
      password,
      fullName,
      businessName,
      businessType = 'restaurant',
      phoneNumber
    } = req.body;

    // Validate required fields
    if (!email || !password || !fullName || !businessName || !phoneNumber) {
      return res.status(400).json({
        success: false,
        error: 'Email, password, full name, business name, and phone number are required'
      });
    }

    // Check if user already exists
    const existingUser = dbMulti.getUserByEmail(email);
    if (existingUser) {
      return res.status(409).json({
        success: false,
        error: 'User with this email already exists'
      });
    }

    // Create tenant (business)
    const tenantId = dbMulti.createTenant({
      businessName,
      businessType,
      phoneNumber,
      email,
      twilioPhoneNumber: null, // Will be assigned later by admin
      status: 'pending' // Requires admin approval
    });

    // Create owner user for this tenant
    const userId = await dbMulti.createUser({
      tenantId,
      email,
      password,
      fullName,
      role: 'owner' // Owner role for business creator
    });

    // Log signup activity
    dbMulti.logActivity({
      tenantId,
      userId,
      action: 'signup',
      ipAddress: req.ip,
      details: `New business signup: ${businessName}`
    });

    // Generate JWT token
    const user = dbMulti.getUserById(userId);
    const token = generateToken(user);

    res.status(201).json({
      success: true,
      message: 'Account created successfully. Pending admin approval.',
      token,
      user: {
        id: userId,
        email,
        fullName,
        role: 'owner',
        tenantId,
        tenant: {
          id: tenantId,
          businessName,
          businessType,
          status: 'pending'
        }
      }
    });

  } catch (error) {
    console.error('[Auth] Signup error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * POST /api/auth/register
 * Register new user (admin only for creating tenant users)
 */
router.post('/register', requireAuth, async (req, res) => {
  try {
    // Only admins or owners can create users
    if (req.user.role !== 'admin' && req.user.role !== 'owner') {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions'
      });
    }

    const { tenantId, email, password, fullName, role = 'user' } = req.body;

    if (!email || !password || !fullName) {
      return res.status(400).json({
        success: false,
        error: 'Email, password, and full name required'
      });
    }

    // If not admin, can only create users for their own tenant
    if (req.user.role !== 'admin' && tenantId !== req.user.tenantId) {
      return res.status(403).json({
        success: false,
        error: 'Can only create users for your own business'
      });
    }

    // Check if user already exists
    const existingUser = dbMulti.getUserByEmail(email);
    if (existingUser) {
      return res.status(409).json({
        success: false,
        error: 'User with this email already exists'
      });
    }

    // Create user
    const userId = await dbMulti.createUser({
      tenantId,
      email,
      password,
      fullName,
      role
    });

    res.status(201).json({
      success: true,
      userId,
      message: 'User created successfully'
    });

  } catch (error) {
    console.error('[Auth] Register error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * GET /api/auth/me
 * Get current user info from JWT token
 */
router.get('/me', requireAuth, async (req, res) => {
  try {
    // User info comes from JWT token (attached by requireAuth middleware)
    const user = dbMulti.getUserById(req.user.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
    }

    // Get tenant information if user belongs to one
    let tenant = null;
    if (user.tenant_id) {
      tenant = dbMulti.getTenant(user.tenant_id);
    }

    res.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        tenantId: user.tenant_id,
        tenant: tenant ? {
          id: tenant.id,
          businessName: tenant.business_name,
          businessType: tenant.business_type
        } : null
      }
    });

  } catch (error) {
    console.error('[Auth] Get user error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * GET /api/auth/verify
 * Verify JWT token validity
 */
router.get('/verify', requireAuth, (req, res) => {
  res.json({
    success: true,
    user: {
      id: req.user.id,
      email: req.user.email,
      role: req.user.role,
      tenantId: req.user.tenantId
    }
  });
});

module.exports = router;
