// src/middleware/auth.js
// Authentication and authorization middleware

const { verifyToken } = require('../lib/jwt');

/**
 * Middleware to require authentication (valid JWT token)
 * Attaches user info to req.user if token is valid
 */
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  console.log('[DEBUG Auth] Incoming request:', {
    path: req.path,
    method: req.method,
    hasAuthHeader: !!authHeader,
    authHeaderPreview: authHeader ? authHeader.substring(0, 20) + '...' : null
  });

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    console.log('[DEBUG Auth] No token provided or invalid format');
    return res.status(401).json({
      success: false,
      error: 'No token provided. Please include Authorization: Bearer <token> header.'
    });
  }

  const token = authHeader.substring(7); // Remove 'Bearer ' prefix
  const decoded = verifyToken(token);

  if (!decoded) {
    console.log('[DEBUG Auth] Token verification failed');
    return res.status(401).json({
      success: false,
      error: 'Invalid or expired token'
    });
  }

  console.log('[DEBUG Auth] Token verified successfully:', {
    userId: decoded.id,
    email: decoded.email,
    role: decoded.role,
    tenantId: decoded.tenantId
  });

  // Attach user info to request for use in route handlers
  req.user = decoded;
  next();
}

/**
 * Middleware to require admin role
 * Must be used after requireAuth
 */
function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        error: 'Admin access required'
      });
    }
    next();
  });
}

/**
 * Optional auth - attaches user if token provided, but doesn't require it
 * Useful for endpoints that behave differently for authenticated users
 */
function optionalAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    const decoded = verifyToken(token);

    if (decoded) {
      req.user = decoded;
    }
  }

  next();
}

module.exports = {
  requireAuth,
  requireAdmin,
  optionalAuth
};
