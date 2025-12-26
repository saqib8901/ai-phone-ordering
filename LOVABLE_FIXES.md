# Lovable.dev Frontend Fixes & Enhancements

## Issue 1: Call Transcripts Not Showing

### Problem:
When viewing calls in the business portal, the speech-to-text transcript content is not displayed.

### Root Cause:
The frontend is likely not parsing or displaying the `transcript` field from the API response correctly.

### Solution for Lovable.dev:

**Paste this prompt into Lovable.dev:**

```
I need to fix the call history display to show full speech-to-text transcripts. Here's what needs to be done:

1. **Update Call History Table** (src/pages/CallHistory.tsx):
   - Add a "View Transcript" button/icon in each row
   - When clicked, open a modal/drawer showing the full transcript
   - Format the transcript nicely with speaker labels

2. **Create Transcript Modal Component** (src/components/TranscriptModal.tsx):
   - Display call metadata: phone number, duration, status, confidence
   - Show full transcript formatted as conversation
   - Parse the transcript string which looks like:
     ```
     [USER]: Hi, I'd like to order a pizza
     [ASSISTANT]: Great! What kind of pizza would you like?
     [USER]: Large pepperoni please
     ```
   - Style it as a chat-like interface:
     - USER messages on left (or customer icon)
     - ASSISTANT messages on right (or bot icon)
   - Add copy button to copy full transcript
   - Add close button

3. **Update API Client** (src/lib/api.ts):
   - Ensure `getCall(callSid)` method is fetching the full call object
   - The transcript field should be included in the response

4. **Fix Call Card/Row Component**:
   - Current: Shows only basic call info
   - Add: "View Details" or eye icon button
   - On click: Fetch full call data with transcript
   - Display in modal

**Example Implementation:**

```typescript
// TranscriptModal.tsx
interface Message {
  role: 'user' | 'assistant';
  content: string;
}

function parseTranscript(transcript: string): Message[] {
  const lines = transcript.split('\n');
  return lines.map(line => {
    const userMatch = line.match(/\[USER\]: (.+)/);
    const assistantMatch = line.match(/\[ASSISTANT\]: (.+)/);

    if (userMatch) {
      return { role: 'user', content: userMatch[1] };
    } else if (assistantMatch) {
      return { role: 'assistant', content: assistantMatch[1] };
    }
    return null;
  }).filter(Boolean);
}

export function TranscriptModal({ callSid, onClose }) {
  const [call, setCall] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.getCall(callSid).then(data => {
      setCall(data);
      setLoading(false);
    });
  }, [callSid]);

  if (loading) return <div>Loading transcript...</div>;

  const messages = parseTranscript(call.transcript);

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Call Transcript - {call.customerPhone}</DialogTitle>
          <DialogDescription>
            Duration: {call.durationSeconds}s |
            Status: {call.finalStatus} |
            Confidence: {(call.confidenceScore * 100).toFixed(0)}%
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {messages.map((msg, idx) => (
            <div
              key={idx}
              className={`flex ${msg.role === 'user' ? 'justify-start' : 'justify-end'}`}
            >
              <div
                className={`max-w-[80%] rounded-lg p-3 ${
                  msg.role === 'user'
                    ? 'bg-gray-100 text-gray-900'
                    : 'bg-blue-600 text-white'
                }`}
              >
                <div className="text-xs font-semibold mb-1">
                  {msg.role === 'user' ? '👤 Customer' : '🤖 AI Assistant'}
                </div>
                <div>{msg.content}</div>
              </div>
            </div>
          ))}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => navigator.clipboard.writeText(call.transcript)}
          >
            Copy Transcript
          </Button>
          <Button onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
```

**In CallHistory.tsx, add:**

```typescript
const [selectedCallSid, setSelectedCallSid] = useState<string | null>(null);

// In your table rows:
<TableRow key={call.callSid}>
  <TableCell>{call.customerPhone}</TableCell>
  <TableCell>{call.finalStatus}</TableCell>
  <TableCell>{call.durationSeconds}s</TableCell>
  <TableCell>
    <Button
      variant="ghost"
      size="sm"
      onClick={() => setSelectedCallSid(call.callSid)}
    >
      <Eye className="w-4 h-4 mr-2" />
      View Transcript
    </Button>
  </TableCell>
