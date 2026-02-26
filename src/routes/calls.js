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
        calls = calls.filter(c => c.final_status === status);
      }
      if (lowConfidence) {
        const threshold = parseFloat(lowConfidence) || 0.5;
        calls = calls.filter(c => c.confidence_score < threshold);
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
      calls = dbMulti.getCallLogsByTenant(req.user.tenantId).filter(c => c.final_status === 'failed');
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
      calls = dbMulti.getCallLogsByTenant(req.user.tenantId).filter(c => c.escalated === 1);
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

module.exports = router;
