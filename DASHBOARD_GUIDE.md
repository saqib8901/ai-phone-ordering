# Dashboard & Observability Guide

Complete guide to monitoring, analyzing, and improving your AI phone ordering system.

---

## 📊 Available Dashboards

Your system now includes **three powerful dashboards** for complete observability:

### 1. **Live Dashboard** - Real-Time Monitoring
**URL**: `https://your-app.onrender.com/public/live-dashboard.html`

**What it shows**:
- Active calls happening RIGHT NOW with live duration timers
- Recent orders as they come in
- Real-time metrics (active calls, total today, success rate)
- Live alerts for escalations and issues

**When to use**: During business hours to monitor live call activity

**Key Features**:
- WebSocket-powered real-time updates
- No page refresh needed - updates automatically
- Beautiful gradient interface
- Sound/visual notifications for important events

### 2. **Call Review Dashboard** - Detailed Call Analysis
**URL**: `https://your-app.onrender.com/public/call-review.html`

**What it shows**:
- Complete call history with filters
- Full conversation transcripts
- Confidence scores and issue tracking
- Escalation reasons and validation errors

**When to use**: To review specific calls and troubleshoot issues

**Key Features**:
- Filter by status (completed, failed, escalated)
- Filter by confidence level
- Click any call to see full details
- Auto-refresh every 30 seconds

### 3. **Analytics Dashboard** - Performance Insights
**URL**: `https://your-app.onrender.com/public/analytics.html`

**What it shows**:
- Performance trends over time
- Success rate and confidence metrics
- Issue type breakdown
- Hourly call volume patterns
- AI-generated insights and recommendations

**When to use**: Weekly/monthly to identify trends and optimization opportunities

**Key Features**:
- 7 interactive charts with Chart.js
- Three tabs: Overview, Performance, Insights
- Auto-generated recommendations
- Trend analysis

---

## 🎯 Quick Start

### Access Your Dashboards

Once deployed to Render, visit:

```
https://your-app.onrender.com/public/live-dashboard.html
https://your-app.onrender.com/public/call-review.html
https://your-app.onrender.com/public/analytics.html
```

No authentication required (add auth if needed for production).

---

## 📈 Understanding Metrics

### Success Rate
- **What it is**: Percentage of calls that complete successfully
- **Good**: >85%
- **Needs attention**: <70%
- **How to improve**: Review failed calls, check for common patterns

### Confidence Score
- **What it is**: Combined score based on:
  - Speech-to-text quality (STT confidence from Twilio)
  - Clarification attempts (how many times AI asked "what?")
  - Confusion incidents (how many errors occurred)
  - Validation errors (menu item issues)

- **Score breakdown**:
  - **0.9-1.0** (90-100%): Excellent - clear speech, no issues
  - **0.7-0.9** (70-90%): Good - minor clarifications needed
  - **0.5-0.7** (50-70%): Fair - multiple clarifications
  - **<0.5** (<50%): Poor - likely escalated

### Issue Types

**Confusion Count**:
- When AI encounters an error (OpenAI API failure, parsing error)
- Triggers fallback behavior
- High count (>3) triggers escalation

**Clarification Count**:
- When customer speech isn't detected clearly
- AI asks customer to repeat
- High count (>4) triggers escalation

---

## 🔍 Using the Call Review Dashboard

### Filtering Calls

**By Status**:
- **Completed**: Successful orders placed
- **Failed**: Calls that didn't complete
- **Escalated**: Transferred to human agent
- **In Progress**: Currently active

**By Confidence**:
- **Low Confidence (<70%)**: Calls that struggled
- **Very Low (<50%)**: Serious issues

### Reviewing a Call

Click any call to see:

1. **Call Information**
   - Call SID (unique identifier)
   - Customer phone number
   - Duration and timestamp
   - Final status

2. **Metrics**
   - Overall confidence score
   - STT confidence
   - Confusion/clarification counts

3. **Extracted Order**
   - Items ordered
   - Method (pickup/delivery)
   - Customer details

4. **Full Transcript**
   - Every message exchanged
   - Color-coded (blue=customer, green=AI)
   - Timestamps

5. **Issues**
   - Validation errors
   - Escalation reason (if applicable)

### Common Patterns to Look For

**Repetitive Questions**:
- If AI asks same question multiple times
- Indicates anti-repetition logic may need tuning

**Menu Item Confusion**:
- Customer mentions item AI doesn't recognize
- May need to add aliases to menu items

**Audio Quality Issues**:
- Low STT confidence scores
- May indicate bad phone connection or background noise

---

