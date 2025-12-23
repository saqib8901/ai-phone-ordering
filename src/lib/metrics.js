// src/lib/metrics.js
// Comprehensive metrics collection for monitoring and debugging

const metrics = {
  calls: {
    total: 0,
    completed: 0,
    failed: 0,
    escalated: 0,
    activeNow: 0,
    byStatus: {}
  },
  latency: {
    openaiMs: [],
    elevenLabsMs: [],
    totalCallDurationS: [],
    avgOpenAI: 0,
    avgElevenLabs: 0,
    avgCallDuration: 0
  },
  errors: {
    openaiTimeout: 0,
    openaiRateLimit: 0,
    openaiGenericError: 0,
    twilioError: 0,
    parseError: 0,
    validationError: 0,
    byType: {}
  },
  conversation: {
    averageTurns: 0,
    questionRepeats: 0,
    confusionCount: 0,
    clarificationCount: 0,
    lowConfidenceCount: 0,
    slotCollectionAttempts: {}
  },
  cache: {
    hits: 0,
    misses: 0,
    hitRate: 0
  }
};

class MetricsCollector {
  /**
   * Record call start
   */
  static recordCallStart(callSid, customerPhone) {
    metrics.calls.total++;
    metrics.calls.activeNow++;

    console.log(JSON.stringify({
      event: 'call_start',
      callSid,
      customerPhone,
      timestamp: Date.now(),
      activeCalls: metrics.calls.activeNow,
      totalCalls: metrics.calls.total
    }));
  }

  /**
   * Record call end
   */
  static recordCallEnd(callSid, status, durationS, turnCount) {
    metrics.calls.activeNow--;

    if (status === 'completed') {
      metrics.calls.completed++;
    } else if (status === 'failed') {
      metrics.calls.failed++;
    } else if (status === 'escalated') {
      metrics.calls.escalated++;
    }

    // Track by status
    metrics.calls.byStatus[status] = (metrics.calls.byStatus[status] || 0) + 1;

    // Update latency metrics
    metrics.latency.totalCallDurationS.push(durationS);
    metrics.latency.avgCallDuration = this.calculateAverage(metrics.latency.totalCallDurationS);

    // Update average turns
    const totalCompletedCalls = metrics.calls.completed + metrics.calls.failed + metrics.calls.escalated;
    if (totalCompletedCalls > 0) {
      metrics.conversation.averageTurns =
        (metrics.conversation.averageTurns * (totalCompletedCalls - 1) + turnCount) / totalCompletedCalls;
    }

    console.log(JSON.stringify({
      event: 'call_end',
      callSid,
      status,
      durationS,
      turns: turnCount,
      activeCalls: metrics.calls.activeNow,
      timestamp: Date.now()
    }));
  }

  /**
   * Record OpenAI request latency
   */
  static recordOpenAILatency(callSid, latencyMs, success, errorType = null) {
    metrics.latency.openaiMs.push(latencyMs);
    metrics.latency.avgOpenAI = this.calculateAverage(metrics.latency.openaiMs);

    if (!success) {
      if (errorType === 'timeout') {
        metrics.errors.openaiTimeout++;
      } else if (errorType === 'rate_limit') {
        metrics.errors.openaiRateLimit++;
      } else {
        metrics.errors.openaiGenericError++;
      }

      metrics.errors.byType[errorType || 'unknown'] = (metrics.errors.byType[errorType || 'unknown'] || 0) + 1;
    }

    console.log(JSON.stringify({
      event: 'openai_request',
      callSid,
      latencyMs,
      success,
      errorType,
      timestamp: Date.now()
    }));
  }

  /**
   * Record ElevenLabs latency
   */
  static recordElevenLabsLatency(callSid, latencyMs, success) {
    metrics.latency.elevenLabsMs.push(latencyMs);
    metrics.latency.avgElevenLabs = this.calculateAverage(metrics.latency.elevenLabsMs);

    console.log(JSON.stringify({
      event: 'elevenlabs_request',
      callSid,
      latencyMs,
      success,
      timestamp: Date.now()
    }));
  }

  /**
   * Record question repeat event
   */
  static recordQuestionRepeat(callSid, slot, attemptNumber) {
    metrics.conversation.questionRepeats++;

    // Track per-slot attempts
    if (!metrics.conversation.slotCollectionAttempts[slot]) {
      metrics.conversation.slotCollectionAttempts[slot] = [];
    }
    metrics.conversation.slotCollectionAttempts[slot].push(attemptNumber);

    console.log(JSON.stringify({
      event: 'question_repeat',
      callSid,
      slot,
      attemptNumber,
      totalRepeats: metrics.conversation.questionRepeats,
      timestamp: Date.now()
    }));
  }

  /**
   * Record confusion event
   */
  static recordConfusion(callSid, reason) {
    metrics.conversation.confusionCount++;

    console.log(JSON.stringify({
      event: 'confusion',
      callSid,
      reason,
      totalConfusions: metrics.conversation.confusionCount,
      timestamp: Date.now()
    }));
  }

  /**
   * Record clarification event
   */
  static recordClarification(callSid, reason) {
    metrics.conversation.clarificationCount++;

    console.log(JSON.stringify({
      event: 'clarification',
      callSid,
      reason,
      totalClarifications: metrics.conversation.clarificationCount,
      timestamp: Date.now()
    }));
  }

