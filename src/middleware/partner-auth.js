// src/middleware/partner-auth.js
// Authentication middleware for partner dashboard users

const { verifyToken } = require('../lib/jwt');

/**
 * Middleware to require partner authentication (valid JWT with partner role)
 * Reads Authorization: Bearer <token>
 * Verifies JWT and checks decoded.role === 'partner'
 * Attaches decoded to req.partnerUser (NOT req.user to avoid conflicts)
 */
function requirePartnerAuth(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      error: 'No token provided. Please include Authorization: Bearer <token> header.'
    });
  }

  const token = authHeader.substring(7); // Remove 'Bearer ' prefix
  const decoded = verifyToken(token);

  if (!decoded) {
    return res.status(401).json({
      success: false,
      error: 'Invalid or expired token'
    });
  }

  if (decoded.role !== 'partner') {
    return res.status(403).json({
      success: false,
      error: 'Partner access required'
    });
  }

  // Attach to req.partnerUser (NOT req.user to avoid conflicts with admin auth)
  req.partnerUser = decoded;
  next();
}

module.exports = {
  requirePartnerAuth
};