## 📊 Using the Analytics Dashboard

### Overview Tab

**Key Metrics**:
- Total calls (overall volume)
- Success rate (quality indicator)
- Average duration (efficiency)
- Average confidence (call quality)

**Charts**:
- **Calls Over Time**: Trend line showing volume growth
- **Status Distribution**: Pie chart of call outcomes
- **Confidence Distribution**: Bar chart showing quality spread

### Performance Tab

**Issue Analysis**:
- **Issue Types**: Confusion vs Clarification breakdown
- **Escalation Reasons**: Why calls get escalated
- **Hourly Volume**: When are you busiest?

**Use Cases**:
- Identify peak calling hours → adjust staffing
- See common escalation triggers → improve AI prompts
- Spot issue patterns → target improvements

### Insights Tab

**AI-Generated Recommendations**:
The system analyzes your data and provides actionable insights:

- **High Success Rate**: "Great job! Keep it up"
- **Low Confidence**: "Audio quality issues detected"
- **High Escalations**: "Review escalation triggers"
- **Volume Growth**: "You're scaling successfully"

---

## 🚨 Escalation System

### Automatic Escalation Triggers

Calls automatically escalate when:

1. **Confusion Count ≥ 3**
   - Too many AI errors
   - Customer getting frustrated

2. **Clarification Count ≥ 4**
   - Can't understand customer speech
   - Audio quality issues

3. **Confidence Score < 0.4**
   - Overall quality too low
   - Multiple issues combined

4. **Manual Request**
   - Customer says "human", "agent", "representative"
   - Immediate escalation

### Configuring Escalation

Set in environment variables:

```bash
# Maximum confusion before escalation (default: 3)
MAX_CONFUSION_COUNT=3

# Maximum clarifications before escalation (default: 4)
MAX_CLARIFICATION_COUNT=4

# Minimum confidence threshold (default: 0.4)
MIN_CONFIDENCE_THRESHOLD=0.4

# Phone number to transfer to (required for escalation)
ESCALATION_PHONE=+1234567890

# Enable/disable auto-escalation (default: true)
ENABLE_AUTO_ESCALATION=true
```

### What Happens During Escalation

1. AI says: "Let me connect you with one of our team members..."
2. Call transfers to `ESCALATION_PHONE`
3. Call logged as "escalated" with reason
4. WebSocket broadcasts escalation alert
5. Dashboard shows red alert notification

---

## 🔄 Real-Time Features (WebSocket)

### Live Dashboard Updates

**Events Broadcasted**:

1. **call_started**
   ```json
   {
     "type": "call_started",
     "data": {
       "callSid": "CA123...",
       "customerPhone": "+1234567890",
       "timestamp": 1234567890
     }
   }
   ```

2. **call_updated**
   ```json
   {
     "type": "call_updated",
     "data": {
       "callSid": "CA123...",
       "messageCount": 6,
       "confusionCount": 0,
       "clarificationCount": 1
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
       "order": { ... }
     }
   }
   ```

4. **new_order**
   ```json
   {
     "type": "new_order",
     "data": {
       "items": [...],
       "method": "delivery",
       "name": "John Doe"
     }
   }
   ```

5. **call_escalated**
   ```json
   {
     "type": "call_escalated",
     "data": {
       "callSid": "CA123...",
       "reason": "High confusion count (3)"
     }
   }
   ```

### WebSocket Connection

**Endpoint**: `ws://your-domain.com/ws` (or `wss://` for HTTPS)

**Auto-Reconnect**: Automatically reconnects if connection drops

**Client Limit**: No limit - all dashboards can connect simultaneously

---

## 📡 API Endpoints

### Call Logs API

**Get All Calls**:
```bash
GET /api/calls
```

**Get Failed Calls**:
```bash
GET /api/calls/failed
```

**Get Escalated Calls**:
```bash
GET /api/calls/escalated
```

**Get Active Calls**:
```bash
GET /api/calls/active
```

**Get Specific Call**:
```bash
GET /api/calls/:callSid
```

**Get Statistics**:
```bash
GET /api/calls/stats/summary
```

**Response Example**:
```json
{
  "success": true,
  "stats": {
    "totalCalls": 156,
    "activeCalls": 2,
    "completedCalls": 142,
    "failedCalls": 8,
    "escalatedCalls": 6,
    "lowConfidenceCalls": 12,
    "avgConfidence": "0.82",
    "avgDuration": 87,
    "successRate": "91.0"
  }
}
```

---

## 🎨 Customizing Dashboards

### Changing Colors

Edit the CSS in each HTML file:

