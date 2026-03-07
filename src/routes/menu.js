// src/routes/menu.js
const express = require('express');
const router = express.Router();
const multer = require('multer');
const db = require('../lib/database');
const dbMulti = require('../lib/database-multitenant');
const { requireAuth } = require('../middleware/auth');
const { validateMenuItem } = require('../lib/menu-validator');
const menuExtractor = require('../services/menu-extractor');

// Convert DB row (price_cents, available) → API format (price, is_available)
function formatItem(row) {
  return {
    id: row.id,
    name: row.name,
    price: row.price_cents / 100,
    category: row.category,
    description: row.description || '',
    is_available: Boolean(row.available),
    aliases: (() => { try { return JSON.parse(row.aliases || '[]'); } catch { return []; } })(),
    required_choices: (() => { try { return JSON.parse(row.required_choices || '[]'); } catch { return []; } })(),
    optional_modifiers: (() => { try { return JSON.parse(row.optional_modifiers || '[]'); } catch { return []; } })(),
    incompatible_with: (() => { try { return JSON.parse(row.incompatible_with || '[]'); } catch { return []; } })(),
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

// Configure multer for file uploads
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

/**
 * GET /api/menu - Get menu items for the authenticated tenant
 */
router.get('/', requireAuth, (req, res) => {
  try {
    const tenantId = req.user.tenantId;
    const rawItems = dbMulti.getMenuItems(tenantId);
    const items = rawItems.map(formatItem);
    res.json({ success: true, count: items.length, items });
  } catch (err) {
    console.error('Error fetching menu items:', err);
    res.status(500).json({ success: false, error: 'Failed to fetch menu items' });
  }
});

/**
 * GET /api/menu/:id - Get single menu item (tenant-scoped)
 */
router.get('/:id', requireAuth, (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const raw = dbMulti.getMenuItemForTenant(id, req.user.tenantId);
    if (!raw) return res.status(404).json({ success: false, error: 'Menu item not found' });
    res.json({ success: true, item: formatItem(raw) });
  } catch (err) {
    console.error('Error fetching menu item:', err);
    res.status(500).json({ success: false, error: 'Failed to fetch menu item' });
  }
});

/**
 * POST /api/menu - Create new menu item for the authenticated tenant
 */
router.post('/', requireAuth, express.json(), (req, res) => {
  try {
    const { name, description, price, category, is_available } = req.body;
    if (!name || price === undefined || !category) {
      return res.status(400).json({ success: false, error: 'name, price, and category are required' });
    }
    const dbItem = {
      name,
      description: description || '',
      price_cents: Math.round(parseFloat(price) * 100),
      category,
      available: is_available !== undefined ? (is_available ? 1 : 0) : 1,
    };
    const id = dbMulti.saveMenuItemForTenant(req.user.tenantId, dbItem);
    const raw = dbMulti.getMenuItemForTenant(id, req.user.tenantId);
    res.status(201).json({ success: true, id, item: formatItem(raw) });
  } catch (err) {
    console.error('Error creating menu item:', err);
    res.status(500).json({ success: false, error: 'Failed to create menu item' });
  }
});

/**
 * PUT /api/menu/:id - Update menu item (tenant-scoped)
 */
router.put('/:id', requireAuth, express.json(), (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const tenantId = req.user.tenantId;
    const existing = dbMulti.getMenuItemForTenant(id, tenantId);
    if (!existing) return res.status(404).json({ success: false, error: 'Menu item not found' });

    const { name, description, price, category, is_available } = req.body;
    const updated = {
      name: name !== undefined ? name : existing.name,
      description: description !== undefined ? description : (existing.description || ''),
      price_cents: price !== undefined ? Math.round(parseFloat(price) * 100) : existing.price_cents,
      category: category !== undefined ? category : existing.category,
      available: is_available !== undefined ? (is_available ? 1 : 0) : existing.available,
    };
    dbMulti.updateMenuItemForTenant(id, tenantId, updated);
    const raw = dbMulti.getMenuItemForTenant(id, tenantId);
    res.json({ success: true, item: formatItem(raw) });
  } catch (err) {
    console.error('Error updating menu item:', err);
    res.status(500).json({ success: false, error: 'Failed to update menu item' });
  }
});

