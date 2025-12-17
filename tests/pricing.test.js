// tests/pricing.test.js
const {
  priceKey,
  getItemPriceCents,
  computeOrderTotalCents,
  formatMoney
} = require('../src/lib/pricing');

describe('Pricing', () => {
  describe('priceKey', () => {
    test('generates key with size', () => {
      expect(priceKey('margherita', 'large')).toBe('margherita_large');
    });

    test('generates key without size', () => {
      expect(priceKey('fries', null)).toBe('fries');
    });

    test('handles case insensitivity', () => {
      expect(priceKey('MARGHERITA', 'LARGE')).toBe('margherita_large');
    });

    test('returns null for missing name', () => {
      expect(priceKey('', 'large')).toBeNull();
    });
  });

  describe('getItemPriceCents', () => {
    test('gets price for pizza with size', () => {
      const price = getItemPriceCents('margherita', 'large');
      expect(price).toBe(1899);
    });

    test('gets price for item without size', () => {
      const price = getItemPriceCents('fries', null);
      expect(price).toBe(499);
    });

    test('returns 0 for unknown item', () => {
      const price = getItemPriceCents('unknown', 'large');
      expect(price).toBe(0);
    });
  });

  describe('computeOrderTotalCents', () => {
    test('computes total for single item', () => {
      const order = {
        items: [{ name: 'margherita', size: 'large', quantity: 1 }]
      };
      expect(computeOrderTotalCents(order)).toBe(1899);
    });

    test('computes total for multiple items', () => {
      const order = {
        items: [
          { name: 'margherita', size: 'large', quantity: 2 },
          { name: 'coke', size: 'medium', quantity: 1 }
        ]
      };
      expect(computeOrderTotalCents(order)).toBe(1899 * 2 + 299);
    });

    test('handles quantity multiplier', () => {
      const order = {
        items: [{ name: 'fries', size: null, quantity: 3 }]
      };
      expect(computeOrderTotalCents(order)).toBe(499 * 3);
    });

    test('returns 0 for empty order', () => {
      const order = { items: [] };
      expect(computeOrderTotalCents(order)).toBe(0);
    });
  });

  describe('formatMoney', () => {
    test('formats cents to dollars', () => {
      expect(formatMoney(1899)).toBe('18.99');
    });

    test('handles zero', () => {
      expect(formatMoney(0)).toBe('0.00');
    });

    test('handles single digit cents', () => {
      expect(formatMoney(105)).toBe('1.05');
    });
  });
});
