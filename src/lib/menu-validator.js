// src/lib/menu-validator.js

/**
 * Validate a menu item against schema rules
 * @param {Object} item - Menu item to validate
 * @returns {Object} Validation result
 */
function validateMenuItem(item) {
  const errors = [];

  // Name validation
  if (!item.name || typeof item.name !== 'string') {
    errors.push('Item name is required');
  } else if (item.name.length < 2 || item.name.length > 100) {
    errors.push('Item name must be 2-100 characters');
  }

  // Price validation
  if (typeof item.price_cents !== 'number') {
    errors.push('Price is required and must be a number');
  } else if (item.price_cents < 0 || item.price_cents > 100000) {
    errors.push('Price must be between $0 and $1000');
  }

  // Category validation
  if (item.category && typeof item.category !== 'string') {
    errors.push('Category must be a string');
  }

  // Description validation
  if (item.description && typeof item.description !== 'string') {
    errors.push('Description must be a string');
  } else if (item.description && item.description.length > 500) {
    errors.push('Description must be less than 500 characters');
  }

  // Aliases validation
  if (item.aliases) {
    if (!Array.isArray(item.aliases)) {
      errors.push('Aliases must be an array');
    } else if (item.aliases.some(a => typeof a !== 'string')) {
      errors.push('All aliases must be strings');
    }
  }

  // Required choices validation
  if (item.required_choices) {
    if (!Array.isArray(item.required_choices)) {
      errors.push('Required choices must be an array');
    }
  }

  // Optional modifiers validation
  if (item.optional_modifiers) {
    if (!Array.isArray(item.optional_modifiers)) {
      errors.push('Optional modifiers must be an array');
    } else {
      for (const mod of item.optional_modifiers) {
        if (!mod.name || typeof mod.name !== 'string') {
          errors.push('Modifier name is required');
        }
        if (typeof mod.price_cents !== 'number') {
          errors.push('Modifier price must be a number');
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    value: errors.length === 0 ? item : null
  };
}

/**
 * Validate an order against menu schema
 * @param {Object} order - Order to validate
 * @param {Array<Object>} menuItems - Available menu items
 * @returns {Object} Validation result
 */
function validateOrder(order, menuItems) {
  const errors = [];
  const warnings = [];
  const clarifications = [];

  if (!order.items || !Array.isArray(order.items)) {
    return {
      valid: false,
      errors: ['Order must contain items array'],
      warnings: [],
      clarifications: []
    };
  }

  // Build lookup map for fast matching
  const menuMap = new Map();
  const aliasMap = new Map();

  for (const menuItem of menuItems) {
    menuMap.set(menuItem.name.toLowerCase(), menuItem);

    // Add aliases
    if (menuItem.aliases) {
      for (const alias of menuItem.aliases) {
        aliasMap.set(alias.toLowerCase(), menuItem);
      }
    }
  }

  // Validate each order item
  for (let i = 0; i < order.items.length; i++) {
    const orderItem = order.items[i];
    const itemName = orderItem.name?.toLowerCase();

    // Check if item exists
    let menuItem = menuMap.get(itemName) || aliasMap.get(itemName);

    if (!menuItem) {
      errors.push(`Item "${orderItem.name}" not found in menu`);
      continue;
    }

    // Check if item is available
    if (!menuItem.available) {
      warnings.push(`Item "${menuItem.name}" is currently unavailable`);
    }

    // Validate quantity
    if (!orderItem.quantity || orderItem.quantity < 1) {
      errors.push(`Invalid quantity for "${menuItem.name}"`);
    } else if (orderItem.quantity > 20) {
      warnings.push(`Large quantity (${orderItem.quantity}) for "${menuItem.name}"`);
    }

    // Check required choices
    if (menuItem.required_choices && menuItem.required_choices.length > 0) {
      for (const requiredChoice of menuItem.required_choices) {
        const hasChoice = orderItem.modifiers?.some(m =>
          m.toLowerCase().includes(requiredChoice.toLowerCase())
        );

        if (!hasChoice) {
          clarifications.push({
            item: menuItem.name,
            question: `What ${requiredChoice} would you like for your ${menuItem.name}?`,
            required: requiredChoice
          });
        }
      }
    }

    // Validate modifiers compatibility
    if (orderItem.modifiers && menuItem.optional_modifiers) {
      const validModifiers = menuItem.optional_modifiers.map(m => m.name.toLowerCase());

      for (const modifier of orderItem.modifiers) {
        const modLower = modifier.toLowerCase();
        const isValid = validModifiers.some(vm => modLower.includes(vm));

        if (!isValid) {
          warnings.push(`Modifier "${modifier}" may not be available for "${menuItem.name}"`);
        }
      }
    }

    // Check incompatible items
    if (menuItem.incompatible_with && menuItem.incompatible_with.length > 0) {
      for (const otherItem of order.items) {
        if (menuItem.incompatible_with.includes(otherItem.name)) {
          warnings.push(`"${menuItem.name}" and "${otherItem.name}" may not be compatible`);
        }
      }
    }
  }

  return {
    valid: errors.length === 0 && clarifications.length === 0,
    errors,
    warnings,
    clarifications,
    needsClarification: clarifications.length > 0
  };
}

/**
 * Calculate order total with menu prices
 * @param {Object} order - Order object
 * @param {Array<Object>} menuItems - Menu items
 * @returns {Object} Price breakdown
 */
function calculateOrderTotal(order, menuItems) {
  let subtotal = 0;
  const itemBreakdown = [];

  // Build menu map
  const menuMap = new Map();
  const aliasMap = new Map();

  for (const menuItem of menuItems) {
    menuMap.set(menuItem.name.toLowerCase(), menuItem);
    if (menuItem.aliases) {
      for (const alias of menuItem.aliases) {
        aliasMap.set(alias.toLowerCase(), menuItem);
      }
    }
  }

  for (const orderItem of order.items || []) {
    const itemName = orderItem.name?.toLowerCase();
    const menuItem = menuMap.get(itemName) || aliasMap.get(itemName);

    if (!menuItem) {
      itemBreakdown.push({
        name: orderItem.name,
        price: 0,
        error: 'Item not found in menu'
      });
      continue;
    }

    let itemPrice = menuItem.price_cents;

    // Add modifier prices
    if (orderItem.modifiers && menuItem.optional_modifiers) {
      for (const modifier of orderItem.modifiers) {
        const modLower = modifier.toLowerCase();
        const menuMod = menuItem.optional_modifiers.find(m =>
          modLower.includes(m.name.toLowerCase())
        );

        if (menuMod && menuMod.price_cents) {
          itemPrice += menuMod.price_cents;
        }
      }
    }

    const lineTotal = itemPrice * (orderItem.quantity || 1);
    subtotal += lineTotal;

    itemBreakdown.push({
      name: menuItem.name,
      quantity: orderItem.quantity || 1,
      unit_price: itemPrice,
      line_total: lineTotal
    });
  }

  return {
    subtotal_cents: subtotal,
    subtotal_formatted: `$${(subtotal / 100).toFixed(2)}`,
    items: itemBreakdown
  };
}

module.exports = {
  validateMenuItem,
  validateOrder,
  calculateOrderTotal
};
