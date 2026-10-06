// server-new.js - Refactored modular version
const express = require('express');
const dotenv = require('dotenv');
const http = require('http');
const https = require('https');
const axios = require('axios');
const path = require('path');
const fs = require('fs');

// Load environment variables
dotenv.config();

// CRITICAL: Initialize base database FIRST to create base tables
// This must happen before migrations run because migrations add columns to these tables
require('./src/lib/database');
console.log('[Server] Base database initialized');

// Run database migrations to add multi-tenant enhancements
// This ensures new columns/tables exist before database-multitenant prepared statements are created
try {
  const migration = require('./src/lib/migrations/001_multi_tenant_enhancements');
  migration.run();
  console.log('[Server] Database migrations completed successfully');
} catch (err) {
  console.error('[Server] Migration error:', err);
  process.exit(1); // Exit if migration fails
}

// Run CRM integration migration
try {
  const crmMigration = require('./src/lib/migrations/002_crm_integration');
  crmMigration.run();
  console.log('[Server] CRM migration completed successfully');
} catch (err) {
  console.error('[Server] CRM migration error:', err);
  // Don't exit - CRM is optional feature
}

// Run per-tenant Twilio migration
try {
  const twilioMigration = require('./src/lib/migrations/003_per_tenant_twilio');
  twilioMigration.run();
  console.log('[Server] Per-tenant Twilio migration completed successfully');
} catch (err) {
  console.error('[Server] Twilio migration error:', err);
  // Don't exit - per-tenant Twilio is optional feature
}

// Run Ahad CPA enhancements migration
try {
  const ahadCpaMigration = require('./src/lib/migrations/004_ahad_cpa_enhancements');
  ahadCpaMigration.run();
  console.log('[Server] Ahad CPA enhancements migration completed successfully');
} catch (err) {
  console.error('[Server] Ahad CPA migration error:', err);
  // Don't exit - CPA features are optional
}

// Run GHL credentials update migration
try {
  const ghlMigration = require('./src/lib/migrations/005_update_ghl_credentials');
  ghlMigration.run();
  console.log('[Server] GHL credentials migration completed successfully');
} catch (err) {
  console.error('[Server] GHL credentials migration error:', err);
  // Don't exit - this is just a config update
}

// Run N8N webhook configuration migration
try {
  const n8nMigration = require('./src/lib/migrations/006_configure_n8n_webhook');
  n8nMigration.run();
  console.log('[Server] N8N webhook migration completed successfully');
} catch (err) {
  console.error('[Server] N8N webhook migration error:', err);
  // Don't exit - webhooks are optional
}

// Run GHL calendar ID migration for tenant 8
try {
  const calendarMigration = require('./src/lib/migrations/007_add_calendar_id_tenant8');
  calendarMigration.run();
  console.log('[Server] GHL calendar ID migration completed successfully');
} catch (err) {
  console.error('[Server] GHL calendar ID migration error:', err);
  // Don't exit - this is just a config update
}

// Run call recordings migration
try {
  const recordingsMigration = require('./src/lib/migrations/008_call_recordings');
  recordingsMigration.run();
  console.log('[Server] Call recordings migration completed successfully');
} catch (err) {
  console.error('[Server] Call recordings migration error:', err);
  // Don't exit - recordings are optional feature
}

// Run GHL sync enable migration for tenant 8
try {
  const ghlSyncMigration = require('./src/lib/migrations/009_enable_ghl_sync_tenant8');
  ghlSyncMigration.run();
  console.log('[Server] GHL sync enable migration completed successfully');
} catch (err) {
  console.error('[Server] GHL sync enable migration error:', err);
  // Don't exit - config update only
}

// Run partner system migration
try {
  const partnerMigration = require('./src/lib/migrations/010_partner_system');
  partnerMigration.run();
  console.log('[Server] Partner system migration completed successfully');
} catch (err) {
  console.error('[Server] Partner system migration error:', err);
  // Don't exit - partner system is optional feature
}

