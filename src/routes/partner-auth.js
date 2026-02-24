// src/routes/partner-auth.js
// Authentication routes for partner dashboard users

const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const { db } = require('../lib/database-multitenant');
const { verifyToken } = require('../lib/jwt');
const { requirePartnerAuth } = require('../middleware/partner-auth');

const JWT_SECRET = process.env.JWT_SECRET || 'CHANGE_THIS_IN_PRODUCTION';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '24h';

/**
 * POST /api/partner/auth/login
 * Partner user login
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

    // Look up user in partner_users table
    const user = db.prepare(`
      SELECT * FROM partner_users WHERE email = ?
    `).get(email.toLowerCase());

    if (!user || user.status !== 'active') {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password'
      });
    }

    // Verify password with bcrypt
    const validPassword = await bcrypt.compare(password, user.password_hash);

    if (!validPassword) {
      return res.status(401).json({
        success: false,
        error: 'Invalid email or password'
      });
    }

    // Get organization info
    const organization = db.prepare(`
      SELECT * FROM partner_organizations WHERE id = ?
    `).get(user.organization_id);

    if (!organization || organization.status !== 'active') {
      return res.status(403).json({
        success: false,
        error: 'Organization is not active'
      });
    }

    // Update last login
    db.prepare(`
      UPDATE partner_users SET last_login = ? WHERE id = ?
    `).run(Date.now(), user.id);

    // Generate JWT with partner payload
    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        role: 'partner',
        organizationId: user.organization_id
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        organizationId: user.organization_id,
        organization: {
          id: organization.id,
          name: organization.name
        }
      }
    });

  } catch (error) {
    console.error('[Partner Auth] Login error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * GET /api/partner/auth/me
 * Get current partner user info (requires partner auth)
 */
router.get('/me', requirePartnerAuth, (req, res) => {
  try {
    const user = db.prepare(`
      SELECT id, organization_id, email, full_name, role, status, last_login, created_at
      FROM partner_users WHERE id = ?
    `).get(req.partnerUser.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        error: 'User not found'
      });
    }

    const organization = db.prepare(`
      SELECT id, name, slug, status FROM partner_organizations WHERE id = ?
    `).get(user.organization_id);

    res.json({
      success: true,
      user: {
        id: user.id,
        email: user.email,
        fullName: user.full_name,
        role: user.role,
        organizationId: user.organization_id,
        organization: organization ? {
          id: organization.id,
          name: organization.name
        } : null
      }
    });

  } catch (error) {
    console.error('[Partner Auth] Get user error:', error);
    res.status(500).json({
      success: false,
      error: 'Internal server error'
    });
  }
});

/**
 * GET /api/partner/auth/verify
 * Verify partner JWT token validity
 */
router.get('/verify', requirePartnerAuth, (req, res) => {
  res.json({
    success: true,
    user: {
      id: req.partnerUser.id,
      email: req.partnerUser.email,
      role: req.partnerUser.role,
      organizationId: req.partnerUser.organizationId
    }
  });
});

module.exports = router;
