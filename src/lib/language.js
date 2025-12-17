// src/lib/language.js
const fs = require('fs');
const path = require('path');

const LANGUAGES_PATH = path.join(__dirname, '../../config/languages.json');
const LANGUAGE_OPTIONS = JSON.parse(fs.readFileSync(LANGUAGES_PATH, 'utf8'));
const DEFAULT_LANG_KEY = 'en';

/**
 * Detect language key from text
 * @param {string} text - User input text
 * @returns {string|null} Language key or null
 */
function detectLanguageKey(text = '') {
  const t = text.toLowerCase();

  // English + Spanish words
  if (/(spanish|espanol|español)/.test(t)) return 'es';
  // Chinese / Mandarin
  if (/(chinese|mandarin|mandarín|mandarin chinese)/.test(t)) return 'zh';

  // Extra languages
  if (/(hindi|हिंदी)/.test(t)) return 'hi';
  if (/(russian|русский)/.test(t)) return 'ru';
  if (/(arabic|عربي|عربية)/.test(t)) return 'ar';
  if (/(french|français|francais)/.test(t)) return 'fr';
  if (/(english|inglés|ingles)/.test(t)) return 'en';

  return null;
}

/**
 * Check if text mentions language-related words
 * @param {string} text - User input text
 * @returns {boolean}
 */
function mentionsLanguageWords(text = '') {
  const t = text.toLowerCase();
  return /(language|idioma|spanish|espanol|español|chinese|mandarin)/.test(t);
}

/**
 * Check if text is asking about languages
 * @param {string} text - User input text
 * @returns {boolean}
 */
function isLanguageQuestion(text = '') {
  const t = text.toLowerCase();
  return (
    /\b(what|which)\s+languages?\s+(do you|can you)?\s*(speak|talk)?\b/.test(t) ||
    /\bdo you speak\b/.test(t) ||
    /\bcan you speak\b/.test(t) ||
    /\bhablas español\b/.test(t) ||
    /你会说中文/.test(t) ||
    /會說中文/.test(t)
  );
}

/**
 * Get language option by key
 * @param {string} langKey - Language key
 * @returns {Object} Language option
 */
function getLanguage(langKey) {
  return LANGUAGE_OPTIONS[langKey] || LANGUAGE_OPTIONS[DEFAULT_LANG_KEY];
}

module.exports = {
  LANGUAGE_OPTIONS,
  DEFAULT_LANG_KEY,
  detectLanguageKey,
  mentionsLanguageWords,
  isLanguageQuestion,
  getLanguage
};
