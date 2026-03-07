// src/routes/auth.js
const express = require('express');
const router = express.Router();
const dbMulti = require('../lib/database-multitenant');
const { generateToken } = require('../lib/jwt');
const { requireAuth } = require('../middleware/auth');
const db = require('../lib/database');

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
      // Add diagnostic logging to understand why login failed
      const userExists = dbMulti.getUserByEmail(email);
      if (userExists) {
        console.error('[Auth] Login failed: Password incorrect or user inactive', {
          email,
          status: userExists.status,
          role: userExists.role
        });
      } else {
        console.error('[Auth] Login failed: User not found', { email });
      }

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
 * GET /api/auth/debug
 * Debug endpoint to check system health (TEMPORARY - remove after fixing)
 */
router.get('/debug', (req, res) => {
  try {
    const adminExists = dbMulti.getUserByEmail('admin@demo.com');
    const businessExists = dbMulti.getUserByEmail('business@demo.com');

    // Get database counts
    const usersCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
    const tenantsCount = db.prepare('SELECT COUNT(*) as count FROM tenants').get().count;

    res.json({
      success: true,
      jwt: {
        configured: !!process.env.JWT_SECRET,
        secret: process.env.JWT_SECRET ? 'SET (hidden)' : 'USING DEFAULT - INSECURE!',
        expiresIn: process.env.JWT_EXPIRES_IN || '24h'
      },
      demoUsers: {
        adminExists: !!adminExists,
        businessExists: !!businessExists,
        adminStatus: adminExists ? adminExists.status : null,
        businessStatus: businessExists ? businessExists.status : null
      },
      database: {
        usersCount,
        tenantsCount
      },
      environment: {
        nodeEnv: process.env.NODE_ENV || 'development',
        twilioValidate: process.env.TWILIO_VALIDATE === 'true',
        twilioIpAllowlist: process.env.TWILIO_IP_ALLOWLIST === 'true'
      }
    });
  } catch (error) {
    console.error('[Auth] Debug endpoint error:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * POST /api/auth/test-login
 * Test login endpoint with detailed diagnostics (TEMPORARY)
 */
router.post('/test-login', async (req, res) => {
  try {
    const { email, password } = req.body;

    console.log('[Test Login] Attempting login for:', email);

    // Check if user exists
    const userExists = dbMulti.getUserByEmail(email);
    console.log('[Test Login] User exists:', !!userExists);
    if (userExists) {
      console.log('[Test Login] User status:', userExists.status);
      console.log('[Test Login] User role:', userExists.role);
      console.log('[Test Login] User tenant_id:', userExists.tenant_id);
    }

    // Try to verify
    const user = await dbMulti.verifyUser(email, password);
    console.log('[Test Login] Verification result:', !!user);

    if (user) {
      const token = generateToken(user);
      res.json({
        success: true,
        message: 'Login test successful ✅',
        user: {
          id: user.id,
          email: user.email,
          role: user.role,
          tenantId: user.tenant_id
        },
        token
      });
    } else {
      res.status(401).json({
        success: false,
        message: 'Login test failed ❌',
        diagnostics: {
          userExists: !!userExists,
          userStatus: userExists ? userExists.status : null,
          userRole: userExists ? userExists.role : null,
          possibleIssues: [
            !userExists ? 'User does not exist in database' : null,
            userExists && userExists.status !== 'active' ? 'User status is not active' : null,
            userExists && userExists.status === 'active' ? 'Password incorrect or bcrypt verification failed' : null
          ].filter(Boolean)
        }
      });
    }
  } catch (error) {
    console.error('[Test Login] Error:', error);
    res.status(500).json({
      success: false,
      error: error.message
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
    // Wait briefly for DB commit to complete (SQLite WAL mode)
    await new Promise(resolve => setTimeout(resolve, 50));

    const user = dbMulti.getUserById(userId);

    if (!user) {
      console.error('[Auth] Signup: User not found after creation. UserId:', userId);
      return res.status(500).json({
        success: false,
        error: 'Account created but login failed. Please try logging in manually with your email and password.'
      });
    }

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
  const tenant = req.user.tenantId ? dbMulti.getTenant(req.user.tenantId) : null;
  res.json({
    success: true,
    user: {
      id: req.user.id,
      email: req.user.email,
      role: req.user.role,
      tenantId: req.user.tenantId,
      businessType: tenant?.business_type || null,
      tenant: tenant ? {
        id: tenant.id,
        businessName: tenant.business_name,
        businessType: tenant.business_type,
      } : null,
    }
  });
});

/**
 * PUT /api/auth/update-email
 * Update user email
 */
router.put('/update-email', requireAuth, async (req, res) => {
  try {
    const { newEmail } = req.body;

    if (!newEmail) {
      return res.status(400).json({
        success: false,
        error: 'New email is required'
      });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(newEmail)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid email format'
      });
    }

    // Check if email already exists
    const existingUser = dbMulti.getUserByEmail(newEmail);
    if (existingUser && existingUser.id !== req.user.id) {
      return res.status(409).json({
        success: false,
        error: 'Email already in use'
      });
    }

    // Update email in database
    const db = require('../lib/database');
    const stmt = db.db.prepare('UPDATE users SET email = ?, updated_at = ? WHERE id = ?');
    stmt.run(newEmail.toLowerCase(), Date.now(), req.user.id);

    // Log activity
    dbMulti.logActivity({
      tenantId: req.user.tenantId,
      userId: req.user.id,
      action: 'email_updated',
      resourceType: 'user',
      resourceId: req.user.id,
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: 'Email updated successfully'
    });

  } catch (error) {
    console.error('[Auth] Update email error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * PUT /api/auth/update-password
 * Update user password
 */
router.put('/update-password', requireAuth, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;

    if (!currentPassword || !newPassword) {
      return res.status(400).json({
        success: false,
        error: 'Current password and new password are required'
      });
    }

    // Validate new password strength
    if (newPassword.length < 8) {
      return res.status(400).json({
        success: false,
        error: 'New password must be at least 8 characters long'
      });
    }

    // Get current user with password hash
    const db = require('../lib/database');
    const user = db.db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
    }

    // Verify current password
    const bcrypt = require('bcrypt');
    const validPassword = await bcrypt.compare(currentPassword, user.password_hash);

    if (!validPassword) {
      return res.status(401).json({
        success: false,
        error: 'Current password is incorrect'
      });
    }

    // Hash new password
    const newPasswordHash = await bcrypt.hash(newPassword, 10);

    // Update password in database
    const stmt = db.db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?');
    stmt.run(newPasswordHash, Date.now(), req.user.id);

    // Log activity
    dbMulti.logActivity({
      tenantId: req.user.tenantId,
      userId: req.user.id,
      action: 'password_updated',
      resourceType: 'user',
      resourceId: req.user.id,
      ipAddress: req.ip
    });

    res.json({
      success: true,
      message: 'Password updated successfully'
    });

  } catch (error) {
    console.error('[Auth] Update password error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

module.exports = router;