// Run demo leads migration
try {
  const demoLeadsMigration = require('./src/lib/migrations/011_demo_leads');
  demoLeadsMigration.run();
  console.log('[Server] Demo leads migration completed successfully');
} catch (err) {
  console.error('[Server] Demo leads migration error:', err);
  // Don't exit - demo leads is optional feature
}

// Run demo leads transcript migration
try {
  const demoLeadsTranscriptMigration = require('./src/lib/migrations/012_demo_leads_transcript');
  demoLeadsTranscriptMigration.run();
  console.log('[Server] Demo leads transcript migration completed successfully');
} catch (err) {
  console.error('[Server] Demo leads transcript migration error:', err);
}

// Add tenant_id to call_recordings for per-tenant recording access
try {
  const recordingsTenantMigration = require('./src/lib/migrations/013_recordings_tenant_id');
  recordingsTenantMigration.run();
  console.log('[Server] Recordings tenant_id migration completed successfully');
} catch (err) {
  console.error('[Server] Recordings tenant_id migration error:', err);
}

// Add Sakki Computers & Security as a new tenant
try {
  const sakkiMigration = require('./src/lib/migrations/014_sakki_computers');
  sakkiMigration.run();
  console.log('[Server] Sakki tenant migration completed successfully');
} catch (err) {
  console.error('[Server] Sakki tenant migration error:', err);
}

// Save Sakki per-tenant Twilio credentials
try {
  const sakkiTwilioMigration = require('./src/lib/migrations/015_sakki_twilio_credentials');
  sakkiTwilioMigration.run();
  console.log('[Server] Sakki Twilio credentials migration completed successfully');
} catch (err) {
  console.error('[Server] Sakki Twilio credentials migration error:', err);
}

// Switch Sakki to purpose-built sakki agent template
try {
  const sakkiTemplateMigration = require('./src/lib/migrations/016_sakki_agent_template');
  sakkiTemplateMigration.run();
  console.log('[Server] Sakki agent template migration completed successfully');
} catch (err) {
  console.error('[Server] Sakki agent template migration error:', err);
}

// Update Sakki notification email to rabie@sakki.com
try {
  const sakkiEmailMigration = require('./src/lib/migrations/017_sakki_update_email');
  sakkiEmailMigration.run();
  console.log('[Server] Sakki email migration completed successfully');
} catch (err) {
  console.error('[Server] Sakki email migration error:', err);
}

// Add CC emails to Sakki voicemail notifications
try {
  const sakkiCcMigration = require('./src/lib/migrations/018_sakki_cc_emails');
  sakkiCcMigration.run();
  console.log('[Server] Sakki CC emails migration completed successfully');
} catch (err) {
  console.error('[Server] Sakki CC emails migration error:', err);
}

// Pause / resume AHAD&CO CPA tenant
try {
  const ahadPauseMigration = require('./src/lib/migrations/019_ahad_cpa_pause');
  ahadPauseMigration.run();
  console.log('[Server] AHAD CPA pause migration completed successfully');
} catch (err) {
  console.error('[Server] AHAD CPA pause migration error:', err);
}

// Services
const squareService = require('./src/services/square');
const openaiService = require('./src/services/openai');

// Routes
const voiceRoutes = require('./src/routes/voice');
const adminRoutes = require('./src/routes/admin');
const menuRoutes = require('./src/routes/menu');
const callsRoutes = require('./src/routes/calls');
const authRoutes = require('./src/routes/auth');
const tenantsRoutes = require('./src/routes/tenants');
const setupRoutes = require('./src/routes/setup');

// Create Express app
const app = express();

// Trust proxy - Required for Render/Heroku/production behind reverse proxy
// This allows Express to correctly read X-Forwarded-For headers for rate limiting
// Use 1 to trust only the first proxy (Render's load balancer)
app.set('trust proxy', 1);

