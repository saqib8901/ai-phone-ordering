# Troubleshooting Call Issues

## Common Causes of Abrupt Call Hangups

### 1. **OpenAI API Timeout** ⏱️

**Symptom:** Call hangs/drops during conversation, especially after customer speaks

**Cause:** OpenAI takes longer than 2.5 seconds to respond

**Current Timeout:** `OPENAI_TIMEOUT_MS=2500` (2.5 seconds)

**What Happens:**
- Customer speaks
- System sends to OpenAI for processing
- If OpenAI doesn't respond within 2.5s, fallback kicks in
- System says: "Sorry, can you say that again?" (repair line)

**Fix Options:**

```bash
# Option 1: Increase timeout (in .env or Render dashboard)
OPENAI_TIMEOUT_MS=5000  # 5 seconds

# Option 2: Use faster OpenAI model
OPENAI_MODEL=gpt-4o-mini  # Instead of gpt-4-turbo
```

**Check if this is the issue:**
```bash
# Look for timeout logs in production
grep "openai_timeout" logs.txt
grep "Circuit Open" logs.txt
```

---

### 2. **ElevenLabs TTS Timeout** 🔊

**Symptom:** Call hangs after AI should speak but before audio plays

**Cause:** ElevenLabs API slow or fails to generate audio

**Current Config:** No explicit timeout for ElevenLabs

**What Happens:**
- AI generates response text
- Sends to ElevenLabs for audio generation
- If ElevenLabs hangs, call waits indefinitely
- Eventually Twilio times out and hangs up

**Fix:**

Add timeout to ElevenLabs calls in `/src/services/elevenlabs.js`:

```javascript
// Add timeout to fetch call
const controller = new AbortController();
const timeout = setTimeout(() => controller.abort(), 5000); // 5 second timeout

const response = await fetch(url, {
  signal: controller.signal,
  // ... rest of options
});

clearTimeout(timeout);
```

---

### 3. **Circuit Breaker Tripping** 🔌

**Symptom:** Call works initially, then suddenly all calls fail/hang

**Cause:** Too many OpenAI or ElevenLabs failures trigger circuit breaker

**What Happens:**
- System detects multiple failures (5 in a row)
- Circuit breaker "opens" (stops trying to call API)
- Falls back to fast router
- If fast router can't handle request, call may fail

**Check Status:**
```bash
# In production logs, look for:
grep "Circuit Open" logs.txt
grep "Circuit Closed" logs.txt
grep "Circuit Half-Open" logs.txt
```

**Fix:**
Circuit breaker resets automatically after 30 seconds. If it keeps tripping:

```bash
# Increase failure threshold in .env
CIRCUIT_BREAKER_THRESHOLD=10  # Default is 5
CIRCUIT_BREAKER_TIMEOUT=60000  # 60 seconds instead of 30
```

---

### 4. **Twilio Webhook Timeout** ⏲️

**Symptom:** Call hangs, Twilio shows "webhook timeout" error

**Cause:** Your backend takes >10 seconds to respond to Twilio

**Twilio's Hard Limit:** 10 seconds for webhook response

**What Takes Too Long:**
- OpenAI API call (2.5s timeout helps)
- ElevenLabs TTS generation (can be 3-5s for long responses)
- Square order creation (2-4s)
- Multiple sequential API calls

**Check if this is the issue:**
Look at Render logs for request duration:
```bash
# Requests taking >10 seconds
grep "dur_ms" logs.txt | grep -E "[0-9]{5,}"
```

**Fix:**

Option 1: **Use Twilio's `<Say>` instead of ElevenLabs for fallback**

In `/src/lib/twilio.js`:

```javascript
async function sayWithElevenLabs(gather, text, { session, callSid, rate = '100%' }) {
  try {
    // Try ElevenLabs with timeout
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);

    const audioUrl = await elevenlabsService.generateAudio(text, session.langKey);
    clearTimeout(timeout);

    gather.play(audioUrl);
  } catch (err) {
    // Fallback to Twilio TTS
    console.warn('[TTS Fallback] Using Twilio Say instead of ElevenLabs');
    gather.say({ voice: 'Polly.Joanna' }, text);
  }
}
```

Option 2: **Async audio generation** (advanced)

Generate audio asynchronously and play silence while waiting:
```javascript
gather.play({ loop: 1 }, 'https://your-server.com/silence.mp3');
// Queue audio generation in background
```

---

### 5. **Memory/Resource Exhaustion** 💾

**Symptom:** Calls work fine initially, then start failing after server runs for a while

**Cause:** Session data not cleaned up, memory leak

**Check Memory Usage:**
```bash
# In Render dashboard, check memory graph
# If it climbs steadily, there's a leak
```

**Common Leaks:**
- Session objects not cleared after call ends
- WebSocket connections not closed
- Circuit breaker state not reset

**Fix:**

Ensure cleanup happens in `/src/routes/voice.js`:

```javascript
// In finalizeOrderAndHangup:
clearSession(callSid);
stateMachine.cleanup(callSid);
callLogger.endCall(callSid, 'completed', session.order, false, null);

// Also in error handlers
```

---

### 6. **Uncaught Errors** ❌

**Symptom:** Call drops instantly with no response

**Cause:** JavaScript error crashes request handler

**Check Logs:**
```bash
grep "Error:" logs.txt
grep "Uncaught" logs.txt
grep "stack trace" logs.txt
```

**Common Errors:**
- `Cannot read property 'X' of undefined`
- `JSON.parse() failed`
- `TypeError` in LLM response parsing

**Fix:**

All critical paths should have try/catch:

