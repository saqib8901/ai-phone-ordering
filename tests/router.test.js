// tests/router.test.js
const {
  extractSize,
  extractQuantity,
  extractName,
  extractPhone,
  extractAddress,
  findMenuItem,
  nextMissingSlot,
  fastRoute
} = require('../src/lib/router');

describe('Router', () => {
  describe('extractSize', () => {
    test('extracts small', () => {
      expect(extractSize('I want a small pizza')).toBe('small');
    });

    test('extracts medium', () => {
      expect(extractSize('medium coke please')).toBe('medium');
    });

    test('extracts large', () => {
      expect(extractSize('Give me a large')).toBe('large');
    });

    test('returns null if no size', () => {
      expect(extractSize('I want pizza')).toBeNull();
    });
  });

  describe('extractQuantity', () => {
    test('extracts single digit', () => {
      expect(extractQuantity('I want 3 pizzas')).toBe(3);
    });

    test('extracts double digit', () => {
      expect(extractQuantity('Give me 12')).toBe(12);
    });

    test('caps at 20', () => {
      expect(extractQuantity('I need 50 pizzas')).toBe(20);
    });

    test('returns 1 if no number', () => {
      expect(extractQuantity('I want pizza')).toBe(1);
    });
  });

  describe('extractName', () => {
    test('extracts name with "name is"', () => {
      expect(extractName('my name is John')).toBe('John');
    });

    test('extracts name with "I\'m"', () => {
      expect(extractName("I'm Sarah")).toBe('Sarah');
    });

    test('extracts name with "this is"', () => {
      expect(extractName('this is Mike')).toBe('Mike');
    });

    test('returns null if no name pattern', () => {
      expect(extractName('hello there')).toBeNull();
    });
  });

  describe('extractPhone', () => {
    test('extracts phone with dashes', () => {
      const result = extractPhone('555-123-4567');
      expect(result).toBe('5551234567');
    });

    test('extracts phone with parentheses', () => {
      const result = extractPhone('(555) 123-4567');
      expect(result).toBe('5551234567');
    });

    test('extracts phone with plus', () => {
      const result = extractPhone('+1 555 123 4567');
      expect(result).toBe('+15551234567');
    });

    test('returns null if no phone', () => {
      expect(extractPhone('hello world')).toBeNull();
    });
  });

  describe('extractAddress', () => {
    test('extracts street address', () => {
      const result = extractAddress('123 Main Street');
      expect(result).toBe('123 Main Street');
    });

    test('extracts address with abbreviation', () => {
      const result = extractAddress('456 Oak Ave');
      expect(result).toBeTruthy();
    });

    test('returns null for non-address', () => {
      expect(extractAddress('hello world')).toBeNull();
    });
  });

  describe('findMenuItem', () => {
    test('finds pizza', () => {
      expect(findMenuItem('I want a margherita pizza')).toBe('margherita');
    });

    test('finds drink', () => {
      expect(findMenuItem('get me a coke')).toBe('coke');
    });

    test('finds side', () => {
      expect(findMenuItem('add fries')).toBe('fries');
    });

    test('returns null for non-menu item', () => {
      expect(findMenuItem('hello there')).toBeNull();
    });
  });

  describe('nextMissingSlot', () => {
    test('returns method when missing', () => {
      const order = { items: [], method: null };
      const result = nextMissingSlot(order);
      expect(result.slot).toBe('method');
    });

    test('returns deliveryAddress for delivery', () => {
      const order = { items: [], method: 'delivery', deliveryAddress: null };
      const result = nextMissingSlot(order);
      expect(result.slot).toBe('deliveryAddress');
    });

    test('returns name when missing', () => {
      const order = { items: [], method: 'pickup', name: null, phone: '123' };
      const result = nextMissingSlot(order);
      expect(result.slot).toBe('name');
    });

    test('returns null when all filled', () => {
      const order = {
        items: [{ name: 'fries', size: null, quantity: 1 }],
        method: 'pickup',
        name: 'John',
        phone: '123'
      };
      const result = nextMissingSlot(order);
      expect(result).toBeNull();
    });
  });

  describe('fastRoute', () => {
    test('detects pickup intent', () => {
      const result = fastRoute('I want pickup', { items: [] });
      expect(result.order.method).toBe('pickup');
      expect(result.reply).toBeTruthy();
    });

    test('detects delivery intent', () => {
      const result = fastRoute('delivery please', { items: [] });
      expect(result.order.method).toBe('delivery');
      expect(result.reply).toBeTruthy();
    });

    test('adds menu item', () => {
      const result = fastRoute('large pepperoni pizza', { items: [] });
      expect(result.order.items).toHaveLength(1);
      expect(result.order.items[0].name).toBe('pepperoni');
      expect(result.order.items[0].size).toBe('large');
      expect(result.order.items[0].quantity).toBe(1);
    });

    test('extracts name', () => {
      const result = fastRoute('my name is Alice', { items: [] });
      expect(result.order.name).toBe('Alice');
    });

    test('extracts phone', () => {
      const result = fastRoute('555-1234', { items: [], name: 'Alice' });
      expect(result.order.phone).toBe('5551234');
    });

    test('returns null for unhandled input', () => {
      const result = fastRoute('blah blah blah', { items: [] });
      expect(result).toBeNull();
    });

    test('handles hours query', () => {
      const result = fastRoute('what are your hours', { items: [] });
      expect(result.reply).toContain('open');
    });

    test('handles address query', () => {
      const result = fastRoute('where are you located', { items: [] });
      expect(result.reply).toBeTruthy();
    });
  });
});
