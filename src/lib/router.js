// src/lib/router.js
const { getAllItems, needsSize } = require('./menu');
const { H, composeReply, suggestUpsell, pick, BUSINESS } = require('./hospitality');

/**
 * Extract size from text
 * @param {string} text - User input
 * @returns {string|null} Size or null
 */
function extractSize(text) {
  const m = text.match(/\b(small|medium|large)\b/i);
  return m ? m[1].toLowerCase() : null;
}

/**
 * Extract quantity from text
 * @param {string} text - User input
 * @returns {number} Quantity (default 1)
 */
function extractQuantity(text) {
  const m = text.match(/\b(\d+)\b/);
  return m ? Math.max(1, Math.min(parseInt(m[1], 10), 20)) : 1;
}

/**
 * Extract name from text
 * @param {string} text - User input
 * @returns {string|null} Name or null
 */
function extractName(text) {
  const m = text.match(/\b(name is|i'?m|this is)\s+([A-Za-z][A-Za-z\-']+)/i);
  return m ? m[2] : null;
}

/**
 * Extract phone number from text
 * @param {string} text - User input
 * @returns {string|null} Phone or null
 */
function extractPhone(text) {
  const m = text.match(/(\+?\d[\d \-\(\)]{7,}\d)/);
  return m ? m[1].replace(/[^\d\+]/g, '') : null;
}

/**
 * Extract address from text
 * @param {string} text - User input
 * @returns {string|null} Address or null
 */
function extractAddress(text) {
  if (/\d+ .+ (st|street|ave|avenue|rd|road|blvd|lane|ln|dr|drive)\b/i.test(text)) {
    const m = text.match(/(.+?)$/i);
    return m ? m[0].trim() : null;
  }
  return null;
}

/**
 * Escape regex special characters
 * @param {string} s - String to escape
 * @returns {string} Escaped string
 */
function escRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Find menu item in text
 * @param {string} text - User input
 * @returns {string|null} Item name or null
 */
function findMenuItem(text) {
  const lower = text.toLowerCase();
  for (const item of getAllItems()) {
    const rx = new RegExp(`\\b${escRegex(item).replace(/\s+/g, '\\s+')}\\b`, 'i');
    if (rx.test(lower)) return item;
  }
  return null;
}

/**
 * Get last item from order
 * @param {Object} order - Order object
 * @returns {Object|null} Last item or null
 */
function lastItem(order) {
  const arr = order.items || [];
  return arr.length ? arr[arr.length - 1] : null;
}

/**
 * Set order items (immutable)
 * @param {Object} o - Order object
 * @param {Array} items - New items array
 * @returns {Object} New order object
 */
function setOrder(o, items) {
  return { ...o, items };
}

/**
 * Get next missing slot in order
 * @param {Object} order - Order object
 * @returns {Object|null} Missing slot info or null
 */
function nextMissingSlot(order) {
  if (!order.method) return { slot: 'method', prompt: 'Would you like pickup or delivery?' };
  if (order.method === 'delivery') {
    if (!order.deliveryAddress)
      return { slot: 'deliveryAddress', prompt: "What's the delivery address?" };
    if (!order.name) return { slot: 'name', prompt: 'What name should I put on the order?' };
    if (!order.phone) return { slot: 'phone', prompt: "What's the best phone number?" };
  } else {
    if (!order.name) return { slot: 'name', prompt: 'What name should I put on the order?' };
    if (!order.phone) return { slot: 'phone', prompt: "What's the best phone number?" };
  }
  if (!order.items || order.items.length === 0)
    return { slot: 'item', prompt: 'What can I get started for you?' };
  for (const it of order.items) {
    if (needsSize(it.name) && !it.size)
      return {
        slot: 'size',
        itemName: it.name,
        prompt: `For the ${it.name}, small, medium, or large?`
      };
    if (!it.quantity || it.quantity < 1)
      return {
        slot: 'quantity',
        itemName: it.name,
        prompt: `How many ${it.name} would you like?`
      };
  }
  return null;
}

/**
 * Fast route for common patterns (English only)
 * @param {string} text - User input
 * @param {Object} order - Current order
 * @returns {Object|null} Routing result or null
 */
