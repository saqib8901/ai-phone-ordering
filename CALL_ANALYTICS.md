# Call Recording & Analytics Documentation

## Overview

Your AI phone ordering system **automatically records and transcribes ALL phone calls** with full speech-to-text conversion, analytics tracking, and real-time WebSocket updates to the dashboard.

---

## ✅ What Gets Recorded

### Every Phone Call Captures:

1. **Full Transcript (Speech-to-Text)**
   - Every user message (customer speech → text)
   - Every assistant message (AI responses)
   - Timestamps for each message
   - Speech-to-text confidence scores (0-1 scale)

2. **Call Metadata**
   - Call SID (unique identifier)
   - Customer phone number
   - Start time & end time
   - Total duration in seconds
   - Final status (completed, failed, escalated)

3. **Order Data**
   - Extracted order items
   - Delivery method (pickup/delivery)
   - Delivery address (if applicable)
   - Customer information

4. **Quality Metrics**
   - Overall confidence score (0-1)
   - Clarification count (how many times AI asked for clarification)
   - Confusion count (how many times customer was confused)
   - Validation errors
   - Average speech-to-text confidence

5. **State Transitions**
   - Full history of conversation states
   - State change timestamps
   - Reasons for transitions

6. **Escalation Data**
   - Whether call was escalated to human
   - Escalation reason
   - Escalation timestamp

---

## 📊 How It Works

### Call Flow:

```
1. Customer calls Twilio number
   ↓
2. callLogger.startCall(callSid, customerPhone)
   - Creates database record
   - Initializes in-memory tracking
   - Broadcasts "call_started" via WebSocket
   ↓
3. During conversation:
   - callLogger.logMessage(callSid, 'user', userSpeech, sttConfidence)
   - callLogger.logMessage(callSid, 'assistant', aiResponse)
   - Real-time confidence scoring
   - State transitions tracked
   ↓
4. Call ends:
   - callLogger.endCall(callSid, status, order, escalated, reason)
   - Saves full transcript to database
   - Calculates final confidence score
   - Broadcasts "call_ended" via WebSocket
   ↓
5. Dashboard updates in real-time
   - Call history table refreshes
   - Analytics metrics update
   - Transcripts available for review
```

### Speech-to-Text (STT):

- **Provider**: Twilio's built-in speech recognition
- **Language Support**: English (en-US) by default, Spanish support available
- **Confidence Scoring**:
  - Twilio provides 0-1 confidence score for each transcription
  - System tracks average confidence across entire call
  - Low confidence calls flagged for review

---

## 🗄️ Database Schema

### `call_logs` Table:

```sql
CREATE TABLE call_logs (
    call_sid TEXT PRIMARY KEY,           -- Unique Twilio call ID
    customer_phone TEXT,                 -- Customer's phone number
    duration_seconds INTEGER,            -- Call length
    transcript TEXT,                     -- Full conversation transcript
    extracted_order TEXT,                -- JSON order data
    validation_errors TEXT,              -- JSON array of errors
    confidence_score REAL,               -- Overall 0-1 score
    final_status TEXT,                   -- completed/failed/escalated
    stt_confidence REAL,                 -- Average STT confidence
    clarification_count INTEGER,         -- # of clarifications
    confusion_count INTEGER,             -- # of confusions
    state_history TEXT,                  -- JSON state transitions
    escalated INTEGER,                   -- 0 or 1
    escalation_reason TEXT,              -- Why escalated
    created_at INTEGER,                  -- Timestamp (ms)
    updated_at INTEGER,                  -- Timestamp (ms)
    tenant_id INTEGER                    -- Multi-tenant support
);
```

---

## 📡 Real-Time WebSocket Events

### Events Broadcast to Dashboard:

1. **call_started**
   ```json
   {
     "type": "call_started",
     "data": {
       "callSid": "CA123...",
       "customerPhone": "+15551234567",
       "timestamp": 1234567890
     }
   }
   ```

