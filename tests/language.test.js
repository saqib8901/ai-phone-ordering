// tests/language.test.js
const {
  detectLanguageKey,
  mentionsLanguageWords,
  isLanguageQuestion,
  getLanguage
} = require('../src/lib/language');

describe('Language', () => {
  describe('detectLanguageKey', () => {
    test('detects Spanish', () => {
      expect(detectLanguageKey('I want Spanish')).toBe('es');
      expect(detectLanguageKey('español please')).toBe('es');
    });

    test('detects Chinese', () => {
      expect(detectLanguageKey('Chinese please')).toBe('zh');
      expect(detectLanguageKey('Mandarin')).toBe('zh');
    });

    test('detects English', () => {
      expect(detectLanguageKey('English please')).toBe('en');
    });

    test('detects French', () => {
      expect(detectLanguageKey('French please')).toBe('fr');
    });

    test('returns null for no language', () => {
      expect(detectLanguageKey('pizza please')).toBeNull();
    });
  });

  describe('mentionsLanguageWords', () => {
    test('detects language mention', () => {
      expect(mentionsLanguageWords('what language do you speak')).toBe(true);
      expect(mentionsLanguageWords('Spanish please')).toBe(true);
    });

    test('returns false for no mention', () => {
      expect(mentionsLanguageWords('I want pizza')).toBe(false);
    });
  });

  describe('isLanguageQuestion', () => {
    test('detects language question', () => {
      expect(isLanguageQuestion('what languages do you speak')).toBe(true);
      expect(isLanguageQuestion('do you speak Spanish')).toBe(true);
      expect(isLanguageQuestion('can you speak Chinese')).toBe(true);
    });

    test('detects Spanish language question', () => {
      expect(isLanguageQuestion('hablas español')).toBe(true);
    });

    test('returns false for non-question', () => {
      expect(isLanguageQuestion('I want pizza')).toBe(false);
    });
  });

  describe('getLanguage', () => {
    test('gets English config', () => {
      const lang = getLanguage('en');
      expect(lang.code).toBe('en-US');
      expect(lang.name).toBe('English');
    });

    test('gets Spanish config', () => {
      const lang = getLanguage('es');
      expect(lang.code).toBe('es-ES');
      expect(lang.name).toBe('Spanish');
    });

    test('falls back to English for unknown', () => {
      const lang = getLanguage('unknown');
      expect(lang.code).toBe('en-US');
    });
  });
});
