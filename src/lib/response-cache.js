// src/lib/response-cache.js
// Response caching system for common questions to reduce latency

const CACHE_TTL_SECONDS = 3600; // 1 hour
const cache = new Map();

// Pattern-based caching for common questions
const CACHEABLE_PATTERNS = {
  hours: {
    regex: /(hours?|open|close|opening|closing|when.*open)/i,
    response: {
      reply: "We're open daily from 11am to 10pm. What can I get started for you?",
      order: {}
    }
  },
  location: {
    regex: /(where|address|location|directions|find\s+you)/i,
    response: {
      reply: "We're at 123 Main Street. Would you like pickup or delivery today?",
      order: {}
    }
  },
  pickup: {
    regex: /\b(pick\s?up|to\s?go|take\s?out|takeout|carry\s?out)\b/i,
    response: {
      reply: "Perfect, pickup order. What's your name?",
      order: { method: 'pickup' }
    }
  },
  delivery: {
    regex: /\b(deliver|delivery)\b/i,
    response: {
      reply: "Great, delivery. What's your name?",
      order: { method: 'delivery' }
    }
  }
};

/**
 * Get cached response for user speech
 * @param {string} userSpeech - What the customer said
 * @param {string} langKey - Language key (en, es, zh)
 * @returns {Object|null} Cached response or null
 */
function getCachedResponse(userSpeech, langKey = 'en') {
  const cacheKey = `${langKey}:${userSpeech.toLowerCase().trim()}`;

  // Exact match cache
  const exactMatch = cache.get(cacheKey);
  if (exactMatch && !isCacheExpired(exactMatch)) {
    console.log(JSON.stringify({
      event: 'cache_hit',
      type: 'exact',
      key: cacheKey.substring(0, 50)
    }));
    return exactMatch.data;
  }

  // Pattern-based caching for common questions
  for (const [patternName, pattern] of Object.entries(CACHEABLE_PATTERNS)) {
    if (pattern.regex.test(userSpeech)) {
      console.log(JSON.stringify({
        event: 'cache_hit',
        type: 'pattern',
        pattern: patternName
      }));
      return pattern.response;
    }
  }

  return null;
}

/**
 * Cache a response
 * @param {string} userSpeech - What the customer said
 * @param {Object} response - LLM response to cache
 * @param {string} langKey - Language key
 */
function setCachedResponse(userSpeech, response, langKey = 'en') {
  const cacheKey = `${langKey}:${userSpeech.toLowerCase().trim()}`;

  cache.set(cacheKey, {
    data: response,
    timestamp: Date.now()
  });

  // Limit cache size to prevent memory leak
  if (cache.size > 1000) {
    // Remove oldest entries
    const sortedEntries = Array.from(cache.entries())
      .sort((a, b) => a[1].timestamp - b[1].timestamp);

    // Remove oldest 20%
    const toRemove = Math.floor(sortedEntries.length * 0.2);
    for (let i = 0; i < toRemove; i++) {
      cache.delete(sortedEntries[i][0]);
    }

    console.log(JSON.stringify({
      event: 'cache_cleanup',
      removed: toRemove,
      remaining: cache.size
    }));
  }
}

/**
 * Check if cache entry is expired
 */
function isCacheExpired(entry) {
  const age = (Date.now() - entry.timestamp) / 1000;
  return age > CACHE_TTL_SECONDS;
}

/**
 * Get cache statistics
 */
function getCacheStats() {
  let expired = 0;
  let valid = 0;

  for (const entry of cache.values()) {
    if (isCacheExpired(entry)) {
      expired++;
    } else {
      valid++;
    }
  }

  return {
    totalEntries: cache.size,
    validEntries: valid,
    expiredEntries: expired,
    ttlSeconds: CACHE_TTL_SECONDS
  };
}

/**
 * Clear all cache
 */
function clearCache() {
  const size = cache.size;
  cache.clear();
  console.log(JSON.stringify({
    event: 'cache_cleared',
    entriesRemoved: size
  }));
}

/**
 * Clear expired entries
 */
function clearExpiredCache() {
  let removed = 0;
  for (const [key, entry] of cache.entries()) {
    if (isCacheExpired(entry)) {
      cache.delete(key);
      removed++;
    }
  }

  if (removed > 0) {
    console.log(JSON.stringify({
      event: 'cache_expired_cleared',
      removed,
      remaining: cache.size
    }));
  }

  return removed;
}

// Periodically clear expired cache (every 10 minutes)
setInterval(clearExpiredCache, 10 * 60 * 1000);

module.exports = {
  getCachedResponse,
  setCachedResponse,
  getCacheStats,
  clearCache,
  clearExpiredCache
};
