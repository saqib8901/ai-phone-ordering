// src/lib/menu-matcher.js

/**
 * Calculate Levenshtein distance between two strings
 * @param {string} a - First string
 * @param {string} b - Second string
 * @returns {number} Edit distance
 */
function levenshteinDistance(a, b) {
  const matrix = [];

  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }

  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }

  return matrix[b.length][a.length];
}

/**
 * Calculate similarity score between two strings (0-1)
 * @param {string} a - First string
 * @param {string} b - Second string
 * @returns {number} Similarity score
 */
function similarityScore(a, b) {
  const aLower = a.toLowerCase().trim();
  const bLower = b.toLowerCase().trim();

  // Exact match
  if (aLower === bLower) return 1.0;

  // Contains match
  if (aLower.includes(bLower) || bLower.includes(aLower)) return 0.9;

  // Levenshtein-based similarity
  const distance = levenshteinDistance(aLower, bLower);
  const maxLen = Math.max(aLower.length, bLower.length);

  return maxLen === 0 ? 0 : 1 - (distance / maxLen);
}

/**
 * Match user input to menu items
 * @param {string} userInput - What the user said
 * @param {Array<Object>} menuItems - Available menu items
 * @param {number} threshold - Minimum similarity score (0-1)
 * @returns {Object|null} Best match or null
 */
function matchMenuItem(userInput, menuItems, threshold = 0.7) {
  if (!userInput || !menuItems || menuItems.length === 0) {
    return null;
  }

  let bestMatch = null;
  let bestScore = 0;

  const inputLower = userInput.toLowerCase().trim();

  for (const item of menuItems) {
    // Only match available items
    if (!item.available) continue;

    // Check exact name match
    let score = similarityScore(inputLower, item.name);

    // Check aliases
    if (item.aliases && item.aliases.length > 0) {
      for (const alias of item.aliases) {
        const aliasScore = similarityScore(inputLower, alias);
        score = Math.max(score, aliasScore);
      }
    }

    // Check if input contains item name
    if (inputLower.includes(item.name.toLowerCase())) {
      score = Math.max(score, 0.85);
    }

    // Update best match
    if (score > bestScore && score >= threshold) {
      bestScore = score;
      bestMatch = {
        item,
        score,
        confidence: score >= 0.9 ? 'high' : score >= 0.8 ? 'medium' : 'low'
      };
    }
  }

  return bestMatch;
}

/**
 * Extract multiple items from user input
 * @param {string} userInput - What the user said
 * @param {Array<Object>} menuItems - Available menu items
 * @returns {Array<Object>} Matched items
 */
function extractMenuItems(userInput, menuItems) {
  const matches = [];
  const inputLower = userInput.toLowerCase();

  for (const item of menuItems) {
    if (!item.available) continue;

    // Check if item name is mentioned
    if (inputLower.includes(item.name.toLowerCase())) {
      matches.push({
        item,
        score: 1.0,
        confidence: 'high'
      });
      continue;
    }

    // Check aliases
    if (item.aliases) {
      for (const alias of item.aliases) {
        if (inputLower.includes(alias.toLowerCase())) {
          matches.push({
            item,
            score: 0.95,
            confidence: 'high'
          });
          break;
        }
      }
    }
  }

  return matches;
}

/**
 * Match modifiers from user input
 * @param {string} userInput - What the user said
 * @param {Array<Object>} availableModifiers - Available modifiers for the item
 * @returns {Array<Object>} Matched modifiers
 */
function matchModifiers(userInput, availableModifiers) {
  const matches = [];
  const inputLower = userInput.toLowerCase();

  for (const modifier of availableModifiers) {
    const modNameLower = modifier.name.toLowerCase();

    if (inputLower.includes(modNameLower)) {
      matches.push({
        modifier,
        score: 1.0,
        confidence: 'high'
      });
    } else {
      // Fuzzy match
      const score = similarityScore(inputLower, modNameLower);
      if (score >= 0.8) {
        matches.push({
          modifier,
          score,
          confidence: score >= 0.9 ? 'high' : 'medium'
        });
      }
    }
  }

  return matches;
}

/**
 * Extract quantity from user input
 * @param {string} userInput - What the user said
 * @returns {number|null} Quantity or null
 */
function extractQuantity(userInput) {
  const inputLower = userInput.toLowerCase();

  // Number words mapping
  const numberWords = {
    'one': 1, 'two': 2, 'three': 3, 'four': 4, 'five': 5,
    'six': 6, 'seven': 7, 'eight': 8, 'nine': 9, 'ten': 10,
    'a': 1, 'an': 1, 'couple': 2, 'few': 3
  };

  // Check for number words
  for (const [word, num] of Object.entries(numberWords)) {
    const pattern = new RegExp(`\\b${word}\\b`, 'i');
    if (pattern.test(inputLower)) {
      return num;
    }
  }

  // Check for digits
  const digitMatch = inputLower.match(/\b(\d+)\b/);
  if (digitMatch) {
    const num = parseInt(digitMatch[1], 10);
    return num > 0 && num <= 20 ? num : null;
  }

  return null;
}

/**
 * Build a simple search index for faster matching
 * @param {Array<Object>} menuItems - Menu items
 * @returns {Object} Search index
 */
function buildSearchIndex(menuItems) {
  const index = {
    byName: new Map(),
    byAlias: new Map(),
    byCategory: new Map(),
    allItems: menuItems.filter(item => item.available)
  };

  for (const item of menuItems) {
    if (!item.available) continue;

    // Index by name
    index.byName.set(item.name.toLowerCase(), item);

    // Index by aliases
    if (item.aliases) {
      for (const alias of item.aliases) {
        index.byAlias.set(alias.toLowerCase(), item);
      }
    }

    // Index by category
    if (item.category) {
      if (!index.byCategory.has(item.category)) {
        index.byCategory.set(item.category, []);
      }
      index.byCategory.get(item.category).push(item);
    }
  }

  return index;
}

/**
 * Fast lookup using search index
 * @param {string} userInput - User input
 * @param {Object} searchIndex - Pre-built search index
 * @returns {Object|null} Matched item or null
 */
function fastLookup(userInput, searchIndex) {
  const inputLower = userInput.toLowerCase().trim();

  // Exact name match
  if (searchIndex.byName.has(inputLower)) {
    return {
      item: searchIndex.byName.get(inputLower),
      score: 1.0,
      confidence: 'high'
    };
  }

  // Exact alias match
  if (searchIndex.byAlias.has(inputLower)) {
    return {
      item: searchIndex.byAlias.get(inputLower),
      score: 1.0,
      confidence: 'high'
    };
  }

  // Fallback to fuzzy match
  return matchMenuItem(userInput, searchIndex.allItems);
}

module.exports = {
  matchMenuItem,
  extractMenuItems,
  matchModifiers,
  extractQuantity,
  buildSearchIndex,
  fastLookup,
  similarityScore
};
