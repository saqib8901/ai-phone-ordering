// Twilio IP Allowlist Middleware
// Protects against bot attacks by only allowing requests from Twilio's IP ranges
// Updated list: https://www.twilio.com/docs/usage/webhooks/ip-addresses

const TWILIO_IP_RANGES = [
  // US East (Virginia)
  '54.172.60.0/23',
  '54.244.51.0/24',

  // US West (Oregon)
  '54.65.63.192/26',
  '54.169.127.128/26',

  // Europe (Ireland)
  '177.71.206.192/26',
  '54.171.127.192/26',

  // Asia Pacific (Singapore)
  '54.252.254.64/26',

  // South America (São Paulo)
  '177.71.206.192/26'
];

// Simple CIDR check (you can use 'ipaddr.js' for more robust checking)
function isIpInRange(ip, cidr) {
  const [range, bits] = cidr.split('/');
  const mask = ~(2 ** (32 - parseInt(bits)) - 1);

  const ipNum = ipToNumber(ip);
  const rangeNum = ipToNumber(range);

  return (ipNum & mask) === (rangeNum & mask);
}

function ipToNumber(ip) {
  return ip.split('.').reduce((acc, octet) => (acc << 8) + parseInt(octet), 0) >>> 0;
}

function isTwilioIP(ip) {
  // Allow localhost for development
  if (ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1') {
    return true;
  }

  // Check against Twilio IP ranges
  return TWILIO_IP_RANGES.some(range => isIpInRange(ip, range));
}

/**
 * Middleware to block requests not coming from Twilio IP addresses
 * CRITICAL: Prevents bot farms from hitting your Twilio webhooks
 */
function twilioIpAllowlist(req, res, next) {
  // Skip if explicitly disabled
  if (process.env.TWILIO_IP_ALLOWLIST === 'false' || process.env.TWILIO_IP_ALLOWLIST === '0') {
    return next();
  }

  // Skip in development mode unless explicitly enabled
  if (process.env.NODE_ENV !== 'production' && process.env.TWILIO_IP_ALLOWLIST !== 'true') {
    return next();
  }

  const clientIp = req.ip || req.connection.remoteAddress;

  if (!isTwilioIP(clientIp)) {
    console.error(`[Twilio IP Allowlist] BLOCKED non-Twilio IP: ${clientIp} trying to access ${req.path}`);
    console.log('[Twilio IP Allowlist] To disable this check, set TWILIO_IP_ALLOWLIST=false in environment variables');

    // Return TwiML error for Twilio endpoints
    if (req.path.startsWith('/twilio')) {
      return res.status(403).send(
        '<?xml version="1.0" encoding="UTF-8"?>' +
        '<Response><Say>Access denied.</Say><Hangup/></Response>'
      );
    }

    // Return JSON error for other endpoints
    return res.status(403).json({
      error: 'Forbidden',
      message: 'Access denied from unauthorized IP'
    });
  }

  // IP is from Twilio - allow request
  next();
}

module.exports = { twilioIpAllowlist, isTwilioIP };
