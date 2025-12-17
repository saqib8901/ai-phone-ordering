// src/services/square.js
const axios = require('axios');
const { saveFailedOrder } = require('../lib/database');

const squareAccessToken = process.env.SQUARE_ACCESS_TOKEN;
const squareLocationId = process.env.SQUARE_LOCATION_ID;
const SQUARE_BASE_URL = process.env.SQUARE_BASE_URL || 'https://connect.squareupsandbox.com/v2';
const SQUARE_VERSION = process.env.SQUARE_VERSION || '2025-01-15';

/**
 * Check if Square is configured
 * @returns {boolean}
 */
function isConfigured() {
  return !!(squareAccessToken && squareLocationId);
}

/**
 * Format money in dollars
 * @param {number} cents - Amount in cents
 * @returns {string} Formatted amount (e.g., "19.99")
 */
function formatMoney(cents) {
  return ((cents || 0) / 100).toFixed(2);
}

/**
 * Create a Square order with automatic retry on failure
 * @param {Object} params
 * @param {Object} params.order - Order object
 * @param {number} params.totalCents - Total in cents
 * @param {string} params.callSid - Twilio call SID
 * @returns {Promise<Object|null>} Square order and payment, or null
 */
async function createOrder({ order, totalCents, callSid }) {
  if (!isConfigured()) {
    console.warn('Square not configured, skipping order creation');
    return null;
  }

  const summary = order.items?.length
    ? order.items
        .map(
          i =>
            `${i.quantity} x ${i.size ? i.size + ' ' : ''}${i.name}${
              i.notes ? ` (${i.notes})` : ''
            }`
        )
        .join(', ')
    : 'Unstructured phone order';

  const methodText = order.method || 'pickup';
  const orderIdempotencyKey = `order:${callSid}`;
  const paymentIdempotencyKey = `pay:${callSid}`;

  const orderBody = {
    idempotency_key: orderIdempotencyKey,
    order: {
      location_id: squareLocationId,
      reference_id: order.name || 'Phone Order',
      line_items: [
        {
          name: 'Phone Order',
          quantity: '1',
          base_price_money: { amount: totalCents, currency: 'USD' },
          note: `Method: ${methodText}. Items: ${summary}. Name: ${
            order.name || ''
          }. Phone: ${order.phone || ''}. Address: ${
            order.deliveryAddress || ''
          }. Total: $${formatMoney(totalCents)}`
        }
      ],
      fulfillments: [
        methodText === 'delivery'
          ? {
              type: 'SHIPMENT',
              state: 'PROPOSED',
              shipment_details: {
                recipient: { display_name: order.name || 'Guest' },
                shipping_address: order.deliveryAddress
                  ? { address_line_1: order.deliveryAddress }
                  : undefined
              }
            }
          : {
              type: 'PICKUP',
              state: 'PROPOSED',
              pickup_details: {
                schedule_type: 'ASAP',
                recipient: { display_name: order.name || 'Guest' }
              }
            }
      ]
    }
  };

  const headers = {
    Authorization: `Bearer ${squareAccessToken}`,
    'Content-Type': 'application/json',
    'Square-Version': SQUARE_VERSION
  };

  try {
    // Create order
    const orderRes = await axios.post(`${SQUARE_BASE_URL}/orders`, orderBody, {
      headers,
      timeout: 8000
    });
    const squareOrder = orderRes.data.order;
    console.log('Square order created:', squareOrder.id);

    // Create payment
    const paymentBody = {
      idempotency_key: paymentIdempotencyKey,
      amount_money: { amount: totalCents, currency: 'USD' },
      source_id: 'CASH',
      cash_details: {
        buyer_supplied_money: { amount: totalCents, currency: 'USD' }
      },
      location_id: squareLocationId,
      order_id: squareOrder.id
    };

    const payRes = await axios.post(`${SQUARE_BASE_URL}/payments`, paymentBody, {
      headers,
      timeout: 8000
    });
    console.log('Square payment created:', payRes.data.payment?.id);

    return { order: squareOrder, payment: payRes.data.payment };
  } catch (err) {
    const errorMsg = err.response?.data?.errors?.[0]?.detail || err.message;
    console.error('Square order/payment error:', errorMsg);

    // Save to retry queue
    saveFailedOrder({
      callSid,
      order,
      error: `Square API error: ${errorMsg}`
    });

    return null;
  }
}

/**
 * Test Square connection
 * @returns {Promise<Object>} Test result
 */
async function testConnection() {
  try {
    const response = await axios.get(`${SQUARE_BASE_URL}/locations`, {
      headers: {
        Authorization: `Bearer ${squareAccessToken}`,
        'Content-Type': 'application/json',
        'Square-Version': SQUARE_VERSION
      },
      timeout: 5000
    });
    return {
      success: true,
      locations: response.data.locations || []
    };
  } catch (error) {
    return {
      success: false,
      error: error.response?.data || error.message
    };
  }
}

/**
 * Retry failed orders from the database
 * @param {Array<Object>} failedOrders - List of failed orders
 * @returns {Promise<void>}
 */
async function retryFailedOrders(failedOrders) {
  const { markFailedOrderRetried, deleteFailedOrder } = require('../lib/database');

  for (const failed of failedOrders) {
    console.log(`Retrying failed order ${failed.callSid} (attempt ${failed.retryCount + 1})`);

    const result = await createOrder({
      order: failed.order,
      totalCents: failed.order.totalCents || 0,
      callSid: failed.callSid
    });

    if (result) {
      console.log(`Successfully retried order ${failed.callSid}`);
      deleteFailedOrder(failed.id);
    } else {
      console.log(`Retry failed for order ${failed.callSid}`);
      markFailedOrderRetried(failed.id);
    }
  }
}

module.exports = {
  isConfigured,
  formatMoney,
  createOrder,
  testConnection,
  retryFailedOrders
};