// CORS Configuration - Allow Lovable and localhost
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const LOVABLE_FRONTEND_URL = process.env.LOVABLE_FRONTEND_URL || 'https://your-app.lovable.dev';

const corsOptions = {
  origin: function(origin, callback) {
    // Allow requests with no origin (mobile apps, curl, etc.)
    if (!origin) return callback(null, true);

    // Allowed origins - STRICT MATCHING (no .includes() to prevent subdomain attacks)
    const allowedOrigins = [
      LOVABLE_FRONTEND_URL,
      'https://retroactiveai.com',
      'https://www.retroactiveai.com',
      'http://localhost:5173',  // Lovable local dev
      'http://localhost:3000',  // Local testing
      'http://127.0.0.1:5173',
      'http://127.0.0.1:3000',
      process.env.PARTNER_DASHBOARD_URL || 'http://localhost:5174'  // Partner dashboard
    ];

    // FIXED: Use strict equality check instead of .includes() to prevent attacks like:
    // "evil-lovableproject.com.attacker.com" or "lovable.dev.malicious.com"
    const isAllowed = allowedOrigins.some(allowed => origin === allowed);

    // Allow any subdomain of lovableproject.com, lovable.dev, or lovable.app (secure regex check)
    // Supports patterns like: project-name.lovable.app, id-preview--uuid.lovable.app
    const isLovableSubdomain = /^https?:\/\/[\w-]+\.lovableproject\.com$/.test(origin) ||
                               /^https?:\/\/[\w-]+\.lovable\.dev$/.test(origin) ||
                               /^https?:\/\/[\w-]+\.lovable\.app$/.test(origin);

    if (isAllowed || isLovableSubdomain) {
      return callback(null, true);
    }

    console.warn(`[CORS] Blocked origin: ${origin}`);
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
};

app.use(cors(corsOptions));

// ===== CRITICAL: Rate Limiting for Twilio Routes =====
// Prevents attackers from spamming your phone endpoints and racking up thousands in charges
const twilioRateLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute window
  max: 100, // Max 100 requests per minute per IP (generous for legitimate traffic)
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true, // Return rate limit info in `RateLimit-*` headers
  legacyHeaders: false, // Disable `X-RateLimit-*` headers
  handler: (req, res) => {
    console.warn(`[Rate Limit] Blocked IP ${req.ip} from ${req.path}`);
    res.status(429).json({
      error: 'Too many requests',
      retryAfter: Math.ceil(req.rateLimit.resetTime / 1000)
    });
  }
});

// Stricter rate limit for voice webhooks (most expensive endpoint)
const strictVoiceRateLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute window
  max: 30, // Max 30 voice calls per minute per IP
  message: 'Too many call requests from this IP.',
  skipSuccessfulRequests: false,
  handler: (req, res) => {
    console.error(`[Rate Limit CRITICAL] Voice endpoint spam from IP ${req.ip}`);
    res.status(429).send('<?xml version="1.0" encoding="UTF-8"?><Response><Say>Too many requests. Please try again later.</Say><Hangup/></Response>');
  }
});

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

// Keep-alive for lower network latency
axios.defaults.httpAgent = new http.Agent({ keepAlive: true });
axios.defaults.httpsAgent = new https.Agent({ keepAlive: true });

// Static audio files
const audioDir = path.join(__dirname, 'audio-responses');
if (!fs.existsSync(audioDir)) fs.mkdirSync(audioDir);
app.use('/audio', express.static(audioDir));

// Static public files (admin interface)
const publicDir = path.join(__dirname, 'public');
if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir);
app.use('/public', express.static(publicDir));

// Health check
app.get('/', (req, res) => {
  const style = process.env.HOSPITALITY_STYLE || 'cheerful';
  res.send(`AI Ordering (style=${style}) is running 🍕☎️`);
});

