// src/lib/circuit-breaker.js
// Circuit breaker pattern to handle API failures gracefully

class CircuitBreaker {
  constructor(serviceName, options = {}) {
    this.serviceName = serviceName;
    this.state = 'CLOSED'; // CLOSED, OPEN, HALF_OPEN
    this.failureCount = 0;
    this.successCount = 0;
    this.lastFailureTime = null;
    this.lastStateChange = Date.now();

    // Configuration
    this.failureThreshold = options.failureThreshold || 5;
    this.resetTimeout = options.resetTimeout || 60000; // 1 minute
    this.halfOpenSuccessThreshold = options.halfOpenSuccessThreshold || 2;
    this.monitoringWindow = options.monitoringWindow || 120000; // 2 minutes

    // Metrics
    this.totalRequests = 0;
    this.totalFailures = 0;
    this.totalSuccesses = 0;
  }

  /**
   * Execute a function with circuit breaker protection
   * @param {Function} fn - Primary function to execute
   * @param {Function} fallback - Fallback function if circuit is open
   * @returns {Promise<any>} Result from fn or fallback
   */
  async execute(fn, fallback) {
    this.totalRequests++;

    // If circuit is OPEN, use fallback immediately
    if (this.state === 'OPEN') {
      const timeSinceFailure = Date.now() - this.lastFailureTime;

      // Try to transition to HALF_OPEN after reset timeout
      if (timeSinceFailure > this.resetTimeout) {
        console.log(JSON.stringify({
          event: 'circuit_breaker_half_open',
          service: this.serviceName,
          timeSinceFailure
        }));
        this.state = 'HALF_OPEN';
        this.successCount = 0;
        this.lastStateChange = Date.now();
      } else {
        console.warn(JSON.stringify({
          event: 'circuit_breaker_open',
          service: this.serviceName,
          using: 'fallback',
          timeUntilRetry: this.resetTimeout - timeSinceFailure
        }));
        return fallback();
      }
    }

    // Try to execute the primary function
    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure(error);

      // If circuit just opened, use fallback
      if (this.state === 'OPEN') {
        console.error(JSON.stringify({
          event: 'circuit_breaker_opened',
          service: this.serviceName,
          error: error.message,
          usingFallback: true
        }));
        return fallback();
      }

      // Otherwise re-throw (circuit still CLOSED or HALF_OPEN)
      throw error;
    }
  }

  /**
   * Handle successful execution
   */
  onSuccess() {
    this.failureCount = 0;
    this.totalSuccesses++;

    if (this.state === 'HALF_OPEN') {
      this.successCount++;

      // If enough successes in HALF_OPEN, transition to CLOSED
      if (this.successCount >= this.halfOpenSuccessThreshold) {
        console.log(JSON.stringify({
          event: 'circuit_breaker_closed',
          service: this.serviceName,
          reason: 'recovered',
          successCount: this.successCount
        }));
        this.state = 'CLOSED';
        this.successCount = 0;
        this.failureCount = 0;
        this.lastStateChange = Date.now();
      }
    }
  }

  /**
   * Handle failed execution
   */
  onFailure(error) {
    this.failureCount++;
    this.totalFailures++;
    this.lastFailureTime = Date.now();
    this.successCount = 0; // Reset success count on any failure

    console.error(JSON.stringify({
      event: 'circuit_breaker_failure',
      service: this.serviceName,
      error: error.message,
      failureCount: this.failureCount,
      state: this.state
    }));

    // Transition to OPEN if threshold exceeded
    if (this.state === 'CLOSED' && this.failureCount >= this.failureThreshold) {
      this.state = 'OPEN';
      this.lastStateChange = Date.now();

      console.error(JSON.stringify({
        event: 'circuit_breaker_tripped',
        service: this.serviceName,
        failures: this.failureCount,
        threshold: this.failureThreshold
      }));
    }

    // If HALF_OPEN fails, go back to OPEN
    if (this.state === 'HALF_OPEN') {
      this.state = 'OPEN';
      this.lastStateChange = Date.now();

      console.error(JSON.stringify({
        event: 'circuit_breaker_reopened',
        service: this.serviceName,
        reason: 'half_open_failure'
      }));
    }
  }

  /**
   * Get current circuit breaker state
   */
  getState() {
    return {
      serviceName: this.serviceName,
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount,
      totalRequests: this.totalRequests,
      totalFailures: this.totalFailures,
      totalSuccesses: this.totalSuccesses,
      successRate: this.totalRequests > 0
        ? ((this.totalSuccesses / this.totalRequests) * 100).toFixed(2)
        : 0,
      lastFailureTime: this.lastFailureTime,
      lastStateChange: this.lastStateChange
    };
  }

  /**
   * Manually reset the circuit breaker
   */
  reset() {
    console.log(JSON.stringify({
      event: 'circuit_breaker_manual_reset',
      service: this.serviceName,
      previousState: this.state
    }));

    this.state = 'CLOSED';
    this.failureCount = 0;
    this.successCount = 0;
    this.lastStateChange = Date.now();
  }
}

// Global circuit breakers for different services
const openaiBreaker = new CircuitBreaker('OpenAI', {
  failureThreshold: 3,
  resetTimeout: 30000, // 30 seconds
  halfOpenSuccessThreshold: 2
});

const elevenLabsBreaker = new CircuitBreaker('ElevenLabs', {
  failureThreshold: 5,
  resetTimeout: 60000, // 1 minute
  halfOpenSuccessThreshold: 3
});

const squareBreaker = new CircuitBreaker('Square', {
  failureThreshold: 4,
  resetTimeout: 45000, // 45 seconds
  halfOpenSuccessThreshold: 2
});

/**
 * Get all circuit breaker states
 */
function getAllCircuitStates() {
  return {
    openai: openaiBreaker.getState(),
    elevenLabs: elevenLabsBreaker.getState(),
    square: squareBreaker.getState()
  };
}

module.exports = {
  CircuitBreaker,
  openaiBreaker,
  elevenLabsBreaker,
  squareBreaker,
  getAllCircuitStates
};
