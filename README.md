# AI Phone Ordering System - Backend API v2.0

A production-ready, multilingual AI-powered phone ordering **backend API** built with Node.js, OpenAI, Twilio, and Square.

**🎨 Frontend Agnostic:** This is a backend-only REST API. Build your frontend with Lovable, React, Vue, or any framework.

**🌐 Live API:** https://ai-phone-ordering-tv3y.onrender.com

**📖 Full API Documentation:** See [BACKEND_API.md](./BACKEND_API.md) for all endpoints and examples.

## ✨ Features

### 🎯 Core Features
- **Multilingual Support**: English, Spanish, Chinese (Mandarin), with extensibility for more languages
- **Smart Routing**: Fast pattern-matching router for common queries, with LLM fallback for complex interactions
- **Customer Profiles**: SQLite-based persistence for returning customer recognition
- **Order Management**: Complete order flow with pickup/delivery, item selection, and confirmation
- **Payment Integration**: Square POS integration with automatic retry for failed orders
- **Type Safety**: JSDoc types and Zod schemas for runtime validation
- **Error Handling**: Graceful degradation with fallback strategies
- **Hospitality-First**: Configurable personas (cheerful, calm, upscale)

### 🍕 Menu Management (NEW)
- **AI Menu Extraction**: Upload menu images, GPT-4 Vision automatically extracts items
- **Admin Interface**: Manage your menu without touching code
- **Fuzzy Matching**: Natural language understanding with Levenshtein distance
- **Deterministic Pricing**: Database-driven price calculation (no AI hallucination)
- **Validation**: All orders validated against menu schema

### 📊 Observability & Analytics (NEW)
- **Live Dashboard**: Real-time WebSocket-powered monitoring of active calls
- **Call Review**: Complete conversation transcripts with confidence scoring
- **Analytics**: Interactive charts showing trends, patterns, and insights
- **Escalation System**: Auto-escalate low-confidence calls to human agents
- **State Machine**: Explicit call states prevent AI from mixing concerns

### 🔄 Real-Time Features (NEW)
- **WebSocket Events**: Live updates for call start/end, orders, escalations
- **Confidence Scoring**: Multi-factor quality assessment (STT, clarifications, confusion, validation)
- **Call Logging**: Every conversation saved with full observability
- **Human Escalation**: Automatic transfer when quality thresholds not met

## Quick Start

### Prerequisites

- Node.js 18+
- npm or yarn
- Twilio account with phone number
- OpenAI API key
- Square Sandbox/Production account (optional)

### Installation

```bash
# Install dependencies
npm install

# Copy environment template
cp .env.example .env

# Edit .env with your credentials
nano .env

# Seed sample menu (optional - adds 10 sample items)
node scripts/seed-menu.js

# Start server
npm start
```

### Access Dashboards

Once running, visit:

- **Menu Admin**: `http://localhost:3000/public/admin-menu.html` - Manage your menu
- **Live Dashboard**: `http://localhost:3000/public/live-dashboard.html` - Monitor active calls in real-time
- **Call Review**: `http://localhost:3000/public/call-review.html` - Review call history and transcripts
- **Analytics**: `http://localhost:3000/public/analytics.html` - View performance metrics and insights

See [DASHBOARD_GUIDE.md](DASHBOARD_GUIDE.md) for complete dashboard documentation.

### Environment Variables

Create a `.env` file with:

```env
# Required
OPENAI_API_KEY=sk-...
PORT=3000

# Twilio
TWILIO_VALIDATE=false

# Square (optional)
SQUARE_ACCESS_TOKEN=your_square_token
SQUARE_LOCATION_ID=your_location_id
SQUARE_BASE_URL=https://connect.squareupsandbox.com/v2
SQUARE_VERSION=2025-01-15

# Behavior
HOSPITALITY_STYLE=cheerful  # cheerful | calm | upscale
FAST_ROUTER_ENABLED=true
OPENAI_TIMEOUT_MS=2500
BUSY_MODE=normal  # normal | high

# Business Info
MENU_PATH=./menu.json
DATABASE_PATH=./data/customers.db

# Escalation (optional)
ESCALATION_PHONE=+1234567890
MAX_CONFUSION_COUNT=3
MAX_CLARIFICATION_COUNT=4
MIN_CONFIDENCE_THRESHOLD=0.4
ENABLE_AUTO_ESCALATION=true
```

### Run

```bash
# Development with auto-reload
npm run dev

# Production
npm start

# Run tests
npm test

# Run old version (for comparison)
npm run start:old
```

## Architecture

### Directory Structure

```
.
├── src/
│   ├── lib/              # Core utilities
│   │   ├── database.js   # SQLite operations
│   │   ├── schemas.js    # Zod schemas & types
│   │   ├── validators.js # Input validation
│   │   ├── menu.js       # Menu management
│   │   ├── pricing.js    # Price calculations
│   │   ├── session.js    # Session management
│   │   ├── language.js   # Language detection
│   │   ├── hospitality.js# Response composition
│   │   ├── router.js     # Fast routing logic
│   │   ├── customers.js  # Customer profiles
│   │   └── twilio.js     # Twilio helpers
│   ├── services/         # External integrations
│   │   ├── openai.js     # OpenAI API
│   │   └── square.js     # Square API
│   └── routes/           # Express routes
│       ├── voice.js      # Twilio webhooks
│       └── admin.js      # Admin endpoints
├── config/               # Configuration files
│   ├── personas.json     # Hospitality styles
│   ├── languages.json    # Language settings
│   └── business.json     # Business info
├── tests/                # Jest tests
├── data/                 # SQLite database
├── server-new.js         # Main entry point
└── menu.json             # Menu definition
```

### Key Modules

