# API Documentation

## Twilio Webhooks

### POST /twilio/voice

Initial entry point when a call comes in.

**Request** (from Twilio):
```json
{
  "CallSid": "CAxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
  "From": "+15551234567",
  "To": "+15559876543"
}
```

**Response** (TwiML):
```xml
<Response>
  <Gather input="speech" action="/twilio/assistant" language="en-US">
    <Say voice="Polly.Joanna">
      Hi there—thanks for calling! I can speak English, Spanish, and Chinese.
      What language would you like to use today?
    </Say>
  </Gather>
</Response>
```

---

### POST /twilio/assistant

Main conversation handler, called after each user utterance.

**Request** (from Twilio):
```json
{
  "CallSid": "CAxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx",
  "SpeechResult": "I want a large pepperoni pizza",
  "Confidence": "0.95"
}
```

**Response** (TwiML):
```xml
<Response>
  <Gather input="speech" action="/twilio/assistant">
    <Say voice="Polly.Joanna">
      Perfect! Large pepperoni pizza—added. Would you like pickup or delivery?
    </Say>
  </Gather>
</Response>
```

**Flow**:
1. Detect language if not confirmed
2. Check for language switch
3. Try fast router (English only)
4. Fall back to OpenAI if needed
5. Validate and merge order state
6. Check if order complete → finalize or continue gathering

---

## Admin Endpoints

### GET /admin/customers

List all customers with summary stats.

**Response**:
```json
{
  "customers": [
    {
      "phone": "5551234567",
      "name": "John Doe",
      "preferredLanguage": "en",
      "totalOrders": 5,
      "lastOrderAt": 1706745600000
    }
  ]
}
```

---

### GET /admin/customers/:phone

Get detailed customer profile with order history.

**Parameters**:
- `phone` (string): Customer phone number

**Response**:
```json
{
  "customer": {
    "phone": "5551234567",
    "name": "John Doe",
    "langKey": "en",
    "orders": [
      {
        "items": [
          {
            "name": "margherita",
            "size": "large",
            "quantity": 1,
            "notes": null
          }
        ],
        "method": "pickup",
        "name": "John Doe",
        "phone": "5551234567",
        "deliveryAddress": null,
        "done": true,
        "totalCents": 1899,
        "totalFormatted": "$18.99",
        "finishedAt": 1706745600000
      }
    ],
    "createdAt": 1706745600000,
    "updatedAt": 1706745600000
  }
}
```

**Error Response** (404):
```json
{
  "error": "Customer not found"
}
```

---

### POST /admin/reload-menu

Reload menu from `menu.json` file without restarting server.

**Response**:
```json
{
  "ok": true,
  "categories": ["pizza", "drink", "sides", "dessert"]
}
```

---

## Health & Testing

### GET /

Health check endpoint.

**Response** (text/html):
```
AI Ordering (style=cheerful) is running 🍕☎️
```

---

### GET /test-square

Test Square API connection.

**Response** (success):
```json
{
  "message": "Square Sandbox OK ✅",
  "locations": [
    {
      "id": "L0ABCDEFG",
      "name": "Main Location",
      "address": {
        "address_line_1": "123 Main St"
      }
    }
  ]
}
```

**Response** (error):
```json
{
  "message": "Square error ❌",
  "error": {
    "errors": [
      {
        "code": "UNAUTHORIZED",
        "detail": "Invalid access token"
      }
    ]
  }
}
```

---

## Internal Services API

These are not HTTP endpoints but internal module APIs.

### OpenAI Service

```javascript
const openaiService = require('./src/services/openai');

// Check if configured
openaiService.isConfigured(); // => boolean

// Get completion
const result = await openaiService.getCompletion({
  langName: 'English',
  menuCategories: { /* ... */ },
  order: { /* ... */ },
  lastMessage: { role: 'user', content: '...' }
});
// => { completion, dur_ms } | { timeout: true } | { error }

// Parse response
const parsed = openaiService.parseResponse(completion);
// => { success: true, data: { reply, order } } | { success: false, error }
```

---

### Square Service

```javascript
const squareService = require('./src/services/square');

// Check if configured
squareService.isConfigured(); // => boolean

// Create order
const result = await squareService.createOrder({
  order: { /* ... */ },
  totalCents: 1899,
  callSid: 'CA123...'
});
// => { order: {...}, payment: {...} } | null

// Retry failed orders
await squareService.retryFailedOrders(failedOrders);
```

---

### Database Service