function fastRoute(text, order) {
  const lower = text.toLowerCase();

  // Hours query
  if (/\b(hours?|open|close)\b/.test(lower)) {
    return {
      reply: `We're open ${BUSINESS.hours}. What can I start for you?`,
      order
    };
  }

  // Address query
  if (/\b(address|where|located|location)\b/.test(lower)) {
    return {
      reply: `We're at ${BUSINESS.address}. Would you like pickup or delivery today?`,
      order
    };
  }

  // Pickup intent
  if (/\b(pick\s?up|to\s?go|take\s?out|pickup)\b/.test(lower)) {
    order = { ...order, method: 'pickup' };
    const ask = nextMissingSlot(order);
    return {
      reply: composeReply({
        lead: `Pickup—${pick(H.acks)}`,
        ask: ask ? ask.prompt : 'What can I get started?'
      }),
      order
    };
  }

  // Delivery intent
  if (/\b(deliver|delivery)\b/.test(lower)) {
    order = { ...order, method: 'delivery' };
    const ask = nextMissingSlot(order);
    return {
      reply: composeReply({
        lead: `Delivery—${pick(H.acks)}`,
        ask: ask ? ask.prompt : "What's the delivery address?"
      }),
      order
    };
  }

  // Name extraction
  const maybeName = extractName(lower);
  if (maybeName && !order.name) {
    order = { ...order, name: maybeName };
    const ask = nextMissingSlot(order);
    return {
      reply: composeReply({
        lead: `${pick(H.acks)} Thanks, ${maybeName}.`,
        ask: ask ? ask.prompt : 'What can I add for you?'
      }),
      order
    };
  }

  // Phone extraction
  const maybePhone = extractPhone(lower);
  if (maybePhone && !order.phone) {
    order = { ...order, phone: maybePhone };
    const ask = nextMissingSlot(order);
    return {
      reply: composeReply({
        lead: `${pick(H.acks)} Got your number.`,
        ask: ask ? ask.prompt : 'Anything else for your order?'
      }),
      order
    };
  }

  // Address extraction
  const maybeAddr = extractAddress(lower);
  if (maybeAddr && !order.deliveryAddress && order.method === 'delivery') {
    order = { ...order, deliveryAddress: maybeAddr };
    const ask = nextMissingSlot(order);
    return {
      reply: composeReply({
        lead: `${pick(H.acks)} Thanks.`,
        ask: ask ? ask.prompt : 'Anything else for the order?'
      }),
      order
    };
  }

  // Remove item
  if (/\b(remove|delete|scratch|cancel)\b/.test(lower)) {
    const which = findMenuItem(lower);
    if (which) {
      const items = [...(order.items || [])];
      const qty = extractQuantity(lower);
      const idx = items.findIndex(i => i.name === which);
      if (idx >= 0) {
        items[idx].quantity = Math.max(0, (items[idx].quantity || 1) - qty);
        if (items[idx].quantity === 0) items.splice(idx, 1);
        order = setOrder(order, items);
        const ask = nextMissingSlot(order);
        return {
          reply: composeReply({
            lead: `${pick(H.acks)} Removed ${which}.`,
            ask: ask ? ask.prompt : suggestUpsell(order)
          }),
          order
        };
      }
    }
  }

  // Change size
  if (/\b(change|make (it|that)|switch)\b/.test(lower) && extractSize(lower)) {
    const size = extractSize(lower);
    const which = findMenuItem(lower) || lastItem(order)?.name;
    if (which) {
      const items = [...(order.items || [])];
      const it = items.find(i => i.name === which);
      if (it && needsSize(which)) {
        it.size = size;
        order = setOrder(order, items);
        const ask = nextMissingSlot(order);
        return {
          reply: composeReply({
            lead: `${pick(H.acks)} ${which} set to ${size}.`,
            ask: ask ? ask.prompt : suggestUpsell(order)
          }),
          order
        };
      }
    }
  }

  // Change quantity
  if (
    /\b(make (it|that)\s+\d+|add (one|another|\d+)|one more|two more|three more|more)\b/.test(
      lower
    )
  ) {
    const qty = extractQuantity(lower);
    const which = findMenuItem(lower) || lastItem(order)?.name;
    if (which) {
      const items = [...(order.items || [])];
      const it = items.find(i => i.name === which);
      if (it) {
        const m = lower.match(/\bmake (it|that)\s+(\d+)\b/);
        if (m) it.quantity = Math.max(1, parseInt(m[2], 10));
        else it.quantity = Math.max(1, (it.quantity || 1) + qty);
        order = setOrder(order, items);
        const ask = nextMissingSlot(order);
        return {
          reply: composeReply({
            lead: `${pick(H.acks)} ${which} quantity updated.`,
            ask: ask ? ask.prompt : suggestUpsell(order)
          }),
          order
        };
      }
    }
  }

  // Update delivery address
  if (order.method === 'delivery') {
    const maybeNewAddr = extractAddress(lower);
    if (maybeNewAddr && maybeNewAddr !== order.deliveryAddress) {
      order = { ...order, deliveryAddress: maybeNewAddr };
      const ask = nextMissingSlot(order);
      return {
        reply: composeReply({
          lead: `${pick(H.acks)} Updated your address.`,
          ask: ask ? ask.prompt : suggestUpsell(order)
        }),
        order
      };
    }
  }

  // Add menu item
  const item = findMenuItem(lower);
  if (item) {
    const qty = extractQuantity(lower);
    const size = extractSize(lower);
    const items = [...(order.items || [])];

    const existing = items.find(
      i => i.name === item && (!needsSize(item) || i.size === size || i.size === null)
    );
    if (existing) {
      existing.size = existing.size || size || null;
      existing.quantity = (existing.quantity || 1) + qty;
    } else {
      items.push({ name: item, size: size || null, quantity: qty, notes: null });
    }

    order = { ...order, items };
    const ask = nextMissingSlot(order);
    const ups = !ask ? suggestUpsell(order) : null;

    const leadBits = [];
    if (size) leadBits.push(`${size} ${item}—added.`);
    else leadBits.push(`${item}—added.`);
    leadBits.unshift(pick(H.acks));

    const reply = composeReply({
      lead: leadBits.join(' '),
      ask: ask ? ask.prompt : null,
      upsell: ups
    });
    return { reply, order };
  }

  return null;
}

module.exports = {
  extractSize,
  extractQuantity,
  extractName,
  extractPhone,
  extractAddress,
  findMenuItem,
  lastItem,
  nextMissingSlot,
  fastRoute
};