</TableRow>

// At the end of the component:
{selectedCallSid && (
  <TranscriptModal
    callSid={selectedCallSid}
    onClose={() => setSelectedCallSid(null)}
  />
)}
```

**Success Criteria:**
- [ ] Call history table has "View Transcript" button in each row
- [ ] Clicking button opens modal with full conversation
- [ ] Transcript is formatted as chat (user vs assistant messages)
- [ ] Modal shows call metadata (phone, duration, confidence)
- [ ] Can copy full transcript to clipboard
- [ ] Works for both admin and business users
```

---

## Issue 2: Render Live Status Indicator

### Problem:
Admin portal should show if the backend (Render) is live/healthy.

### Backend Solution (Already Exists):
The backend has a health check endpoint at `GET /` that returns:
```
AI Ordering (style=cheerful) is running 🍕☎️
```

And a metrics endpoint at `GET /metrics` that returns detailed health info.

### Frontend Solution for Lovable.dev:

**Paste this prompt into Lovable.dev:**

```
I need to add a "Backend Status" indicator to the Admin Portal dashboard. This will show if the Render backend is live and healthy.

**Requirements:**

1. **Create Backend Status Component** (src/components/BackendStatus.tsx):
   - Polls the backend health check every 30 seconds
   - Shows status indicator: 🟢 Online, 🔴 Offline, 🟡 Degraded
   - Displays response time (latency)
   - Shows last checked timestamp
   - Add manual "Refresh" button

2. **Add to Admin Dashboard** (src/pages/Dashboard.tsx):
   - Place status indicator in top-right corner of header
   - Or create a "System Health" card in the dashboard grid
   - Should be visible at all times for admin users

3. **Status Logic**:
   - **Online (🟢)**: Backend responds in <2s with 200 status
   - **Degraded (🟡)**: Backend responds but slow (2-5s) OR circuit breaker open
   - **Offline (🔴)**: Backend doesn't respond or returns error

**Implementation:**

```typescript
// src/components/BackendStatus.tsx
import { useState, useEffect } from 'react';
import { Activity, RefreshCw } from 'lucide-react';

export function BackendStatus() {
  const [status, setStatus] = useState<'online' | 'degraded' | 'offline'>('offline');
  const [latency, setLatency] = useState<number | null>(null);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const [checking, setChecking] = useState(false);

  const checkHealth = async () => {
    setChecking(true);
    const startTime = Date.now();

    try {
      const response = await fetch(
        `${import.meta.env.VITE_API_BASE_URL}/`,
        {
          method: 'GET',
          signal: AbortSignal.timeout(5000) // 5 second timeout
        }
      );

      const responseTime = Date.now() - startTime;
      setLatency(responseTime);
      setLastChecked(new Date());

      if (response.ok) {
        if (responseTime < 2000) {
          setStatus('online');
        } else {
          setStatus('degraded'); // Slow but working
        }
      } else {
        setStatus('offline');
      }
    } catch (err) {
      setStatus('offline');
      setLatency(null);
      setLastChecked(new Date());
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    // Check immediately
    checkHealth();

    // Then check every 30 seconds
    const interval = setInterval(checkHealth, 30000);

    return () => clearInterval(interval);
  }, []);

  const statusConfig = {
    online: {
      color: 'text-green-600',
      bg: 'bg-green-100',
      dot: '🟢',
      label: 'Online'
    },
    degraded: {
      color: 'text-yellow-600',
      bg: 'bg-yellow-100',
      dot: '🟡',
      label: 'Degraded'
    },
    offline: {
      color: 'text-red-600',
      bg: 'bg-red-100',
      dot: '🔴',
      label: 'Offline'
    }
  };

  const config = statusConfig[status];

  return (
    <div className={`flex items-center gap-2 px-3 py-2 rounded-lg ${config.bg}`}>
      <Activity className={`w-4 h-4 ${config.color}`} />
      <div className="flex flex-col">
        <div className="flex items-center gap-2">
          <span className={`text-sm font-medium ${config.color}`}>
            {config.dot} Backend: {config.label}
          </span>
        </div>
        {latency !== null && (
          <span className="text-xs text-gray-600">
            {latency}ms
          </span>
        )}
        {lastChecked && (
          <span className="text-xs text-gray-500">
            Last checked: {lastChecked.toLocaleTimeString()}
          </span>
        )}
      </div>
      <button
        onClick={checkHealth}
        disabled={checking}
        className="ml-2 p-1 hover:bg-white/50 rounded"
      >
        <RefreshCw className={`w-3 h-3 ${checking ? 'animate-spin' : ''}`} />
      </button>
    </div>
  );
}
```

**Add to Dashboard Header:**

```typescript
// In src/pages/Dashboard.tsx or src/components/Header.tsx
import { BackendStatus } from '@/components/BackendStatus';

