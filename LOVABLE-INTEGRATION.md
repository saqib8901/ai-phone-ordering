# Lovable Frontend Integration Guide

This guide helps debug connection issues between the Lovable frontend and the backend API.

## Quick Test: Is the Backend Working?

### 1. Start the Backend Server
```bash
npm start
```

You should see:
```
Server running on port 3000
✅ Demo users initialized
```

### 2. Run the Test Script
```bash
./test-api.sh
```

This will test all the API endpoints. If all tests pass, **the backend is working** and the issue is in Lovable.

---

## Common Issues & Solutions

### Issue 1: "Already have pending request" but no request visible

**Cause**: Frontend is not calling the backend - using mock/cached data

**Solution in Lovable**:
1. Check the API base URL is set correctly
2. Verify authentication token is being sent
3. Check browser console for errors
4. Clear browser cache/local storage

### Issue 1B: Users/Tenants Not Persisting After Signup

**Symptom**: User signs up in Lovable, but data is lost when backend restarts. Admin portal doesn't see new tenants.

**Cause**: Lovable is saving to **Supabase** (cloud database), but backend uses **SQLite** (local file database). These are two separate databases that don't communicate.

**Solution in Lovable**:
**DON'T use Supabase for authentication.** Call the backend API instead:

```javascript
// ❌ WRONG: Using Supabase
const { data, error } = await supabase.auth.signUp({ email, password });

// ✅ CORRECT: Using backend API
const response = await fetch('http://localhost:3000/api/auth/signup', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    email,
    password,
    fullName,
    businessName,
    businessType,
    phoneNumber
  })
});

const { success, token, user } = await response.json();

if (success) {
  // Store token for authenticated requests
  localStorage.setItem('token', token);

  // User is now signed up and logged in
  // Data is saved to backend SQLite database
}
```

**For Login:**
```javascript
// ❌ WRONG: Using Supabase
const { data, error } = await supabase.auth.signInWithPassword({ email, password });

// ✅ CORRECT: Using backend API
const response = await fetch('http://localhost:3000/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password })
});

const { success, token, user } = await response.json();

if (success) {
  localStorage.setItem('token', token);
}
```

**Test Backend Signup Persistence:**
```bash
./test-signup.sh
```

This will verify that signups are correctly saved to SQLite and persist across restarts.

### Issue 2: CORS Errors

**Symptom**: Browser console shows "blocked by CORS policy"

**Solution**: The backend already allows Lovable domains:
- `*.lovable.dev`
- `*.lovable.app`
- `*.lovableproject.com`
- `localhost:5173`

If still blocked, check:
1. Is the Lovable domain actually one of these patterns?
2. Is `credentials: 'include'` set in fetch options?

### Issue 3: 401 Unauthorized

**Cause**: Not sending authentication token

**Solution in Lovable**:
```javascript
// After login, store token
const response = await fetch('http://localhost:3000/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email, password })
});
const { token } = await response.json();
localStorage.setItem('token', token);

// Then use it in requests
fetch('http://localhost:3000/api/phone-requests', {
  headers: {
    'Authorization': `Bearer ${localStorage.getItem('token')}`
  }
})
```

### Issue 4: Can't see requests in admin portal

**Cause**: Admin user not logged in, or fetching wrong endpoint

**Admin endpoints require**:
- Login as admin user: `admin@demo.com` / `demo123`
- Admin users see ALL requests
- Regular users only see their tenant's requests

---

## Backend API Endpoints

### Authentication
- **POST** `/api/auth/login` - Login (returns JWT token)
- **POST** `/api/auth/register` - Register new user
- **GET** `/api/auth/me` - Get current user info (requires auth)

### Phone Requests
- **POST** `/api/phone-requests` - Create phone request (requires auth)
- **GET** `/api/phone-requests` - List requests (admin sees all, users see their own)
- **GET** `/api/phone-requests/:id` - Get single request
- **PUT** `/api/phone-requests/:id/approve` - Approve request (admin only)
- **PUT** `/api/phone-requests/:id/reject` - Reject request (admin only)