```javascript
router.post('/gather', async (req, res) => {
  try {
    // ... your code
  } catch (err) {
    console.error('[Voice] Error in gather:', err);

    const twiml = new VoiceResponse();
    const gather = twiml.gather(gatherOpts(session));
    gather.say("I'm sorry, I'm having technical difficulties. Let me try again.");

    return res.type('text/xml').send(twiml.toString());
  }
});
```

---

## Diagnostic Steps

### Step 1: Check Recent Call in Database

```bash
# Get last real call (not demo)
sqlite3 data/customers.db "
  SELECT call_sid, final_status, duration_seconds,
         substr(transcript, 1, 200) as preview
  FROM call_logs
  WHERE call_sid NOT LIKE 'DEMO_%'
  ORDER BY created_at DESC
  LIMIT 1;
"
```

**If call exists:** Look at `final_status`:
- `completed` - Call finished normally
- `failed` - Call failed or hung up
- `in_progress` - Call never ended (server crash?)
- `escalated` - Transferred to human

**If no call found:** Call failed before logging started (Twilio webhook issue)

---

### Step 2: Check Render Logs

```bash
# In Render dashboard:
1. Go to your service
2. Click "Logs" tab
3. Search for recent errors:
   - "Error:"
   - "timeout"
   - "Circuit Open"
   - "Failed to"
```

**Look for patterns:**
- Multiple timeouts → Increase OPENAI_TIMEOUT_MS
- Circuit breaker messages → API issues
- Webhook errors → Response too slow
- Parse errors → LLM response format issue

---

### Step 3: Test with curl

```bash
# Simulate Twilio calling /twilio/voice
curl -X POST https://ai-phone-ordering-tv3y.onrender.com/twilio/voice \
  -d "CallSid=TEST_CALL_001" \
  -d "From=+15551234567" \
  -d "To=+15559876543"

# Should return TwiML XML
# If timeout or error, backend has issues
```

---

### Step 4: Check Twilio Debugger

1. Go to Twilio Console
2. Click "Monitor" → "Debugger"
3. Find your recent call
4. Look for errors:
   - **11200** - HTTP connection failure
   - **11205** - HTTP connection timeout
   - **11206** - HTTP connection refused
   - **11750** - TwiML response timeout

---

## Quick Fixes

### Fix 1: Increase All Timeouts

Add to `.env` or Render environment variables:

```bash
OPENAI_TIMEOUT_MS=5000
ELEVENLABS_TIMEOUT_MS=5000
```

### Fix 2: Enable Fallback Mode

Temporarily disable external APIs to test:

```bash
# Use fast router only (no OpenAI)
FAST_ROUTER_ENABLED=true
OPENAI_API_KEY=  # Empty = disabled
```

### Fix 3: Simplify TTS

Use Twilio's built-in TTS instead of ElevenLabs:

```javascript
// In src/lib/twilio.js - temporarily comment out ElevenLabs
gather.say({ voice: 'Polly.Joanna' }, text);
// gather.play(audioUrl);  // Disable ElevenLabs
```

### Fix 4: Add More Logging

Add debug logs to track where it hangs:

```javascript
console.log('[DEBUG] Before OpenAI call');
const result = await getCompletion(...);
console.log('[DEBUG] After OpenAI call, before TTS');
await sayWithElevenLabs(...);
console.log('[DEBUG] After TTS, sending response');
```

---

## Production Monitoring

### Add Healthcheck Endpoint

Already exists: `GET /`

Returns: `AI Ordering (style=cheerful) is running 🍕☎️`

### Monitor Metrics

```bash
# Check system metrics
curl https://ai-phone-ordering-tv3y.onrender.com/metrics

# Returns:
{
  "openai": { "avgLatency": 850, "errorRate": 0.02 },
  "elevenlabs": { "avgLatency": 1200, "errorRate": 0.01 },
  "circuitBreakers": { "openai": "closed", "elevenlabs": "closed" }
}
```

### Set Up Alerts

In Render dashboard:
1. Go to service settings
2. Enable "Health Check Path": `/`
3. Enable "Auto-Deploy": `false` (to prevent broken deploys)

---

## Common Scenarios

### Scenario 1: "Call connects but AI never speaks"

**Likely Cause:** ElevenLabs timeout or failure

**Fix:**
1. Check ElevenLabs API key valid
2. Add timeout to ElevenLabs calls
3. Add fallback to Twilio `<Say>`

---

### Scenario 2: "Call works for first message, hangs on second"

**Likely Cause:** OpenAI timeout on complex request

**Fix:**
1. Increase `OPENAI_TIMEOUT_MS=5000`
2. Use faster model: `gpt-4o-mini`
3. Reduce conversation history length

---

### Scenario 3: "Random hangups, no pattern"

**Likely Cause:** Render free tier cold starts or resource limits

**Fix:**
1. Upgrade Render plan (free tier has limited resources)
2. Keep server warm with cron job ping
3. Monitor memory usage

---

### Scenario 4: "Call immediately disconnects"

**Likely Cause:** Twilio webhook URL wrong or server down

**Fix:**
1. Check Twilio phone number webhook URL
2. Should be: `https://ai-phone-ordering-tv3y.onrender.com/twilio/voice`
3. Test with curl to verify endpoint works

---

## Next Steps

1. **Share Details**: Tell me exactly when the call hung (what you said, what AI said last)
2. **Check Logs**: Look at Render logs for errors around that time
3. **Check Twilio Debugger**: Find the call SID and check for errors
4. **Test Again**: Make another call and watch logs in real-time

I can help debug further if you provide:
- Approximate time of call
- What happened (step by step)
- Any error messages from Twilio debugger
- Render logs from that timeframe
