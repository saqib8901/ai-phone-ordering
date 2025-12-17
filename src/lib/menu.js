// src/lib/menu.js
const fs = require('fs');
const path = require('path');

const MENU_PATH = process.env.MENU_PATH || path.join(__dirname, '../../menu.json');

const DEFAULT_MENU = {
  categories: {
    pizza: {
      sizes: ['small', 'medium', 'large'],
      items: ['margherita', 'pepperoni', 'veggie', 'hawaiian']
    },
    drink: {
      sizes: ['small', 'medium', 'large'],
      items: ['coke', 'sprite', 'lemonade', 'water']
    },
    sides: { sizes: [], items: ['garlic bread', 'salad', 'fries'] },
    dessert: { sizes: [], items: ['tiramisu', 'cheesecake', 'brownie'] }
  }
};

let MENU = loadMenu();

/**
 * Load menu from file or use default
 * @returns {Object} Menu object
 */
function loadMenu() {
  try {
    if (fs.existsSync(MENU_PATH)) {
      const data = JSON.parse(fs.readFileSync(MENU_PATH, 'utf8'));
      console.log('Menu loaded from', MENU_PATH);
      return data;
    }
  } catch (e) {
    console.error('Failed to load menu.json; using default:', e.message);
  }
  return DEFAULT_MENU;
}

/**
 * Reload menu from file
 * @returns {Object} Menu object
 */
function reloadMenu() {
  MENU = loadMenu();
  return MENU;
}

/**
 * Get all menu items as flat array
 * @returns {string[]} Array of item names
 */
function getAllItems() {
  return Object.values(MENU.categories).flatMap(c => c.items);
}

/**
 * Get available sizes for an item
 * @param {string} item - Item name
 * @returns {string[]} Array of sizes
 */
function getSizesFor(item) {
  for (const cfg of Object.values(MENU.categories)) {
    if (cfg.items.includes(item)) return cfg.sizes || [];
  }
  return [];
}

/**
 * Get category for an item
 * @param {string} item - Item name
 * @returns {string|null} Category name or null
 */
function getCategoryOf(item) {
  for (const [cat, cfg] of Object.entries(MENU.categories)) {
    if (cfg.items.includes(item)) return cat;
  }
  return null;
}

/**
 * Check if item requires a size
 * @param {string} item - Item name
 * @returns {boolean}
 */
function needsSize(item) {
  return (getSizesFor(item) || []).length > 0;
}

/**
 * Get menu categories
 * @returns {Object} Categories object
 */
function getCategories() {
  return MENU.categories;
}

module.exports = {
  loadMenu,
  reloadMenu,
  getAllItems,
  getSizesFor,
  getCategoryOf,
  needsSize,
  getCategories
};