### Agent Templates
- **GET** `/api/agent-templates` - List all AI agent types (public)
- **GET** `/api/agent-templates/:key` - Get specific template (public)
- **PUT** `/api/tenants/:id/agent-template` - Update tenant's AI type (requires auth)

### Test Calls
- **POST** `/api/test-calls/initiate` - Start test call (requires auth)
- **GET** `/api/test-calls` - Get test call history (requires auth)
- **GET** `/api/test-calls/:callSid` - Get test call details (requires auth)
- **POST** `/api/tenants/:id/go-live` - Mark tenant as live (requires auth)

### Admin Notifications
- **GET** `/api/notifications` - List notifications (admin only)
- **GET** `/api/notifications/unread-count` - Get unread count (admin only)
- **PUT** `/api/notifications/:id/mark-read` - Mark as read (admin only)

---

## Demo Credentials

### Business User (Regular Tenant)
- **Email**: `business@demo.com`
- **Password**: `demo123`
- **Tenant**: Demo Pizza Restaurant
- **Access**: Can request phone, select AI type, run test calls

### Admin User
- **Email**: `admin@demo.com`
- **Password**: `demo123`
- **Access**: Can approve phone requests, view all tenants, see all notifications

---

## Manual Testing with cURL

### 1. Login as business user
```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"business@demo.com","password":"demo123"}'
```

Response:
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 2,
    "email": "business@demo.com",
    "role": "user",
    "tenantId": 1
  }
}
```

### 2. Create phone request
```bash
curl -X POST http://localhost:3000/api/phone-requests \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_TOKEN_HERE" \
  -d '{"notes":"Need phone number for my restaurant"}'
```

### 3. Check if request exists
```bash
curl -X GET http://localhost:3000/api/phone-requests \
  -H "Authorization: Bearer YOUR_TOKEN_HERE"
```

### 4. Login as admin
```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@demo.com","password":"demo123"}'
```

### 5. Approve request (admin)
```bash
curl -X PUT http://localhost:3000/api/phone-requests/1/approve \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ADMIN_TOKEN_HERE" \
  -d '{"phoneNumber":"+15555551234","adminNotes":"Approved for demo"}'
```

---

## Debugging Lovable Frontend

### Check Network Tab
1. Open browser DevTools (F12)
2. Go to Network tab
3. Try requesting a phone number in Lovable
4. Look for:
   - ❌ **No request sent** → API integration not implemented
   - ❌ **Request to wrong URL** → Base URL misconfigured
   - ❌ **CORS error** → Check domain matches allowed origins
   - ❌ **401 Unauthorized** → Token not being sent
   - ✅ **400 with "pending request" message** → API working correctly!

### Check Console
Look for:
- API errors
- Authentication errors
- CORS warnings

### Check Local Storage
In DevTools → Application → Local Storage:
- Is there a `token` key?
- Does it have a valid JWT?

---

## Environment Variables for Production

When deploying to Render, make sure these are set:

```bash
# Required
OPENAI_API_KEY=sk-...
TWILIO_ACCOUNT_SID=AC...
TWILIO_AUTH_TOKEN=...
JWT_SECRET=your-secret-key-here

# Optional
LOVABLE_FRONTEND_URL=https://your-app.lovable.app
BASE_URL=https://your-backend.onrender.com
ADMIN_EMAIL=admin@yourdomain.com

# Email (optional)
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password
```

---

## Still Having Issues?

1. ✅ Run `./test-api.sh` - does it pass?
2. ✅ Check `npm start` - is server running?
3. ✅ Check browser console - any errors?
4. ✅ Check Network tab - are requests being sent?
5. ✅ Try cURL commands - do they work?

If backend tests pass but Lovable doesn't work, **the issue is in Lovable's implementation**, not the backend.