#### Fast Router (`src/lib/router.js`)
Pattern-matching for common queries:
- Pickup/delivery intent
- Menu item extraction
- Name/phone/address parsing
- Quantity/size modifications

Processes ~70% of requests without LLM calls, reducing latency to <100ms.

#### Database (`src/lib/database.js`)
SQLite with:
- Customer profiles (phone, name, language preference)
- Order history
- Failed order retry queue

#### Validation (`src/lib/validators.js`, `src/lib/schemas.js`)
- Input sanitization (phone, address, name)
- Zod schemas for LLM response validation
- SSML sanitization for TTS safety

#### Square Integration (`src/services/square.js`)
- Order creation with idempotency
- Automatic retry queue for failures
- Background job for retrying failed orders every 5 minutes

## API Endpoints

### Twilio Webhooks

- `POST /twilio/voice` - Initial call entry point
- `POST /twilio/assistant` - Main conversation handler

### Admin

- `GET /admin/customers` - List all customers
- `GET /admin/customers/:phone` - Get customer details
- `POST /admin/reload-menu` - Reload menu from file
- `GET /test-square` - Test Square connection

## Testing

```bash
# Run all tests
npm test

# Watch mode
npm test:watch

# Coverage report
npm test -- --coverage
```

Test suites:
- `tests/validators.test.js` - Input validation
- `tests/router.test.js` - Fast routing logic
- `tests/pricing.test.js` - Price calculations
- `tests/language.test.js` - Language detection

## Configuration

### Menu (`menu.json`)

```json
{
  "categories": {
    "pizza": {
      "sizes": ["small", "medium", "large"],
      "items": ["margherita", "pepperoni", "veggie", "hawaiian"]
    },
    "drink": {
      "sizes": ["small", "medium", "large"],
      "items": ["coke", "sprite", "lemonade", "water"]
    },
    "sides": {
      "sizes": [],
      "items": ["garlic bread", "salad", "fries"]
    }
  }
}
```

### Pricing (`src/lib/pricing.js`)

Update `PRICE_TABLE` object (prices in cents):

```javascript
const PRICE_TABLE = {
  "margherita_small": 1299,
  "margherita_medium": 1599,
  // ...
};
```

**TODO**: Move to database or fetch from Square catalog API.

### Personas (`config/personas.json`)

Add new hospitality styles:

```json
{
  "yourStyle": {
    "openers": ["Welcome!"],
    "acks": ["Perfect."],
    "followUps": ["Anything else?"],
    "closers": ["Thank you!"]
  }
}
```

## Deployment

### Twilio Setup

1. Buy a phone number in Twilio console
2. Configure webhook URL: `https://your-domain.com/twilio/voice`
3. Enable validation: `TWILIO_VALIDATE=true` (production only)

### Production Checklist

- [ ] Set `NODE_ENV=production`
- [ ] Enable Twilio webhook validation
- [ ] Use Square production credentials
- [ ] Set up database backups
- [ ] Configure logging (e.g., Winston, Datadog)
- [ ] Add rate limiting (e.g., express-rate-limit)
- [ ] Set up monitoring (uptime, error tracking)
- [ ] Use process manager (PM2, systemd)

### Docker Deployment

```dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --production
COPY . .
EXPOSE 3000
CMD ["node", "server-new.js"]
```

## Performance

### Optimizations

1. **Fast Router**: Bypasses LLM for ~70% of requests
2. **HTTP Keep-Alive**: Reduces connection overhead
3. **OpenAI Timeout**: 2.5s timeout with hedge response
4. **SQLite WAL Mode**: Better concurrent read performance
5. **Session TTL**: Auto-cleanup prevents memory leaks

### Metrics

Average response times:
- Fast router: 50-100ms
- LLM path: 800-1500ms (includes OpenAI API)
- Square order creation: 200-500ms

## Migration from v1

The original `server.js` is preserved. To migrate:

1. Test new version: `npm start`
2. Compare with old: `npm run start:old`
3. Verify all features work
4. Update webhook URLs
5. Monitor for 24-48 hours
6. Delete `server.js` when confident

## Improvements from v1

✅ **Type Safety**: JSDoc + Zod validation
✅ **Database Persistence**: Customer data survives restarts
✅ **Error Handling**: Failed orders queued for retry
✅ **Modularity**: 20+ focused modules vs 1 monolith
✅ **Testing**: 50+ tests with coverage
✅ **Configuration**: Externalized to JSON files
✅ **Documentation**: Comprehensive README + inline docs

## Roadmap

- [ ] TypeScript migration
- [ ] Fetch prices from Square catalog API
- [ ] Redis for session storage (multi-server support)
- [ ] Admin dashboard UI
- [ ] Prometheus metrics export
- [ ] Voice analytics (sentiment, NPS)
- [ ] A/B testing framework for prompts
- [ ] Multi-restaurant support

## Troubleshooting

### OpenAI timeouts

Increase timeout: `OPENAI_TIMEOUT_MS=5000`

### Square orders failing

Check sandbox vs production URL and credentials. View retry queue:

```bash
sqlite3 data/customers.db "SELECT * FROM failed_orders;"
```

### Database locked errors

Check for long-running queries. WAL mode should prevent most locks.

### Memory leaks

Sessions auto-cleanup after 15min. Check with:

```bash
node --expose-gc server-new.js
# Monitor with process managers or APM tools
```

## Contributing

1. Fork the repo
2. Create feature branch: `git checkout -b feature/amazing`
3. Write tests: `npm test`
4. Commit: `git commit -m 'Add amazing feature'`
5. Push: `git push origin feature/amazing`
6. Open PR

## License

ISC

## Support

- GitHub Issues: [Report bugs](https://github.com/yourusername/ai-phone-ordering/issues)
- Discussions: [Ask questions](https://github.com/yourusername/ai-phone-ordering/discussions)