2. **call_updated** (every 2 messages)
   ```json
   {
     "type": "call_updated",
     "data": {
       "callSid": "CA123...",
       "messageCount": 6,
       "confusionCount": 0,
       "clarificationCount": 1,
       "timestamp": 1234567890
     }
   }
   ```

3. **call_ended**
   ```json
   {
     "type": "call_ended",
     "data": {
       "callSid": "CA123...",
       "finalStatus": "completed",
       "order": { /* order data */ },
       "timestamp": 1234567890
     }
   }
   ```

4. **new_order**
   ```json
   {
     "type": "new_order",
     "data": { /* complete order object */ }
   }
   ```

5. **call_escalated**
   ```json
   {
     "type": "call_escalated",
     "data": {
       "callSid": "CA123...",
       "reason": "Customer requested manager",
       "timestamp": 1234567890
     }
   }
   ```

---

## 📈 Confidence Scoring Algorithm

### Overall Confidence Score Calculation:

```javascript
score = 1.0

// Factor 1: Average STT Confidence
score *= (average of all STT confidence scores)

// Factor 2: Clarification Penalty
score *= (1 - min(clarificationCount * 0.1, 0.5))

// Factor 3: Confusion Penalty
score *= (1 - min(confusionCount * 0.15, 0.6))

// Factor 4: Validation Error Penalty
score *= (1 - min(validationErrors.length * 0.2, 0.6))

finalScore = max(score, 0)
```

### Confidence Thresholds:

- **High Confidence**: 0.8 - 1.0 (green indicator)
- **Medium Confidence**: 0.5 - 0.79 (yellow indicator)
- **Low Confidence**: 0 - 0.49 (red indicator, flagged for review)

---

## 📋 Demo Call Data

### Available Demo Calls (7 total):

1. **DEMO_CALL_001** - Perfect order, high confidence (0.95)
   - Simple pizza order
   - Clean transcript
   - Completed successfully

2. **DEMO_CALL_002** - Multiple items, high confidence (0.92)
   - Two pizzas + drink
   - 1 clarification
   - Completed successfully

3. **DEMO_CALL_003** - Low confidence call (0.62)
   - Poor audio quality
   - 3 clarifications
   - 1 confusion
   - Completed but flagged

4. **DEMO_CALL_004** - Escalated to human (0.88)
   - Customer requested manager
   - Escalation handled properly

5. **DEMO_CALL_005** - Failed call (0.5)
   - Customer disconnected early
   - No order placed

6. **DEMO_CALL_006** - Excellent call (0.97)
   - Single item order
   - Clean execution

7. **DEMO_CALL_007** - General conversation (0.91)
   - No order (asked about France)
   - Hybrid AI mode example

---

## 🎯 API Endpoints for Analytics

### Available Endpoints (All require JWT auth):

```bash
# Get all call logs
GET /api/calls
Response: Array of all calls (most recent 100)

# Get active calls
GET /api/calls/active
Response: Currently in-progress calls

# Get single call with full transcript
GET /api/calls/:callSid
Response: Complete call data including full transcript

# Get failed calls only
GET /api/calls/failed
Response: Calls with status 'failed' or 'error'

# Get escalated calls only
GET /api/calls/escalated
Response: Calls that were escalated to human

# Get low confidence calls
GET /api/calls?lowConfidence=0.7
Response: Calls below 0.7 confidence threshold

# Get call statistics summary
GET /api/calls/stats/summary
Response: {
  totalCalls: 100,
  completedCalls: 85,
  failedCalls: 10,
  escalatedCalls: 5,
  averageConfidence: 0.87,
  averageDuration: 156
}
```

---

## 🔍 Viewing Transcripts

### Example Transcript Format:

```
[USER]: Hi, I'd like to order a pizza
[ASSISTANT]: Great! What kind of pizza would you like?
[USER]: Large pepperoni please
[ASSISTANT]: Perfect! Pickup or delivery?
[USER]: Delivery to 123 Main Street
[ASSISTANT]: Got it! Your large pepperoni pizza for delivery to 123 Main Street.
Your total will be $18.99. Ready in about 30 minutes. Thanks!
```

