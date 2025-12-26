# Lovable.dev Frontend Integration Prompt

Copy the prompt below and paste it into Lovable.dev to implement the complete frontend integration for the AI Phone Ordering analytics dashboard.

---

## 📋 PROMPT FOR LOVABLE.DEV:

I need you to create a complete analytics dashboard for my AI phone ordering system. The backend API is already built and secured with JWT authentication. I need you to build the frontend integration that connects to this backend.

### Requirements:

**1. Create API Client (`src/lib/api.ts`)**
- TypeScript class-based API client with JWT token management
- Store tokens in localStorage
- Auto-redirect to login on 401 errors
- Methods for all endpoints: login, verify, getCalls, getActiveCalls, getCallStats, getMetrics, getCustomers, getTenants
- Use fetch API with proper headers (Authorization: Bearer <token>)
- Base URL from environment variable: `import.meta.env.VITE_API_BASE_URL`

**2. Create WebSocket Client (`src/lib/websocket.ts`)**
- WebSocket connection to `import.meta.env.VITE_WS_URL`
- Event listener system for: call_started, call_updated, call_ended, new_order, call_escalated
- Auto-reconnect on disconnect (5 second interval)
- Proper cleanup on disconnect
- TypeScript typed events

**3. Create React Hooks (`src/hooks/useCallData.ts`)**
- `useActiveCalls()` - Fetches active calls and updates via WebSocket
- `useCallStats()` - Fetches call statistics, refreshes every 30 seconds
- `useMetrics()` - Fetches system metrics, refreshes every 10 seconds
- `useCallHistory()` - Fetches all call logs with optional filters
- All hooks should return `{ data, loading, error }` pattern

**4. Create Login Page (`src/pages/Login.tsx`)**
- Email and password form
- Call `api.login()` on submit
- Store token and redirect to /dashboard on success
- Show error messages for invalid credentials
- Modern, clean UI with Tailwind CSS

**5. Create Dashboard Page (`src/pages/Dashboard.tsx`)**
- Header with user info and logout button
- Grid layout with 4 sections:
  1. **Live Calls** - Use `useActiveCalls()` hook, show active calls in real-time
  2. **Call Statistics** - Use `useCallStats()`, show total calls, success rate, avg duration
  3. **Performance Metrics** - Use `useMetrics()`, show system health, response times
  4. **Recent Orders** - Show latest orders from call history
- Use shadcn/ui components (Card, Badge, Table)
- Real-time updates with visual indicators

**6. Create Call History Page (`src/pages/CallHistory.tsx`)**
- Table of all calls with: timestamp, phone, status, duration, transcript preview
- Click row to view full transcript in modal/drawer
- Filters: status (completed/failed/escalated), date range, low confidence
- Pagination (20 per page)
- Export to CSV button

**7. Create Customer Insights Page (`src/pages/Customers.tsx`)**
- List of customers with total orders, last order date, lifetime value
- Click customer to see full order history
- Charts showing top customers, order trends
- Use Recharts for visualizations

**8. Set Up Routing (`src/App.tsx`)**
- React Router with protected routes
- Public: /login
- Protected (require token): /dashboard, /calls, /customers
- Auto-redirect to /login if no token
- Auto-redirect to /dashboard if token exists on /login

**9. Create Auth Context (`src/contexts/AuthContext.tsx`)**
- Provide user info and token state globally
- `login(email, password)` function
- `logout()` function
- `isAuthenticated` boolean
- Auto-verify token on app load with `api.verifyToken()`

**10. Styling Requirements:**
- Use Tailwind CSS for all styling
- Use shadcn/ui components: Card, Badge, Table, Button, Input, Dialog
- Dark mode support (optional but nice)
- Responsive design (mobile-friendly)
- Loading skeletons while fetching data
- Toast notifications for errors/success

### API Endpoints Available:

**Authentication:**
- `POST /api/auth/login` - { email, password } → { token, user }
- `GET /api/auth/verify` - (with Bearer token) → { user }

**Calls:**
- `GET /api/calls` - All call logs
- `GET /api/calls/active` - Currently active calls
- `GET /api/calls/failed` - Failed calls
- `GET /api/calls/escalated` - Escalated calls
- `GET /api/calls/:callSid` - Single call with full transcript
- `GET /api/calls/stats/summary` - Call statistics

**System:**
- `GET /metrics` - System metrics (latency, errors, cache stats)

**Customers:**
- `GET /admin/customers` - All customers with order counts
- `GET /admin/customers/:phone` - Customer profile with order history

**WebSocket Events:**
- `call_started` - { callSid, customerPhone, timestamp }
- `call_updated` - { callSid, messageCount, confusionCount, timestamp }
- `call_ended` - { callSid, finalStatus, order, timestamp }
- `new_order` - { order data }
- `call_escalated` - { callSid, reason, timestamp }

### Implementation Notes:

1. **All API requests must include `Authorization: Bearer <token>` header**
2. **Handle 401 errors by clearing token and redirecting to login**
3. **WebSocket connection should start after successful login**
4. **Use TypeScript for all files**
5. **Add proper error handling and loading states**
6. **Make UI polished and professional - this is for a production dashboard**

### Environment Variables (I will add these myself):
```
VITE_API_BASE_URL=https://ai-phone-ordering-tv3y.onrender.com
VITE_WS_URL=wss://ai-phone-ordering-tv3y.onrender.com
```

**Note:** These should be added as environment variables in your Lovable.dev project settings, NOT in a .env file (Lovable.dev handles environment variables through their dashboard).

### Demo Credentials for Testing:

**IMPORTANT:** Use these demo credentials to test the login and dashboard functionality.

**Admin User (Full Access):**
```
Email: admin@demo.com
Password: demo123
```
- Role: Platform Administrator
- Access: All tenants, all data, admin-only endpoints
- Use this to test: full dashboard, tenant management, all analytics

**Business User (Tenant-Specific Access):**
```
Email: business@demo.com
Password: demo123
```
- Role: Business User
- Access: Demo Pizza Restaurant tenant data only
- Use this to test: tenant-scoped analytics, limited access

**Testing Notes:**
- Login form should accept these credentials and return a valid JWT token
- Admin user should see all data across all tenants
- Business user should only see data for their specific tenant (Demo Pizza Restaurant)
- Both users should be able to view live calls, metrics, and analytics

### Success Criteria:
- [ ] Can login with demo credentials (admin@demo.com / demo123)
- [ ] Dashboard shows live call data updating in real-time
- [ ] Call history loads with full transcripts
- [ ] Metrics display system performance
- [ ] Customer insights show order history
- [ ] Token expiration redirects to login
- [ ] Admin user sees all tenant data, business user sees only their tenant
- [ ] All UI is responsive and polished
- [ ] No console errors

Please implement this complete analytics dashboard with all the features listed above. Make it production-ready with proper error handling, loading states, and a clean, modern UI.

**Remember to test with the demo credentials provided above!**

---

## 📝 REFERENCE CODE

For complete implementation details and full code examples, refer to the `LOVABLE_INTEGRATION.md` file in the repository. It contains:

- Complete TypeScript code for `api.ts` (API client with all methods)
- Complete TypeScript code for `websocket.ts` (WebSocket client)
- Complete TypeScript code for `useCallData.ts` (All React hooks)
- Login component example
- Dashboard component examples
- All endpoint documentation
- Error handling patterns
- Testing procedures

You can copy code directly from that file if needed.
