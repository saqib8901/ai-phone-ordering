// src/routes/training.js
const express = require('express');
const router = express.Router();
const db = require('../lib/database');
const fewShotService = require('../services/few-shot-learning');
const { requireAuth, requireAdmin } = require('../middleware/auth');

/**
 * POST /api/training/rate-call
 * Rate a call conversation and optionally export it as a training example
 *
 * Body:
 * {
 *   "callSid": "CAxxxx",
 *   "qualityScore": 9,
 *   "scenario": "customer_asks_about_hours",
 *   "whyGood": "Natural flow with follow-up question",
 *   "exportAsExample": true
 * }
 */
router.post('/rate-call', requireAuth, express.json(), async (req, res) => {
  const { callSid, qualityScore, scenario, whyGood, exportAsExample } = req.body;

  if (!callSid) {
    return res.status(400).json({ error: 'callSid is required' });
  }

  try {
    // Get call log from database
    const callLog = db.getCallLog(callSid);

    if (!callLog) {
      return res.status(404).json({ error: 'Call not found' });
    }

    // Save quality rating
    db.updateCallLog(callSid, {
      qualityScore: qualityScore || callLog.qualityScore,
      qualityNotes: whyGood
    });

    let exported = false;

    // Export as training example if requested
    if (exportAsExample && scenario && qualityScore >= 7) {
      const example = fewShotService.exportFromCallLog(callLog, qualityScore, scenario);

      if (whyGood) {
        example.why_this_is_good = whyGood;
      }

      exported = fewShotService.addExample(example);

      if (exported) {
        console.log(`[Training] Exported call ${callSid} as training example: ${scenario}`);
      }
    }

    res.json({
      success: true,
      callSid,
      qualityScore,
      exported,
      totalExamples: fewShotService.examples.high_quality_examples.length
    });
  } catch (err) {
    console.error('[Training] Error rating call:', err);
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/training/examples
 * Get all training examples
 */
router.get('/examples', requireAuth, (req, res) => {
  try {
    res.json({
      examples: fewShotService.examples.high_quality_examples,
      antiPatterns: fewShotService.examples.avoid_these_patterns,
      totalCount: fewShotService.examples.high_quality_examples.length,
      enabled: fewShotService.isEnabled()
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * POST /api/training/reload
 * Reload training examples from disk
 */
router.post('/reload', requireAdmin, (req, res) => {
  try {
    fewShotService.reloadExamples();
    res.json({
      success: true,
      totalExamples: fewShotService.examples.high_quality_examples.length
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * GET /api/training/recent-calls
 * Get recent high-quality calls that could become training examples
 */
router.get('/recent-calls', requireAuth, (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const minConfidence = parseFloat(req.query.minConfidence) || 0.7;

    const allCalls = db.getAllCallLogs();
    const candidates = allCalls
      .filter(call =>
        call.finalStatus === 'completed' &&
        call.confidenceScore >= minConfidence &&
        call.transcript
      )
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit);

    res.json({
      calls: candidates.map(call => ({
        callSid: call.callSid,
        durationSeconds: call.durationSeconds,
        confidenceScore: call.confidenceScore,
        createdAt: call.createdAt,
        hasTranscript: !!call.transcript,
        transcriptPreview: call.transcript ? call.transcript.split('\n').slice(0, 4).join('\n') + '\n...' : null
      })),
      count: candidates.length
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/**
 * DELETE /api/training/example/:index
 * Remove a training example by index
 */
router.delete('/example/:index', requireAdmin, (req, res) => {
  try {
    const index = parseInt(req.params.index);

    if (index < 0 || index >= fewShotService.examples.high_quality_examples.length) {
      return res.status(404).json({ error: 'Example not found' });
    }

    const removed = fewShotService.examples.high_quality_examples.splice(index, 1)[0];

    // Save updated examples to disk
    const fs = require('fs');
    const path = require('path');
    const EXAMPLES_PATH = path.join(__dirname, '../../config/example-conversations.json');
    fs.writeFileSync(EXAMPLES_PATH, JSON.stringify(fewShotService.examples, null, 2), 'utf8');

    res.json({
      success: true,
      removed: removed.scenario,
      remaining: fewShotService.examples.high_quality_examples.length
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
