// src/services/menu-extractor.js
const OpenAI = require('openai');

let openai = null;

// Lazy initialize OpenAI only when needed
function getOpenAI() {
  if (!openai && process.env.OPENAI_API_KEY) {
    openai = new OpenAI({
      apiKey: process.env.OPENAI_API_KEY
    });
  }
  return openai;
}

/**
 * Check if menu extractor is configured
 * @returns {boolean}
 */
function isConfigured() {
  return Boolean(process.env.OPENAI_API_KEY);
}

/**
 * Extract menu items from an image using GPT-4 Vision
 * @param {Buffer} imageBuffer - Image buffer
 * @param {string} businessType - 'restaurant', 'hvac', 'salon', etc.
 * @returns {Promise<Array<Object>>} Extracted menu items
 */
async function extractMenuFromImage(imageBuffer, businessType = 'restaurant') {
  if (!isConfigured()) {
    throw new Error('OpenAI API key not configured');
  }

  const base64Image = imageBuffer.toString('base64');

  const systemPrompt = businessType === 'restaurant'
    ? `You are a menu extraction assistant. Extract all menu items from the image.
For each item, extract:
- name (string)
- price in cents (number)
- category (e.g., "Pizza", "Salad", "Drinks")
- description (if available)
- modifiers/options (array of {name, price_cents})

Return a JSON array of items. Be precise with prices.`
    : `You are a service catalog extraction assistant. Extract all services from the image.
For each service, extract:
- name (string)
- price in cents (number)
- category (e.g., "HVAC Repair", "Installation", "Maintenance")
- description (if available)
- options/add-ons (array of {name, price_cents})

Return a JSON array of services. Be precise with prices.`;

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: systemPrompt
        },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: 'Extract all items from this menu/service list. Return valid JSON only.'
            },
            {
              type: 'image_url',
              image_url: {
                url: `data:image/jpeg;base64,${base64Image}`,
                detail: 'high'
              }
            }
          ]
        }
      ],
      response_format: { type: 'json_object' },
      temperature: 0,
      max_tokens: 4000
    });

    const content = response.choices[0].message.content;
    const parsed = JSON.parse(content);

    // Handle different response formats
    let items = [];
    if (Array.isArray(parsed)) {
      items = parsed;
    } else if (parsed.items && Array.isArray(parsed.items)) {
      items = parsed.items;
    } else if (parsed.menu && Array.isArray(parsed.menu)) {
      items = parsed.menu;
    } else if (parsed.services && Array.isArray(parsed.services)) {
      items = parsed.services;
    }

    // Normalize the items
    return items.map(item => normalizeExtractedItem(item));
  } catch (err) {
    console.error('Menu extraction error:', err.message);
    throw new Error(`Failed to extract menu from image: ${err.message}`);
  }
}

/**
 * Extract menu items from text description
 * @param {string} text - Menu text
 * @param {string} businessType - Business type
 * @returns {Promise<Array<Object>>} Extracted menu items
 */
async function extractMenuFromText(text, businessType = 'restaurant') {
  if (!isConfigured()) {
    throw new Error('OpenAI API key not configured');
  }

  const systemPrompt = `You are a menu extraction assistant. Parse the menu text and extract structured items.
Return a JSON object with an "items" array. Each item should have:
- name (string)
- price_cents (number)
- category (string)
- description (string, optional)
- optional_modifiers (array of {name, price_cents}, optional)

Be precise with prices. Convert all prices to cents (e.g., $15.99 = 1599).`;

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: systemPrompt
        },
        {
          role: 'user',
          content: `Extract menu items from this text:\n\n${text}`
        }
      ],
      response_format: { type: 'json_object' },
      temperature: 0,
      max_tokens: 4000
    });

    const content = response.choices[0].message.content;
    const parsed = JSON.parse(content);

    const items = parsed.items || parsed.menu || parsed.services || [];

    return items.map(item => normalizeExtractedItem(item));
  } catch (err) {
    console.error('Text menu extraction error:', err.message);
    throw new Error(`Failed to extract menu from text: ${err.message}`);
  }
}

/**
 * Normalize extracted item to match database schema
 * @param {Object} item - Extracted item
 * @returns {Object} Normalized item
 */
function normalizeExtractedItem(item) {
  // Ensure price is in cents
  let price_cents = item.price_cents || item.price || 0;

  // Convert dollar amount to cents if needed
  if (typeof price_cents === 'string') {
    price_cents = parseFloat(price_cents.replace(/[$,]/g, '')) * 100;
  } else if (price_cents < 100 && price_cents > 0) {
    // Assume it's in dollars if less than 100
    price_cents = Math.round(price_cents * 100);
  }

  // Normalize modifiers
  let optional_modifiers = item.modifiers || item.options || item.optional_modifiers || [];
  optional_modifiers = optional_modifiers.map(mod => {
    if (typeof mod === 'string') {
      return { name: mod, price_cents: 0 };
    }

    let modPrice = mod.price_cents || mod.price || 0;
    if (typeof modPrice === 'string') {
      modPrice = parseFloat(modPrice.replace(/[$,]/g, '')) * 100;
    }

    return {
      name: mod.name,
      price_cents: Math.round(modPrice)
    };
  });

  return {
    name: item.name,
    price_cents: Math.round(price_cents),
    category: item.category || 'Other',
    description: item.description || null,
    aliases: item.aliases || [],
    required_choices: item.required_choices || [],
    optional_modifiers,
    incompatible_with: item.incompatible_with || []
  };
}

/**
 * Enhance menu with AI-generated aliases
 * @param {Array<Object>} menuItems - Menu items
 * @returns {Promise<Array<Object>>} Menu items with aliases
 */
async function generateAliases(menuItems) {
  if (!isConfigured() || !menuItems || menuItems.length === 0) {
    return menuItems;
  }

  try {
    const itemNames = menuItems.map(item => item.name);

    const response = await openai.chat.completions.create({
      model: 'gpt-4o-mini',
      messages: [
        {
          role: 'system',
          content: 'Generate common aliases/alternative names for menu items. Return JSON object with item names as keys and arrays of aliases as values.'
        },
        {
          role: 'user',
          content: `Generate 2-4 common aliases for each item:\n${itemNames.join('\n')}`
        }
      ],
      response_format: { type: 'json_object' },
      temperature: 0.3,
      max_tokens: 1000
    });

    const aliases = JSON.parse(response.choices[0].message.content);

    return menuItems.map(item => ({
      ...item,
      aliases: aliases[item.name] || item.aliases || []
    }));
  } catch (err) {
    console.error('Alias generation error:', err.message);
    return menuItems; // Return original items if alias generation fails
  }
}

module.exports = {
  isConfigured,
  extractMenuFromImage,
  extractMenuFromText,
  generateAliases
};
