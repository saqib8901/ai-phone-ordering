// src/routes/calls.js
const express = require('express');
const router = express.Router();
const db = require('../lib/database');
const callLogger = require('../services/call-logger');
const { requireAuth } = require('../middleware/auth');

/**
 * GET /api/calls
 * Get all call logs with optional filters (tenant-scoped)
 */
router.get('/', requireAuth, (req, res) => {
  try {
    const { status, lowConfidence } = req.query;
    const dbMulti = require('../lib/database-multitenant');

    let calls;

    // Admin sees all tenants, business users see only their tenant
    if (req.user.role === 'admin') {
      // Admin: Get calls from all tenants
      if (status) {
        calls = db.getCallLogsByStatus(status);
      } else if (lowConfidence) {
        const threshold = parseFloat(lowConfidence) || 0.5;
        calls = db.getLowConfidenceCallLogs(threshold);
      } else {
        calls = db.getAllCallLogs();
      }
    } else {
      // Business user: Get only calls for their tenant
      if (!req.user.tenantId) {
        return res.status(403).json({
          success: false,
          error: 'No tenant associated with this user'
        });
      }

      calls = dbMulti.getCallLogsByTenant(req.user.tenantId);

      // Apply filters if provided
      if (status) {
        calls = calls.filter(c => c.finalStatus === status);
      }
      if (lowConfidence) {
        const threshold = parseFloat(lowConfidence) || 0.5;
        calls = calls.filter(c => c.confidenceScore < threshold);
      }
    }

    res.json({
      success: true,
      count: calls.length,
      calls
    });
  } catch (error) {
    console.error('Error fetching call logs:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/calls/failed
 * Get failed call logs (tenant-scoped)
 */
router.get('/failed', requireAuth, (req, res) => {
  try {
    const dbMulti = require('../lib/database-multitenant');
    let calls;

    if (req.user.role === 'admin') {
      calls = db.getFailedCallLogs();
    } else {
      if (!req.user.tenantId) {
        return res.status(403).json({ success: false, error: 'No tenant associated with this user' });
      }
      calls = dbMulti.getCallLogsByTenant(req.user.tenantId).filter(c => c.finalStatus === 'failed');
    }

    res.json({
      success: true,
      count: calls.length,
      calls
    });
  } catch (error) {
    console.error('Error fetching failed calls:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/calls/escalated
 * Get escalated call logs (tenant-scoped)
 */
router.get('/escalated', requireAuth, (req, res) => {
  try {
    const dbMulti = require('../lib/database-multitenant');
    let calls;

    if (req.user.role === 'admin') {
      calls = db.getEscalatedCallLogs();
    } else {
      if (!req.user.tenantId) {
        return res.status(403).json({ success: false, error: 'No tenant associated with this user' });
      }
      calls = dbMulti.getCallLogsByTenant(req.user.tenantId).filter(c => c.escalated);
    }

    res.json({
      success: true,
      count: calls.length,
      calls
    });
  } catch (error) {
    console.error('Error fetching escalated calls:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/calls/active
 * Get currently active calls
 */
router.get('/active', requireAuth, (req, res) => {
  try {
    const activeCalls = callLogger.getActiveCalls();
    res.json({
      success: true,
      count: activeCalls.length,
      calls: activeCalls.map(call => ({
        callSid: call.callSid,
        customerPhone: call.customerPhone,
        duration: Math.floor((Date.now() - call.startTime) / 1000),
        messageCount: call.transcript.length,
        confusionCount: call.confusionCount,
        clarificationCount: call.clarificationCount,
        currentConfidence: callLogger.getCurrentConfidence(call.callSid)
      }))
    });
  } catch (error) {
    console.error('Error fetching active calls:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/calls/:callSid
 * Get detailed call log by SID
 */
router.get('/:callSid', requireAuth, (req, res) => {
  try {
    const { callSid } = req.params;

    // Check active calls first
    const activeCall = callLogger.getActiveCall(callSid);
    if (activeCall) {
      return res.json({
        success: true,
        call: {
          callSid: activeCall.callSid,
          customerPhone: activeCall.customerPhone,
          status: 'in_progress',
          durationSeconds: Math.floor((Date.now() - activeCall.startTime) / 1000),
          transcript: activeCall.transcript,
          stateHistory: activeCall.stateHistory,
          confusionCount: activeCall.confusionCount,
          clarificationCount: activeCall.clarificationCount,
          confidenceScore: callLogger.getCurrentConfidence(callSid),
          validationErrors: activeCall.validationErrors
        }
      });
    }

    // Check database
    const call = db.getCallLog(callSid);
    if (!call) {
      return res.status(404).json({
        success: false,
        error: 'Call not found'
      });
    }

    res.json({
      success: true,
      call
    });
  } catch (error) {
    console.error('Error fetching call:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/calls/stats/summary
 * Get call statistics summary
 */
router.get('/stats/summary', requireAuth, (req, res) => {
  try {
    const allCalls = db.getAllCallLogs();
    const failedCalls = db.getFailedCallLogs();
    const escalatedCalls = db.getEscalatedCallLogs();
    const lowConfidenceCalls = db.getLowConfidenceCallLogs(0.5);
    const activeCalls = callLogger.getActiveCalls();

    // Calculate average confidence
    const completedCalls = allCalls.filter(c => c.finalStatus === 'completed');
    const avgConfidence = completedCalls.length > 0
      ? completedCalls.reduce((sum, c) => sum + c.confidenceScore, 0) / completedCalls.length
      : 0;

    // Calculate average duration
    const avgDuration = allCalls.length > 0
      ? allCalls.reduce((sum, c) => sum + c.durationSeconds, 0) / allCalls.length
      : 0;

    // Success rate
    const successRate = allCalls.length > 0
      ? (completedCalls.length / allCalls.length) * 100
      : 0;

    // Calculate revenue from extracted orders
    let totalRevenue = 0;
    allCalls.forEach(c => {
      if (c.extractedOrder && c.extractedOrder.items) {
        totalRevenue += c.extractedOrder.items.reduce((sum, item) => sum + ((item.price || 0) * (item.quantity || 1)), 0) / 100;
      }
    });

    res.json({
      success: true,
      stats: {
        totalCalls: allCalls.length,
        activeCalls: activeCalls.length,
        completedCalls: completedCalls.length,
        failedCalls: failedCalls.length,
        escalatedCalls: escalatedCalls.length,
        lowConfidenceCalls: lowConfidenceCalls.length,
        avgConfidence: avgConfidence.toFixed(2),
        avgDuration: Math.floor(avgDuration),
        successRate: successRate.toFixed(1),
        totalRevenue: totalRevenue.toFixed(2)
      }
    });
  } catch (error) {
    console.error('Error fetching stats:', error);
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

/**
 * GET /api/calls/report/:tenantId
 * Comprehensive call report for a specific tenant (admin only)
 */
router.get('/report/:tenantId', requireAuth, (req, res) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ success: false, error: 'Admin access required' });
    }

    const tenantId = parseInt(req.params.tenantId, 10);
    const dbMulti = require('../lib/database-multitenant');
    const calls = dbMulti.getCallLogsByTenant(tenantId);

    if (!calls.length) {
      return res.json({ success: true, tenantId, totalCalls: 0, report: null });
    }

    // ── Core metrics ──────────────────────────────────────────────
    const completed   = calls.filter(c => c.finalStatus === 'completed');
    const failed      = calls.filter(c => c.finalStatus === 'failed');
    const escalated   = calls.filter(c => c.escalated);
    const testCalls   = calls.filter(c => c.isTestCall);
    const liveCalls   = calls.filter(c => !c.isTestCall);

    const totalDuration = calls.reduce((s, c) => s + (c.durationSeconds || 0), 0);
    const avgDuration   = Math.round(totalDuration / calls.length);
    const maxDuration   = Math.max(...calls.map(c => c.durationSeconds || 0));
    const minDuration   = Math.min(...calls.filter(c => c.durationSeconds > 0).map(c => c.durationSeconds));

    const avgConfidence = calls.filter(c => c.confidenceScore > 0).length
      ? (calls.filter(c => c.confidenceScore > 0).reduce((s, c) => s + c.confidenceScore, 0) /
         calls.filter(c => c.confidenceScore > 0).length).toFixed(3)
      : '0.000';

    const avgClarifications = (calls.reduce((s, c) => s + (c.clarificationCount || 0), 0) / calls.length).toFixed(2);

    // ── Monthly breakdown ─────────────────────────────────────────
    const monthly = {};
    calls.forEach(c => {
      const d = new Date(c.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (!monthly[key]) monthly[key] = { month: key, total: 0, completed: 0, failed: 0, escalated: 0, totalDuration: 0, clarifications: 0 };
      monthly[key].total++;
      if (c.finalStatus === 'completed') monthly[key].completed++;
      if (c.finalStatus === 'failed') monthly[key].failed++;
      if (c.escalated) monthly[key].escalated++;
      monthly[key].totalDuration += c.durationSeconds || 0;
      monthly[key].clarifications += c.clarificationCount || 0;
    });
    const monthlyArr = Object.values(monthly).sort((a, b) => a.month.localeCompare(b.month)).map(m => ({
      ...m,
      avgDuration: Math.round(m.totalDuration / m.total),
      successRate: ((m.completed / m.total) * 100).toFixed(1),
      avgClarifications: (m.clarifications / m.total).toFixed(2),
    }));

    // ── Hour-of-day distribution (Eastern time approx) ────────────
    const hourDist = Array(24).fill(0);
    calls.forEach(c => { hourDist[new Date(c.createdAt).getHours()]++; });
    const peakHour = hourDist.indexOf(Math.max(...hourDist));

    // ── Day-of-week distribution ──────────────────────────────────
    const days = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    const dayDist = Array(7).fill(0);
    calls.forEach(c => { dayDist[new Date(c.createdAt).getDay()]++; });
    const peakDay = days[dayDist.indexOf(Math.max(...dayDist))];

    // ── Escalation breakdown ──────────────────────────────────────
    const escalationReasons = {};
    escalated.forEach(c => {
      const r = c.escalationReason || 'unspecified';
      escalationReasons[r] = (escalationReasons[r] || 0) + 1;
    });

    // ── Duration buckets ──────────────────────────────────────────
    const durationBuckets = { under30s: 0, '30_60s': 0, '1_3min': 0, '3_5min': 0, over5min: 0 };
    calls.forEach(c => {
      const s = c.durationSeconds || 0;
      if (s < 30) durationBuckets.under30s++;
      else if (s < 60) durationBuckets['30_60s']++;
      else if (s < 180) durationBuckets['1_3min']++;
      else if (s < 300) durationBuckets['3_5min']++;
      else durationBuckets.over5min++;
    });

    // ── Unique callers ────────────────────────────────────────────
    const uniqueCallers = new Set(calls.map(c => c.customerPhone).filter(Boolean)).size;
    const repeatCallers = calls.reduce((acc, c) => {
      if (c.customerPhone) acc[c.customerPhone] = (acc[c.customerPhone] || 0) + 1;
      return acc;
    }, {});
    const repeatCallerCount = Object.values(repeatCallers).filter(n => n > 1).length;

    // ── Appointment requests ──────────────────────────────────────
    let apptRequests = [];
    try {
      const apptStmt = require('../lib/database').db?.prepare
        ? require('../lib/database').db.prepare('SELECT COUNT(*) as cnt, status FROM appointment_requests WHERE tenant_id = ? GROUP BY status')
        : null;
      if (apptStmt) apptRequests = apptStmt.all(tenantId);
    } catch (_) {}

    const report = {
      generatedAt: new Date().toISOString(),
      tenantId,
      period: {
        firstCall: new Date(Math.min(...calls.map(c => c.createdAt))).toISOString(),
        lastCall:  new Date(Math.max(...calls.map(c => c.createdAt))).toISOString(),
      },
      volume: {
        totalCalls: calls.length,
        liveCalls: liveCalls.length,
        testCalls: testCalls.length,
        uniqueCallers,
        repeatCallers: repeatCallerCount,
      },
      outcomes: {
        completed: completed.length,
        failed: failed.length,
        escalated: escalated.length,
        successRate: ((completed.length / calls.length) * 100).toFixed(1) + '%',
        escalationRate: ((escalated.length / calls.length) * 100).toFixed(1) + '%',
        escalationReasons,
      },
      duration: {
        totalMinutes: Math.round(totalDuration / 60),
        avgSeconds: avgDuration,
        minSeconds: minDuration,
        maxSeconds: maxDuration,
        buckets: durationBuckets,
      },
      quality: {
        avgConfidenceScore: avgConfidence,
        avgClarificationsPerCall: avgClarifications,
        highConfidenceCalls: calls.filter(c => c.confidenceScore >= 0.85).length,
        lowConfidenceCalls: calls.filter(c => c.confidenceScore > 0 && c.confidenceScore < 0.5).length,
      },
      patterns: {
        peakHour,
        peakHourFormatted: `${peakHour % 12 || 12}:00 ${peakHour < 12 ? 'AM' : 'PM'}`,
        peakDay,
        hourDistribution: hourDist,
        dayDistribution: dayDist.map((count, i) => ({ day: days[i], count })),
      },
      monthly: monthlyArr,
      appointmentRequests: apptRequests,
    };

    res.json({ success: true, report });
  } catch (err) {
    console.error('[Report] Error generating tenant report:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

module.exports = router;
