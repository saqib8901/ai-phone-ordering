# Migration Guide: v1 to v2

This guide helps you migrate from the monolithic `server.js` to the modular v2 architecture.

## What Changed

### Architecture

**v1 (server.js)**
- Single 1362-line file
- In-memory customer data (lost on restart)
- No type validation
- No tests
- Hardcoded configuration

**v2 (server-new.js + modules)**
- 20+ focused modules
- SQLite persistence
- Zod validation + JSDoc types
- 50+ tests with coverage
- JSON configuration files
- Automatic retry for failed orders

## Pre-Migration Checklist

- [ ] Back up current `.env` file
- [ ] Document any customizations made to `server.js`
- [ ] Note current customer data (if any in memory)
- [ ] Test on development/staging first
- [ ] Have rollback plan ready

## Step-by-Step Migration

### 1. Install New Dependencies

```bash
npm install better-sqlite3 zod
npm install --save-dev jest nodemon eslint
```

### 2. Update Environment Variables

Compare your `.env` with `.env.example`:

```bash
# New variables to add:
DATABASE_PATH=./data/customers.db
OPENAI_MODEL=gpt-4o-mini
TTS_MODEL=gpt-4o-mini-tts
TTS_VOICE=alloy
```

### 3. Configure Business Settings

Edit `config/business.json`:

```json
{
  "name": "Your Restaurant Name",
  "address": "Your Address",
  "hours": "Your hours",
  "specialItem": "your daily special"
}
```

### 4. Customize Personas (Optional)

Edit `config/personas.json` to match your brand voice.

### 5. Update Menu & Pricing

**Menu**: `menu.json` (same format)

**Pricing**: Update `src/lib/pricing.js` if prices changed:

```javascript
const PRICE_TABLE = {
  "item_name_size": price_in_cents,
  // ...
};
```

### 6. Test Locally

```bash
# Run new version
npm start

# In another terminal, run old version for comparison
npm run start:old

# Run tests
npm test
```

### 7. Update Twilio Webhooks

**Development/Staging First:**
1. Use ngrok or similar: `ngrok http 3000`
2. Update Twilio webhook to: `https://your-ngrok-url.ngrok.io/twilio/voice`
3. Make test calls
4. Verify all features work

**Production:**
1. Deploy new code without changing webhooks
2. Smoke test the `/test-square` endpoint
3. Update webhook URL
4. Monitor logs closely for first hour

### 8. Enable Twilio Validation (Production)

```bash
# In production .env
TWILIO_VALIDATE=true
```

### 9. Monitor & Verify

Check these after migration:

- [ ] Incoming calls work
- [ ] Language selection works
- [ ] Order placement works
- [ ] Square orders created
- [ ] Customer data persisted
- [ ] Returning customers recognized
- [ ] Failed orders retry automatically

## Feature Mapping

| Feature | v1 Location | v2 Location |
|---------|-------------|-------------|
| Session management | In-memory Map | `src/lib/session.js` |
| Customer profiles | In-memory Map | `src/lib/database.js` |
| Fast routing | Inline code | `src/lib/router.js` |
| OpenAI calls | Inline code | `src/services/openai.js` |
| Square integration | Inline code | `src/services/square.js` |
| Language detection | Inline code | `src/lib/language.js` |
| Pricing | Inline constants | `src/lib/pricing.js` |
| Menu | Inline constants | `src/lib/menu.js` |
| Personas | Inline constants | `config/personas.json` |

## Rollback Plan

If issues arise:

```bash
# 1. Switch back to old server
npm run start:old

# 2. Update Twilio webhook back to old endpoint

# 3. Investigate issue
# Check logs, error messages, database state

# 4. Fix and re-deploy when ready
```

## Common Issues

### "Cannot find module"

```bash
# Ensure all dependencies installed
npm install
```

### "Database is locked"

SQLite uses WAL mode, but if you see locks:

```bash
# Check for hanging connections
lsof data/customers.db

# Restart server
```

### "OpenAI timeout"

Increase timeout in `.env`:

```bash
OPENAI_TIMEOUT_MS=5000
```

### "Square orders not created"

Check credentials and URL:

```bash
# Test connection
curl http://localhost:3000/test-square
```

### Missing customer data

v1 stored customers in memory, v2 in database. Data won't auto-migrate. Options:

1. Start fresh (customers will be recognized after first v2 order)
2. Manually export/import if you logged customer data

## Performance Comparison

Expected improvements:

| Metric | v1 | v2 |
|--------|----|----|
| Fast route latency | N/A | 50-100ms |
| Customer lookup | O(n) Map | O(1) indexed DB |
| Memory usage | Grows unbounded | Stable with TTL |
| Restart impact | Lose all data | Data persisted |
| Failed orders | Lost | Queued for retry |

## Testing Checklist

Before going live:

- [ ] Test language selection (English, Spanish, Chinese)
- [ ] Test mid-call language switch
- [ ] Test pickup order end-to-end
- [ ] Test delivery order with address
- [ ] Test returning customer greeting
- [ ] Test menu item modifications (add, remove, change size)
- [ ] Test Square order creation
- [ ] Test fast router paths (hours, address queries)
- [ ] Test LLM fallback for complex queries
- [ ] Test graceful degradation when OpenAI slow/down
- [ ] Verify admin endpoints work
- [ ] Run full test suite: `npm test`

## Support

If you encounter issues during migration:

1. Check logs for error messages
2. Review this guide's "Common Issues" section
3. Open GitHub issue with:
   - Error message
   - Steps to reproduce
   - Environment (Node version, OS, etc.)

## Post-Migration Optimization

After successful migration:

### Week 1
- Monitor error rates
- Check database size growth
- Review slow query logs
- Gather user feedback

### Week 2-4
- Analyze which fast routes are most used
- Tune OpenAI timeout based on actual latency
- Adjust persona based on sentiment
- Review and adjust pricing if needed

### Month 2+
- Consider TypeScript migration
- Add monitoring/alerting
- Implement A/B testing
- Scale horizontally if needed

## Benefits Realized

After migration, you should see:

✅ **Reliability**: No more data loss on restart
✅ **Maintainability**: Easy to modify isolated modules
✅ **Debuggability**: Smaller files, easier to trace issues
✅ **Testability**: Unit tests catch regressions
✅ **Performance**: Fast router reduces LLM costs
✅ **Observability**: Better logging and error tracking
✅ **Resilience**: Failed orders automatically retry

## Next Steps

Once stable on v2:

1. Delete `server.js` and `server-new.js` → rename to `server.js`
2. Set up CI/CD for automated testing
3. Implement monitoring (Datadog, New Relic, etc.)
4. Plan next features from roadmap
5. Consider open-sourcing improvements

---

**Questions?** Open a GitHub discussion or issue.