// Metrics endpoint
app.get('/metrics', (req, res) => {
  const { MetricsCollector } = require('./src/lib/metrics');
  const { getAllCircuitStates } = require('./src/lib/circuit-breaker');
  const { getCacheStats } = require('./src/lib/response-cache');

  const snapshot = MetricsCollector.getSnapshot();
  const circuitStates = getAllCircuitStates();
  const cacheStats = getCacheStats();

  res.json({
    ...snapshot,
    circuitBreakers: circuitStates,
    cacheStats,
    serverUptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

// Test Square connection
app.get('/test-square', async (req, res) => {
  const result = await squareService.testConnection();
  if (result.success) {
    res.json({ message: 'Square Sandbox OK ✅', locations: result.locations });
  } else {
    res.status(500).json({ message: 'Square error ❌', error: result.error });
  }
});

// Mount routes with rate limiting
// CRITICAL: Apply strict rate limiting to Twilio routes to prevent bill shock
// CRITICAL: IP allowlist ensures only Twilio can call webhooks (prevents bot farm attacks)
const { twilioIpAllowlist } = require('./src/middleware/twilio-ip-allowlist');
app.use('/twilio', twilioIpAllowlist, strictVoiceRateLimiter, voiceRoutes);

app.use('/admin', adminRoutes);
app.use('/api/menu', menuRoutes);
app.use('/api/calls', callsRoutes);
app.use('/api/auth', twilioRateLimiter, authRoutes); // Protect auth endpoints from brute force
app.use('/api/tenants', tenantsRoutes);
app.use('/api/appointments', require('./src/routes/appointments'));
app.use('/api/setup', setupRoutes);

// Partner dashboard routes
const partnerAuthRoutes = require('./src/routes/partner-auth');
const partnerApiRoutes = require('./src/routes/partner-api');
app.use('/api/partner/auth', twilioRateLimiter, partnerAuthRoutes);
app.use('/api/partner', partnerApiRoutes);

// Multi-tenant platform routes (Phase 2)
const phoneRequestsRoutes = require('./src/routes/phone-requests');
const agentTemplatesRoutes = require('./src/routes/agent-templates');
const testCallsRoutes = require('./src/routes/test-calls');
const adminNotificationsRoutes = require('./src/routes/admin-notifications');
app.use('/api', phoneRequestsRoutes);
app.use('/api', agentTemplatesRoutes);
app.use('/api', testCallsRoutes);
app.use('/api', adminNotificationsRoutes);

// CRM integration routes
const crmConfigRoutes = require('./src/routes/crm-config');
app.use('/api', crmConfigRoutes);

// Training API routes (for few-shot learning)
const trainingRoutes = require('./src/routes/training');
app.use('/api/training', trainingRoutes);

// Demo routes (public - lead capture and browser calling token)
const demoRoutes = require('./src/routes/demo');
app.use('/api', demoRoutes);

// ===== CRITICAL: Global Error Handler =====
// This MUST be after all routes to catch any unhandled errors
app.use((err, req, res, _next) => {
  // Log full error for debugging
  console.error('[Global Error Handler]', {
    message: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
    timestamp: new Date().toISOString()
  });

  // Don't expose internal error details in production
  const isDev = process.env.NODE_ENV !== 'production';
  const statusCode = err.status || err.statusCode || 500;

  res.status(statusCode).json({
    error: isDev ? err.message : 'Internal Server Error',
    ...(isDev && { stack: err.stack, details: err })
  });
});

// Periodic retry of failed Square orders (every 5 minutes)
const retryInterval = setInterval(async () => {
  try {
    const { getFailedOrdersForRetry } = require('./src/lib/database');
    const failedOrders = getFailedOrdersForRetry();
    if (failedOrders.length > 0) {
      console.log(`Retrying ${failedOrders.length} failed orders...`);
      await squareService.retryFailedOrders(failedOrders);
    }
  } catch (err) {
    console.error('[Retry Interval Error]', err);
  }
}, 5 * 60 * 1000);

// WebSocket service
const wsService = require('./src/services/websocket');

// Startup
const PORT = process.env.PORT || 3000;

const fewShotService = require('./src/services/few-shot-learning');

console.log('=== AI Phone Ordering System ===');
console.log('OpenAI configured:', openaiService.isConfigured());
console.log('Square configured:', squareService.isConfigured());
console.log('Square location ID:', process.env.SQUARE_LOCATION_ID || 'MISSING');
console.log('Hospitality style:', process.env.HOSPITALITY_STYLE || 'cheerful');
console.log('Twilio validation:', process.env.TWILIO_VALIDATE === 'true' ? 'ENABLED' : 'DISABLED');
console.log('Fast router enabled:', process.env.FAST_ROUTER_ENABLED === 'true');
console.log('OpenAI timeout (ms):', process.env.OPENAI_TIMEOUT_MS || '2500');
console.log('Few-shot learning:', fewShotService.isEnabled() ? `ENABLED (${fewShotService.examples.high_quality_examples.length} examples)` : 'DISABLED');
console.log('================================');

// JWT Secret Warning
if (!process.env.JWT_SECRET || process.env.JWT_SECRET === 'CHANGE_THIS_IN_PRODUCTION') {
  console.warn('⚠️  WARNING: JWT_SECRET not set or using default!');
  console.warn('⚠️  Set JWT_SECRET environment variable on Render');
  console.warn('⚠️  Generate with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"');
  console.warn('⚠️  This is a SECURITY RISK in production!');
} else {
  console.log('✅ JWT_SECRET properly configured');
}

const server = app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});

// Initialize WebSocket server
wsService.initialize(server);

// Initialize Deepgram Media Stream WebSocket server
const { initMediaStreamServer } = require('./src/routes/media-stream');
const deepgramService = require('./src/services/deepgram');
if (deepgramService.isConfigured()) {
  initMediaStreamServer(server);
  console.log('[Server] Deepgram media stream server initialized');
} else {
  console.log('[Server] Deepgram not configured - using Twilio STT fallback');
}

// Initialize demo data on startup (for production dashboard testing)
(async () => {
  try {
    console.log('[Startup] Initializing demo data...');

    const { createDemoUsers } = require('./scripts/create-demo-users');
    const { createDemoCalls } = require('./scripts/create-demo-calls');

    await createDemoUsers();
    console.log('[Startup] ✅ Demo users initialized');

    createDemoCalls();
    console.log('[Startup] ✅ Demo calls initialized');

    console.log('[Startup] ✅ All demo data ready');
  } catch (err) {
    console.error('[Startup] CRITICAL: Failed to create demo data:', err);
    console.error('[Startup] Error details:', err.message);
    console.error('[Startup] Stack trace:', err.stack);
    console.error('[Startup] ⚠️  Login may not work if demo users failed to create!');
    // Don't crash the server if demo data creation fails
  }
})();

// Graceful shutdown - properly stop all services
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing server gracefully');

  // Stop accepting new connections
  server.close(() => {
    console.log('HTTP server closed');

    // Clear retry interval
    clearInterval(retryInterval);
    console.log('Retry interval cleared');

    // Close database connections
    const { close } = require('./src/lib/database');
    close();
    console.log('Database closed');

    process.exit(0);
  });

  // Force shutdown after 30 seconds if graceful shutdown hangs
  setTimeout(() => {
    console.error('Forced shutdown after timeout');
    process.exit(1);
  }, 30000);
});

// Handle uncaught errors to prevent crashes
process.on('uncaughtException', (err) => {
  console.error('[Uncaught Exception]', err);
  // Don't exit - log and continue (unless it's critical)
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('[Unhandled Rejection] at:', promise, 'reason:', reason);
  // Don't exit - log and continue
});