/**
 * DELETE /api/menu/:id - Delete menu item (tenant-scoped)
 */
router.delete('/:id', requireAuth, (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const tenantId = req.user.tenantId;
    const existing = dbMulti.getMenuItemForTenant(id, tenantId);
    if (!existing) return res.status(404).json({ success: false, error: 'Menu item not found' });
    dbMulti.deleteMenuItemForTenant(id, tenantId);
    res.json({ success: true, message: 'Menu item deleted' });
  } catch (err) {
    console.error('Error deleting menu item:', err);
    res.status(500).json({ success: false, error: 'Failed to delete menu item' });
  }
});

/**
 * GET /api/menu/modifiers - Get all modifiers
 */
router.get('/modifiers/all', (req, res) => {
  try {
    const modifiers = db.getAllModifiers();

    res.json({
      success: true,
      count: modifiers.length,
      modifiers
    });
  } catch (err) {
    console.error('Error fetching modifiers:', err);
    res.status(500).json({
      success: false,
      error: 'Failed to fetch modifiers'
    });
  }
});

/**
 * POST /api/menu/modifiers - Create new modifier
 */
router.post('/modifiers', express.json(), (req, res) => {
  try {
    const { name, price_cents = 0, category = null } = req.body;

    if (!name || typeof name !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Modifier name is required'
      });
    }

    const id = db.saveModifier({ name, price_cents, category });

    res.status(201).json({
      success: true,
      id,
      modifier: { id, name, price_cents, category }
    });
  } catch (err) {
    console.error('Error creating modifier:', err);
    res.status(500).json({
      success: false,
      error: 'Failed to create modifier'
    });
  }
});

/**
 * POST /api/menu/upload - Upload menu image for extraction
 */
router.post('/upload', upload.single('menu'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({
        success: false,
        error: 'No file uploaded'
      });
    }

    const businessType = req.body.businessType || 'restaurant';

    // Extract menu items from image
    const extractedItems = await menuExtractor.extractMenuFromImage(
      req.file.buffer,
      businessType
    );

    res.json({
      success: true,
      count: extractedItems.length,
      items: extractedItems,
      needsReview: true,
      message: 'Menu extracted successfully. Please review items before saving.'
    });
  } catch (err) {
    console.error('Error extracting menu from image:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Failed to extract menu from image'
    });
  }
});

/**
 * POST /api/menu/extract-text - Extract menu from text description
 */
router.post('/extract-text', express.json(), async (req, res) => {
  try {
    const { text, businessType = 'restaurant' } = req.body;

    if (!text || typeof text !== 'string') {
      return res.status(400).json({
        success: false,
        error: 'Text is required'
      });
    }

    const extractedItems = await menuExtractor.extractMenuFromText(text, businessType);

    res.json({
      success: true,
      count: extractedItems.length,
      items: extractedItems,
      needsReview: true,
      message: 'Menu extracted successfully. Please review items before saving.'
    });
  } catch (err) {
    console.error('Error extracting menu from text:', err);
    res.status(500).json({
      success: false,
      error: err.message || 'Failed to extract menu from text'
    });
  }
});

/**
 * POST /api/menu/batch - Save multiple menu items at once
 */
router.post('/batch', express.json(), async (req, res) => {
  try {
    const { items } = req.body;

    if (!items || !Array.isArray(items)) {
      return res.status(400).json({
        success: false,
        error: 'Items array is required'
      });
    }

    const results = [];
    const errors = [];

    for (let i = 0; i < items.length; i++) {
      const validation = validateMenuItem(items[i]);

      if (!validation.valid) {
        errors.push({
          index: i,
          item: items[i].name,
          errors: validation.errors
        });
        continue;
      }

      try {
        const id = db.saveMenuItem(items[i]);
        results.push({
          index: i,
          id,
          name: items[i].name
        });
      } catch (err) {
        errors.push({
          index: i,
          item: items[i].name,
          errors: [err.message]
        });
      }
    }

    res.json({
      success: errors.length === 0,
      saved: results.length,
      failed: errors.length,
      results,
      errors
    });
  } catch (err) {
    console.error('Error saving batch menu items:', err);
    res.status(500).json({
      success: false,
      error: 'Failed to save menu items'
    });
  }
});

module.exports = router;