### Transcript Features:

- ✅ Speaker labels (USER vs ASSISTANT)
- ✅ Message-level timestamps (stored in database)
- ✅ STT confidence per message (for quality review)
- ✅ Full conversation context preserved
- ✅ Searchable via frontend

---

## 🚀 Frontend Integration

### React Hook Example:

```typescript
// Fetch call history
const { calls, loading } = useCallHistory();

// Display call with transcript
calls.map(call => (
  <CallCard
    callSid={call.callSid}
    phone={call.customerPhone}
    duration={call.durationSeconds}
    status={call.finalStatus}
    confidence={call.confidenceScore}
    transcript={call.transcript} // Full STT transcript
    onClick={() => showTranscriptModal(call)}
  />
))
```

### WebSocket Integration:

```typescript
// Subscribe to real-time updates
ws.on('call_started', (data) => {
  addActiveCall(data);
  showNotification('New call started');
});

ws.on('call_ended', (data) => {
  removeActiveCall(data.callSid);
  refreshCallHistory();
  if (data.order) {
    showNotification('New order placed!');
  }
});
```

---

## 📊 Analytics Use Cases

### 1. Quality Monitoring
- Review low confidence calls
- Identify common confusion points
- Improve AI prompts based on issues

### 2. Performance Tracking
- Track success rate over time
- Monitor average call duration
- Identify peak call times

### 3. Customer Insights
- Repeat customer identification
- Order pattern analysis
- Customer satisfaction signals

### 4. Training Data
- High-quality calls exported for few-shot learning
- Use successful conversations as examples
- Improve AI responses iteratively

### 5. Business Intelligence
- Popular menu items from orders
- Delivery vs pickup preferences
- Revenue tracking

---

## 🛠️ Testing Call Recording

### Option 1: Use Demo Data (Immediate)
Demo calls are auto-created on server startup. Your dashboard should show:
- 7 calls in call history
- Mix of completed, failed, escalated
- Full transcripts available
- Analytics populated

### Option 2: Make a Test Call
1. Get your Twilio phone number from dashboard
2. Call the number from your phone
3. Place a test order
4. Check dashboard for new call entry with transcript

### Option 3: API Testing
```bash
# Get all calls
curl https://ai-phone-ordering-tv3y.onrender.com/api/calls \
  -H "Authorization: Bearer YOUR_TOKEN"

# Get specific call transcript
curl https://ai-phone-ordering-tv3y.onrender.com/api/calls/DEMO_CALL_001 \
  -H "Authorization: Bearer YOUR_TOKEN"
```

---

## ❓ FAQ

### Q: Are phone calls actually recorded (audio)?
**A:** No, we do **NOT** record audio files. We only store:
- Speech-to-text transcripts (text)
- Call metadata
- Analytics data

### Q: Where are transcripts stored?
**A:** In the SQLite database (`data/customers.db` table `call_logs`)

### Q: Can I export call data?
**A:** Yes! Frontend can implement CSV export of call history

### Q: How long are transcripts retained?
**A:** Forever (no automatic deletion). You can implement retention policies as needed.

### Q: Is STT real-time?
**A:** Yes, Twilio transcribes in real-time as the customer speaks

### Q: What if STT gets it wrong?
**A:** The AI is designed to handle misunderstandings by asking clarifying questions. Low confidence is tracked.

### Q: Can I see what the customer ACTUALLY said?
**A:** Yes, the transcript shows the exact STT output. If accuracy is low, confidence scores will reflect that.

---

## 🎯 Next Steps

1. ✅ **Deploy backend** (done - demo calls auto-created)
2. ✅ **Test API endpoints** (use Postman or curl)
3. 🔄 **Build frontend dashboard** (use Lovable.dev prompt)
4. 🔄 **Connect WebSocket** for live updates
5. 🔄 **Make a test call** to verify real recording works

Your system is **fully ready** to record, transcribe, and analyze phone calls! 🎉