export function Dashboard() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white shadow-sm">
        <div className="max-w-7xl mx-auto px-4 py-4 flex justify-between items-center">
          <h1 className="text-2xl font-bold">Admin Dashboard</h1>

          <div className="flex items-center gap-4">
            {/* Only show for admin users */}
            {user?.role === 'admin' && <BackendStatus />}

            <button onClick={logout}>Logout</button>
          </div>
        </div>
      </header>

      {/* Rest of dashboard */}
    </div>
  );
}
```

**Alternative: System Health Card**

If you prefer a card in the dashboard grid:

```typescript
// Add to dashboard grid
<div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
  <Card>
    <CardHeader>
      <CardTitle>System Health</CardTitle>
    </CardHeader>
    <CardContent>
      <BackendStatus />

      {/* Optionally add more health indicators */}
      <div className="mt-4 space-y-2">
        <div className="flex justify-between text-sm">
          <span>Database:</span>
          <span className="text-green-600">🟢 Connected</span>
        </div>
        <div className="flex justify-between text-sm">
          <span>WebSocket:</span>
          <span className="text-green-600">🟢 Connected</span>
        </div>
      </div>
    </CardContent>
  </Card>

  {/* Other dashboard cards */}
</div>
```

**Enhanced: Show Circuit Breaker Status**

To show if APIs are having issues:

```typescript
// Add to BackendStatus component
const [metrics, setMetrics] = useState(null);

const checkMetrics = async () => {
  try {
    const token = localStorage.getItem('auth_token');
    const response = await fetch(
      `${import.meta.env.VITE_API_BASE_URL}/metrics`,
      {
        headers: { 'Authorization': `Bearer ${token}` }
      }
    );
    const data = await response.json();
    setMetrics(data);
  } catch (err) {
    console.error('Failed to fetch metrics', err);
  }
};

// In the component render:
{metrics && (
  <div className="mt-2 text-xs">
    <div>OpenAI: {metrics.circuitBreakers?.openai || 'closed'}</div>
    <div>ElevenLabs: {metrics.circuitBreakers?.elevenlabs || 'closed'}</div>
  </div>
)}
```

**Success Criteria:**
- [ ] Backend status indicator visible in admin dashboard
- [ ] Shows 🟢 Online when backend is healthy
- [ ] Shows 🔴 Offline when backend is down
- [ ] Shows 🟡 Degraded when slow or circuit breaker open
- [ ] Displays response time (latency)
- [ ] Auto-refreshes every 30 seconds
- [ ] Manual refresh button works
- [ ] Only visible to admin users
```

---

## Quick Test to Verify Transcript Data

Before implementing frontend changes, verify the backend is sending transcripts correctly:

```bash
# Login as admin
curl -X POST https://ai-phone-ordering-tv3y.onrender.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "admin@demo.com", "password": "demo123"}' \
  | jq -r '.token'

# Use the token to get a call with transcript
curl https://ai-phone-ordering-tv3y.onrender.com/api/calls/DEMO_CALL_001 \
  -H "Authorization: Bearer YOUR_TOKEN_HERE" \
  | jq '.transcript'

# Should return the full transcript string
```

If this returns the transcript, the backend is working correctly and it's a frontend display issue.

---

## Summary

### For Lovable.dev (Copy Both Prompts):

**Prompt 1: Fix Call Transcripts**
```
[Copy the first prompt from "Issue 1" section above]
```

**Prompt 2: Add Backend Status Indicator**
```
[Copy the second prompt from "Issue 2" section above]
```

### Both issues require frontend work in Lovable.dev. The backend is already providing:
1. ✅ Full transcripts in API responses
2. ✅ Health check endpoint at `/`
3. ✅ Metrics endpoint at `/metrics`

The frontend just needs to display them correctly!
