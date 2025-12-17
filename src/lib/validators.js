// src/lib/validators.js

/**
 * @typedef {Object} ValidationResult
 * @property {boolean} valid
 * @property {string|null} value
 * @property {string|null} error
 */

/**
 * Validates and cleans a phone number
 * @param {string} phone - Raw phone number input
 * @returns {ValidationResult}
 */
function validatePhone(phone) {
  if (!phone || typeof phone !== 'string') {
    return { valid: false, value: null, error: 'Phone number is required' };
  }

  const cleaned = phone.replace(/\D/g, '');

  if (cleaned.length < 10 || cleaned.length > 14) {
    return { valid: false, value: null, error: 'Phone number must be 10-14 digits' };
  }

  return { valid: true, value: cleaned, error: null };
}

/**
 * Validates a delivery address
 * @param {string} address - Street address
 * @returns {ValidationResult}
 */
function validateAddress(address) {
  if (!address || typeof address !== 'string') {
    return { valid: false, value: null, error: 'Address is required' };
  }

  const trimmed = address.trim();

  if (trimmed.length < 5) {
    return { valid: false, value: null, error: 'Address too short' };
  }

  if (trimmed.length > 200) {
    return { valid: false, value: null, error: 'Address too long' };
  }

  // Basic street address validation
  if (!/\d+/.test(trimmed)) {
    return { valid: false, value: null, error: 'Address must contain a street number' };
  }

  return { valid: true, value: trimmed, error: null };
}

/**
 * Validates a customer name
 * @param {string} name - Customer name
 * @returns {ValidationResult}
 */
function validateName(name) {
  if (!name || typeof name !== 'string') {
    return { valid: false, value: null, error: 'Name is required' };
  }

  const trimmed = name.trim();

  if (trimmed.length < 2) {
    return { valid: false, value: null, error: 'Name too short' };
  }

  if (trimmed.length > 50) {
    return { valid: false, value: null, error: 'Name too long' };
  }

  // Only allow letters, spaces, hyphens, apostrophes
  if (!/^[a-zA-Z\s\-']+$/.test(trimmed)) {
    return { valid: false, value: null, error: 'Name contains invalid characters' };
  }

  return { valid: true, value: trimmed, error: null };
}

/**
 * Validates an item quantity
 * @param {number} quantity - Item quantity
 * @returns {ValidationResult}
 */
function validateQuantity(quantity) {
  if (typeof quantity !== 'number' || isNaN(quantity)) {
    return { valid: false, value: null, error: 'Quantity must be a number' };
  }

  if (quantity < 1) {
    return { valid: false, value: null, error: 'Quantity must be at least 1' };
  }

  if (quantity > 20) {
    return { valid: false, value: null, error: 'Quantity cannot exceed 20' };
  }

  return { valid: true, value: Math.floor(quantity), error: null };
}

/**
 * Sanitizes text for SSML output
 * @param {string} text - Raw text
 * @returns {string} Sanitized text
 */
function sanitizeSSML(text = '') {
  return text
    .replace(/&/g, 'and')
    .replace(/</g, '')
    .replace(/>/g, '')
    .replace(/"/g, '')
    .replace(/'/g, '');
}

/**
 * Sanitizes text for general output (prevents XSS if rendered in web UI)
 * @param {string} text - Raw text
 * @returns {string} Sanitized text
 */
function sanitizeText(text = '') {
  return text
    .replace(/[<>\"']/g, '')
    .trim();
}

module.exports = {
  validatePhone,
  validateAddress,
  validateName,
  validateQuantity,
  sanitizeSSML,
  sanitizeText
};