  /**
   * Record low confidence STT
   */
  static recordLowConfidence(callSid, confidence, speech) {
    metrics.conversation.lowConfidenceCount++;

    console.log(JSON.stringify({
      event: 'low_confidence_stt',
      callSid,
      confidence,
      speechLength: speech.length,
      totalLowConfidence: metrics.conversation.lowConfidenceCount,
      timestamp: Date.now()
    }));
  }

  /**
   * Record cache hit/miss
   */
  static recordCacheHit(callSid, hit) {
    if (hit) {
      metrics.cache.hits++;
    } else {
      metrics.cache.misses++;
    }

    const total = metrics.cache.hits + metrics.cache.misses;
    metrics.cache.hitRate = total > 0 ? ((metrics.cache.hits / total) * 100).toFixed(2) : 0;

    console.log(JSON.stringify({
      event: 'cache_access',
      callSid,
      hit,
      hitRate: metrics.cache.hitRate,
      timestamp: Date.now()
    }));
  }

  /**
   * Calculate percentile from array
   */
  static calculatePercentile(arr, p) {
    if (arr.length === 0) return 0;
    const sorted = [...arr].sort((a, b) => a - b);
    const index = Math.ceil((p / 100) * sorted.length) - 1;
    return sorted[Math.max(0, index)];
  }

  /**
   * Calculate average from array
   */
  static calculateAverage(arr) {
    if (arr.length === 0) return 0;
    return Math.round(arr.reduce((a, b) => a + b, 0) / arr.length);
  }

  /**
   * Get complete metrics snapshot
   */
  static getSnapshot() {
    const snapshot = {
      calls: {
        ...metrics.calls,
        completionRate: metrics.calls.total > 0
          ? ((metrics.calls.completed / metrics.calls.total) * 100).toFixed(2)
          : 0,
        escalationRate: metrics.calls.total > 0
          ? ((metrics.calls.escalated / metrics.calls.total) * 100).toFixed(2)
          : 0,
        failureRate: metrics.calls.total > 0
          ? ((metrics.calls.failed / metrics.calls.total) * 100).toFixed(2)
          : 0
      },
      latency: {
        openai: {
          avg: metrics.latency.avgOpenAI,
          p50: this.calculatePercentile(metrics.latency.openaiMs, 50),
          p95: this.calculatePercentile(metrics.latency.openaiMs, 95),
          p99: this.calculatePercentile(metrics.latency.openaiMs, 99)
        },
        elevenLabs: {
          avg: metrics.latency.avgElevenLabs,
          p50: this.calculatePercentile(metrics.latency.elevenLabsMs, 50),
          p95: this.calculatePercentile(metrics.latency.elevenLabsMs, 95),
          p99: this.calculatePercentile(metrics.latency.elevenLabsMs, 99)
        },
        callDuration: {
          avg: metrics.latency.avgCallDuration,
          p50: this.calculatePercentile(metrics.latency.totalCallDurationS, 50),
          p95: this.calculatePercentile(metrics.latency.totalCallDurationS, 95),
          p99: this.calculatePercentile(metrics.latency.totalCallDurationS, 99)
        }
      },
      errors: {
        ...metrics.errors,
        totalErrors: metrics.errors.openaiTimeout +
                     metrics.errors.openaiRateLimit +
                     metrics.errors.openaiGenericError +
                     metrics.errors.twilioError +
                     metrics.errors.parseError +
                     metrics.errors.validationError,
        errorRate: metrics.calls.total > 0
          ? (((metrics.errors.openaiTimeout + metrics.errors.openaiRateLimit + metrics.errors.openaiGenericError) / metrics.calls.total) * 100).toFixed(2)
          : 0
      },
      conversation: {
        ...metrics.conversation,
        questionRepeatRate: metrics.calls.total > 0
          ? ((metrics.conversation.questionRepeats / metrics.calls.total) * 100).toFixed(2)
          : 0,
        avgSlotAttempts: this.calculateAverageSlotAttempts()
      },
      cache: metrics.cache,
      timestamp: Date.now()
    };

    return snapshot;
  }

  /**
   * Calculate average slot collection attempts
   */
  static calculateAverageSlotAttempts() {
    const slotAttempts = metrics.conversation.slotCollectionAttempts;
    const result = {};

    for (const [slot, attempts] of Object.entries(slotAttempts)) {
      result[slot] = this.calculateAverage(attempts);
    }

    return result;
  }

  /**
   * Reset all metrics (for testing or daily reset)
   */
  static reset() {
    metrics.calls = {
      total: 0,
      completed: 0,
      failed: 0,
      escalated: 0,
      activeNow: metrics.calls.activeNow, // Keep active calls count
      byStatus: {}
    };
    metrics.latency = {
      openaiMs: [],
      elevenLabsMs: [],
      totalCallDurationS: [],
      avgOpenAI: 0,
      avgElevenLabs: 0,
      avgCallDuration: 0
    };
    metrics.errors = {
      openaiTimeout: 0,
      openaiRateLimit: 0,
      openaiGenericError: 0,
      twilioError: 0,
      parseError: 0,
      validationError: 0,
      byType: {}
    };
    metrics.conversation = {
      averageTurns: 0,
      questionRepeats: 0,
      confusionCount: 0,
      clarificationCount: 0,
      lowConfidenceCount: 0,
      slotCollectionAttempts: {}
    };
    metrics.cache = {
      hits: 0,
      misses: 0,
      hitRate: 0
    };

    console.log(JSON.stringify({
      event: 'metrics_reset',
      timestamp: Date.now()
    }));
  }
}

module.exports = { MetricsCollector, metrics };