**Live Dashboard** (`live-dashboard.html`):
```css
/* Change gradient background */
background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
/* Your custom gradient */
```

**Call Review** (`call-review.html`):
```css
/* Change accent color */
.status-badge.status-completed {
  background: #your-color;
}
```

### Adding Your Logo

Add to the header section:
```html
<div class="header">
  <img src="/your-logo.png" alt="Logo" height="40">
  <h1>Live Dashboard</h1>
</div>
```

### Changing Refresh Rates

**Live Dashboard**:
```javascript
// Change from 1000ms (1s) to your preference
setInterval(() => {
  if (activeCalls.size > 0) {
    renderActiveCalls();
  }
}, 1000);
```

**Call Review**:
```javascript
// Change from 30000ms (30s)
setInterval(() => {
  loadStats();
  loadCalls();
}, 30000);
```

---

## 🔒 Adding Authentication (Optional)

To protect your dashboards, add basic auth middleware:

```javascript
// server-new.js
const basicAuth = require('express-basic-auth');

app.use('/public', basicAuth({
  users: { 'admin': 'your-password' },
  challenge: true
}));
```

Or use environment variables:
```bash
DASHBOARD_USERNAME=admin
DASHBOARD_PASSWORD=secure-password
```

---

## 📱 Mobile Responsiveness

All dashboards are fully responsive and work on:
- Desktop (1920x1080 and above)
- Tablet (768px - 1024px)
- Mobile (375px - 767px)

Best viewed on desktop for full analytics experience.

---

## 🐛 Troubleshooting

### Dashboard Not Loading

**Issue**: "Cannot GET /public/..."
**Fix**: Ensure server is running and `/public` route is mounted

**Issue**: WebSocket not connecting
**Fix**: Check browser console for errors, ensure WSS (not WS) for HTTPS

### No Data Showing

**Issue**: Empty dashboards
**Fix**: Make test calls to populate data

**Issue**: Old data showing
**Fix**: Click refresh button or wait for auto-refresh

### Charts Not Rendering

**Issue**: Blank chart areas
**Fix**: Ensure Chart.js CDN is loading (check browser console)

---

## 🚀 Performance Tips

1. **Limit Active Connections**:
   - Close unused dashboard tabs
   - WebSocket broadcasts to all clients

2. **Database Cleanup**:
   - Call logs table grows over time
   - Consider archiving old logs (>30 days)

3. **Caching**:
   - API responses are real-time (no caching)
   - Add caching for stats endpoint if needed

---

## 📊 Example Workflows

### Daily Monitoring

**Morning** (9 AM):
1. Open Live Dashboard
2. Check yesterday's stats
3. Review any failed calls from overnight

**During Business Hours**:
1. Keep Live Dashboard open
2. Monitor active calls in real-time
3. Respond to escalation alerts immediately

**End of Day** (5 PM):
1. Check Analytics Dashboard
2. Review success rate for the day
3. Note any patterns or issues

### Weekly Review

**Every Monday**:
1. Open Analytics Dashboard
2. Review "Insights" tab
3. Compare week-over-week metrics
4. Identify improvement opportunities

### Incident Response

**When Success Rate Drops**:
1. Go to Call Review Dashboard
2. Filter by "Failed" status
3. Review last 10 failed calls
4. Identify common pattern
5. Fix issue (menu items, prompts, etc.)

---

## 🎯 Success Metrics

Track these KPIs weekly:

| Metric | Target | Action if Below |
|--------|--------|----------------|
| Success Rate | >85% | Review failed calls |
| Avg Confidence | >0.75 | Check audio quality |
| Escalation Rate | <10% | Tune escalation thresholds |
| Avg Duration | <120s | Optimize conversation flow |

---

## 🔗 Quick Links

- **Live Dashboard**: `/public/live-dashboard.html`
- **Call Review**: `/public/call-review.html`
- **Analytics**: `/public/analytics.html`
- **Menu Management**: `/public/admin-menu.html`

---

## 💡 Pro Tips

1. **Use Multiple Monitors**: Live Dashboard on one, Call Review on another
2. **Set Browser to Auto-Refresh**: If not using WebSocket
3. **Export Data**: Use browser dev tools → Network → Export HAR
4. **Screenshot Issues**: Use browser screenshot for bug reports
5. **Share Links**: Send direct links to specific calls for team review

---

## 🆘 Support

For issues or questions:
1. Check browser console for errors
2. Review [README.md](README.md) for general setup
3. Check [MENU_SYSTEM.md](MENU_SYSTEM.md) for menu issues

---

**Built with ❤️ using Claude Code**
