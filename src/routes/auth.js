// src/routes/auth.js
const express = require('express');
const router = express.Router();
const dbMulti = require('../lib/database-multitenant');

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
    console.error('[Auth] Login error:', error);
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
router.post('/register', async (req, res) => {
  try {
    const { tenantId, email, password, fullName, role = 'user' } = req.body;

    if (!email || !password || !fullName) {
      return res.status(400).json({
        success: false,
        error: 'Email, password, and full name required'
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
 * Get current user info (would need session/JWT middleware in production)
 */
router.get('/me', async (req, res) => {
  try {
    // In production, get userId from JWT token or session
    const userId = req.query.userId || req.headers['x-user-id'];

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: 'Not authenticated'
      });
    }

    const user = dbMulti.getUserById(parseInt(userId));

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

module.exports = router;
