// tests/validators.test.js
const {
  validatePhone,
  validateAddress,
  validateName,
  validateQuantity,
  sanitizeSSML,
  sanitizeText
} = require('../src/lib/validators');

describe('Validators', () => {
  describe('validatePhone', () => {
    test('validates correct phone number', () => {
      const result = validatePhone('555-123-4567');
      expect(result.valid).toBe(true);
      expect(result.value).toBe('5551234567');
    });

    test('rejects too short phone', () => {
      const result = validatePhone('123');
      expect(result.valid).toBe(false);
    });

    test('rejects null phone', () => {
      const result = validatePhone(null);
      expect(result.valid).toBe(false);
    });

    test('cleans phone number formatting', () => {
      const result = validatePhone('+1 (555) 123-4567');
      expect(result.valid).toBe(true);
      expect(result.value).toBe('15551234567');
    });
  });

  describe('validateAddress', () => {
    test('validates correct address', () => {
      const result = validateAddress('123 Main Street');
      expect(result.valid).toBe(true);
      expect(result.value).toBe('123 Main Street');
    });

    test('rejects address without number', () => {
      const result = validateAddress('Main Street');
      expect(result.valid).toBe(false);
    });

    test('rejects too short address', () => {
      const result = validateAddress('123');
      expect(result.valid).toBe(false);
    });

    test('trims whitespace', () => {
      const result = validateAddress('  123 Main St  ');
      expect(result.valid).toBe(true);
      expect(result.value).toBe('123 Main St');
    });
  });

  describe('validateName', () => {
    test('validates correct name', () => {
      const result = validateName('John Smith');
      expect(result.valid).toBe(true);
      expect(result.value).toBe('John Smith');
    });

    test('allows hyphens and apostrophes', () => {
      const result = validateName("Mary O'Brien-Smith");
      expect(result.valid).toBe(true);
    });

    test('rejects names with numbers', () => {
      const result = validateName('John123');
      expect(result.valid).toBe(false);
    });

    test('rejects too short name', () => {
      const result = validateName('J');
      expect(result.valid).toBe(false);
    });
  });

  describe('validateQuantity', () => {
    test('validates correct quantity', () => {
      const result = validateQuantity(5);
      expect(result.valid).toBe(true);
      expect(result.value).toBe(5);
    });

    test('rejects quantity < 1', () => {
      const result = validateQuantity(0);
      expect(result.valid).toBe(false);
    });

    test('rejects quantity > 20', () => {
      const result = validateQuantity(25);
      expect(result.valid).toBe(false);
    });

    test('floors decimal quantities', () => {
      const result = validateQuantity(5.7);
      expect(result.valid).toBe(true);
      expect(result.value).toBe(5);
    });
  });

  describe('sanitizeSSML', () => {
    test('replaces ampersands', () => {
      expect(sanitizeSSML('Mac & Cheese')).toBe('Mac and Cheese');
    });

    test('removes dangerous characters', () => {
      expect(sanitizeSSML('<script>alert("xss")</script>')).toBe('scriptalert(xss)/script');
    });
  });

  describe('sanitizeText', () => {
    test('removes HTML characters', () => {
      expect(sanitizeText('<b>Bold</b>')).toBe('bBold/b');
    });

    test('trims whitespace', () => {
      expect(sanitizeText('  Hello  ')).toBe('Hello');
    });
  });
});