```javascript
const db = require('./src/lib/database');

// Save customer
db.saveCustomer({
  phone: '5551234567',
  name: 'John Doe',
  langKey: 'en'
});

// Get customer
const customer = db.getCustomer('5551234567');

// Get customer with orders
const profile = db.getCustomerWithOrders('5551234567');

// Save order
db.saveOrder({
  phone: '5551234567',
  order: { /* ... */ },
  totalCents: 1899
});

// Save failed order for retry
db.saveFailedOrder({
  callSid: 'CA123...',
  order: { /* ... */ },
  error: 'Network timeout'
});

// Get failed orders
const failed = db.getFailedOrdersForRetry();

// Mark retry attempt
db.markFailedOrderRetried(failedOrderId);

// Delete after success
db.deleteFailedOrder(failedOrderId);
```

---

## Data Models

### Order

```typescript
{
  items: Array<{
    name: string;
    size: string | null;
    quantity: number;
    notes: string | null;
  }>;
  method: 'pickup' | 'delivery' | null;
  name: string | null;
  phone: string | null;
  deliveryAddress: string | null;
  done: boolean;
}
```

### Session

```typescript
{
  messages: Array<{
    role: 'user' | 'assistant';
    content: string;
  }>;
  order: Order;
  langKey: string;
  languageConfirmed: boolean;
  greetedReturning: boolean;
  lastSeen: number;
}
```

### Customer Profile

```typescript
{
  phone: string;
  name: string | null;
  langKey: string;
  orders: Array<OrderSnapshot>;
  createdAt: number;
  updatedAt: number;
}
```

---

## Error Handling

### Error Response Format

All errors return appropriate HTTP status codes:

- `400` - Bad Request (invalid input)
- `404` - Not Found (customer, resource)
- `500` - Internal Server Error

```json
{
  "error": "Error message here"
}
```

### OpenAI Errors

**Timeout** (2.5s default):
- Returns hedge response: "Give me a second..."
- Continues conversation

**Rate Limit (429)**:
- Falls back to fast router
- Returns friendly message: "I'm a bit busy, but let's keep going."

**Other Errors**:
- Ends call gracefully
- Returns: "Sorry, I'm having trouble right now."

### Square Errors

- Orders saved to retry queue
- Background job retries every 5 minutes
- Max 3 retry attempts

---

## Rate Limiting

**Recommended** (not included by default):

```javascript
const rateLimit = require('express-rate-limit');

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // limit each IP to 100 requests per windowMs
  message: 'Too many requests from this IP'
});

app.use('/admin', limiter);
```

---

## Authentication

**Current**: None (intended for internal use)

**Recommended for production**:

```javascript
// Basic auth for admin routes
const basicAuth = require('express-basic-auth');

app.use('/admin', basicAuth({
  users: { 'admin': process.env.ADMIN_PASSWORD },
  challenge: true
}));
```

Or use API keys:

```javascript
app.use('/admin', (req, res, next) => {
  const apiKey = req.headers['x-api-key'];
  if (apiKey !== process.env.ADMIN_API_KEY) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  next();
});
```

---

## Webhooks Security

Enable Twilio validation in production:

```bash
TWILIO_VALIDATE=true
```

This validates requests actually come from Twilio using signature verification.

---

## Logging

**Current**: Console logs with JSON format

**Recommended**: Structured logging with Winston, Pino, or similar:

```javascript
const winston = require('winston');

const logger = winston.createLogger({
  format: winston.format.json(),
  transports: [
    new winston.transports.File({ filename: 'error.log', level: 'error' }),
    new winston.transports.File({ filename: 'combined.log' })
  ]
});
```

---

## Monitoring

Key metrics to track:

- **Latency**: Response time per route
- **Error Rate**: Failed requests / total requests
- **LLM Usage**: Token consumption, costs
- **Square Status**: Order creation success rate
- **Database**: Query times, connection pool
- **Memory**: Heap usage, session count

Example with Prometheus:

```javascript
const prometheus = require('prom-client');

const httpRequestDuration = new prometheus.Histogram({
  name: 'http_request_duration_ms',
  help: 'Duration of HTTP requests in ms',
  labelNames: ['route', 'method', 'status']
});

// Instrument routes
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    httpRequestDuration.labels(req.path, req.method, res.statusCode)
      .observe(Date.now() - start);
  });
  next();
});

app.get('/metrics', async (req, res) => {
  res.set('Content-Type', prometheus.register.contentType);
  res.end(await prometheus.register.metrics());
});
```
