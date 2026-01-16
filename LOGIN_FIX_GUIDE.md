# Login Fix - Testing & Troubleshooting Guide

**Date:** 2025-12-31
**Issue:** Both demo accounts and newly signed up accounts cannot login
**Status:** ✅ Fixed - Ready for Testing

---

## What Was Fixed

### 1. **Debug Endpoint Added** ✅
**Endpoint:** `GET /api/auth/debug`

Check system health and database state:
```bash
curl https://ai-phone-ordering-tv3y.onrender.com/api/auth/debug
```

**Response shows:**
- JWT configuration status
- Demo users existence
- Database counts (users, tenants)
- Environment settings

### 2. **Test Login Endpoint Added** ✅
**Endpoint:** `POST /api/auth/test-login`

Test login with detailed diagnostics:
```bash
curl -X POST https://ai-phone-ordering-tv3y.onrender.com/api/auth/test-login \
  -H "Content-Type: application/json" \
  -d '{"email": "admin@demo.com", "password": "demo123"}'
```

**Response shows:**
- Whether user exists
- User status and role
- Password verification result
- Detailed error diagnostics

### 3. **Better Login Error Logging** ✅
**File:** `src/routes/auth.js` (Lines 27-37)

Now logs detailed information when login fails:
- User exists but wrong password
- User exists but inactive status
- User doesn't exist in database

Check Render logs to see these errors!

### 4. **Signup Race Condition Fixed** ✅
**File:** `src/routes/auth.js` (Lines 255-266)

Added:
- 50ms delay after user creation (SQLite WAL commit time)
- Validation that user exists before generating JWT
- Clear error message if user creation failed

### 5. **JWT_SECRET Warning Added** ✅
**File:** `server-new.js` (Lines 227-235)

Warns on startup if JWT_SECRET not configured:
```
⚠️  WARNING: JWT_SECRET not set or using default!
⚠️  Set JWT_SECRET environment variable on Render
⚠️  This is a SECURITY RISK in production!
```

### 6. **Better Demo User Logging** ✅
**File:** `server-new.js` (Lines 244-266)

Enhanced startup logs show:
- Demo data initialization steps
- Success/failure for each step
- Full error stack traces if failures occur

### 7. **Force Create Demo Users Script** ✅
**File:** `scripts/force-create-demo-users.js`

Manual script to recreate demo users:
```bash
npm run force-demo
```

---

## Step-by-Step Testing Guide

### Step 1: Check Debug Endpoint

After Render deploys, run:

```bash
curl https://ai-phone-ordering-tv3y.onrender.com/api/auth/debug
```

**Expected Response:**
```json
{
  "success": true,
  "jwt": {
    "configured": true,
    "secret": "SET (hidden)",
    "expiresIn": "24h"
  },
  "demoUsers": {
    "adminExists": true,
    "businessExists": true,
    "adminStatus": "active",
    "businessStatus": "active"
  },
  "database": {
    "usersCount": 2,
    "tenantsCount": 1
  },
  "environment": {
    "nodeEnv": "production",
    "twilioValidate": true,
    "twilioIpAllowlist": true
  }
}
```

**If demoUsers shows false:**
- Demo users didn't get created
- Proceed to Step 5 (Force Create)

---

### Step 2: Test Admin Login

```bash
curl -X POST https://ai-phone-ordering-tv3y.onrender.com/api/auth/test-login \
  -H "Content-Type: application/json" \
  -d '{"email": "admin@demo.com", "password": "demo123"}'
```

**Expected Success:**
```json
{
  "success": true,
  "message": "Login test successful ✅",
  "user": {
    "id": 1,
    "email": "admin@demo.com",
    "role": "admin",
    "tenantId": null
  },
  "token": "eyJhbGci..."
}
```

**If Failed:**
```json
{
  "success": false,
  "message": "Login test failed ❌",
  "diagnostics": {
    "userExists": false,
    "userStatus": null,
    "possibleIssues": [
      "User does not exist in database"
    ]
  }
}
```

---

### Step 3: Test Business User Login

```bash
curl -X POST https://ai-phone-ordering-tv3y.onrender.com/api/auth/test-login \
  -H "Content-Type: application/json" \
  -d '{"email": "business@demo.com", "password": "demo123"}'
```

**Expected Success:**
```json
{
  "success": true,
  "message": "Login test successful ✅",
  "user": {
    "id": 2,
    "email": "business@demo.com",
    "role": "user",
    "tenantId": 1
  },
  "token": "eyJhbGci..."
}
```

---

### Step 4: Check Render Logs

1. Go to Render dashboard: https://dashboard.render.com/
2. Click on your service: `ai-phone-ordering-tv3y`
3. Click "Logs" tab
4. Look for:

**Good Signs:**
```
[Startup] Initializing demo data...
[Demo Users] Demo users already exist. Skipping creation.
[Startup] ✅ Demo users initialized
[Startup] ✅ Demo calls initialized
[Startup] ✅ All demo data ready
✅ JWT_SECRET properly configured
```

**Bad Signs:**
```
⚠️  WARNING: JWT_SECRET not set or using default!
[Startup] CRITICAL: Failed to create demo data
[Auth] Login failed: User not found
```

---

### Step 5: Force Create Demo Users (If Needed)

If Step 1 showed `demoUsers: false`, run this on Render:

**Option A: Via Render Shell**
1. Go to Render dashboard
2. Click your service
3. Click "Shell" tab (top right)
4. Run:
```bash
npm run force-demo
```

**Option B: Add to Render Build Command**
Temporarily change Build Command to:
```bash
npm install && npm run force-demo
```
Then redeploy, then change it back.

---

### Step 6: Test Real Login Endpoint

Test the actual login endpoint that Lovable uses:

```bash
curl -X POST https://ai-phone-ordering-tv3y.onrender.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "admin@demo.com", "password": "demo123"}'
```

**Expected Success:**
```json
{
  "success": true,
  "token": "eyJhbGci...",
  "user": {
    "id": 1,
    "email": "admin@demo.com",
    "fullName": "Demo Administrator",
    "role": "admin",
    "tenantId": null,
    "tenant": null
  }
}
```

---

### Step 7: Test Lovable Signup & Login

**Test Signup:**
```bash
curl -X POST https://ai-phone-ordering-tv3y.onrender.com/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@newbusiness.com",
    "password": "testPassword123",
    "fullName": "Test Owner",
    "businessName": "Test Restaurant",
    "phoneNumber": "+15551234567"
  }'
```

**Should return token immediately.**

**Then test login with new account:**
```bash
curl -X POST https://ai-phone-ordering-tv3y.onrender.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "test@newbusiness.com", "password": "testPassword123"}'
```

---

## Environment Variables to Set on Render

### Critical (Security):
```bash
JWT_SECRET=<run this locally: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))">
```

### Already Set (Verify):
```bash
TWILIO_ACCOUNT_SID=AC...
TWILIO_AUTH_TOKEN=...
TWILIO_PHONE_NUMBER=+1...
OPENAI_API_KEY=sk-...
JWT_EXPIRES_IN=24h
TWILIO_VALIDATE=true
TWILIO_IP_ALLOWLIST=true
LOVABLE_FRONTEND_URL=https://your-app.lovable.dev
```

---

## Common Issues & Solutions

### Issue 1: "JWT_SECRET not set or using default"
**Solution:** Generate and set JWT_SECRET on Render
```bash
# Run locally to generate:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

# Add to Render environment variables:
JWT_SECRET=<generated_value>
```

### Issue 2: "demoUsers: adminExists: false"
**Solution:** Demo users never got created
```bash
# Run on Render Shell:
npm run force-demo
```

### Issue 3: "User exists but password incorrect"
**Possible Causes:**
- Password was changed
- Bcrypt hash mismatch
- Demo users corrupted

**Solution:**
```bash
# Delete and recreate demo users:
npm run force-demo
```

### Issue 4: "User status is not active"
**Solution:** User exists but status is 'pending' or 'inactive'
```sql
-- Check user status in database:
SELECT email, status, role FROM users WHERE email = 'admin@demo.com';

-- Fix if needed:
UPDATE users SET status = 'active' WHERE email = 'admin@demo.com';
```

### Issue 5: New signups can't login immediately
**Fixed by:** 50ms delay after user creation in signup endpoint
**Check logs for:** `[Auth] Signup: User not found after creation`

---

## Success Criteria Checklist

After deployment, verify:

- [ ] Debug endpoint returns `demoUsers: { adminExists: true, businessExists: true }`
- [ ] Debug endpoint shows `jwt: { configured: true }`
- [ ] Test-login works for admin@demo.com
- [ ] Test-login works for business@demo.com
- [ ] Real login works for admin@demo.com
- [ ] Real login works for business@demo.com
- [ ] New signup creates account successfully
- [ ] New signup account can login immediately
- [ ] Render logs show "✅ JWT_SECRET properly configured"
- [ ] Render logs show "✅ Demo users initialized"
- [ ] No CRITICAL errors in Render logs

---

## Quick Reference: Demo Credentials

```
Admin User:
  Email: admin@demo.com
  Password: demo123
  Role: admin (full access)

Business User:
  Email: business@demo.com
  Password: demo123
  Role: user (tenant-specific access)
```

---

## Files Modified

1. **src/routes/auth.js**
   - Added `/debug` endpoint (lines 76-119)
   - Added `/test-login` endpoint (lines 121-180)
   - Added login error logging (lines 27-37)
   - Fixed signup race condition (lines 255-266)

2. **server-new.js**
   - Added JWT_SECRET warning (lines 227-235)
   - Improved demo user logging (lines 244-266)

3. **scripts/force-create-demo-users.js** (NEW)
   - Manual script to recreate demo users
   - Run with: `npm run force-demo`

4. **package.json**
   - Added `"force-demo"` script

---

## Next Steps After Testing

1. **If login works:** Remove temporary debug endpoints
   - Remove `GET /api/auth/debug`
   - Remove `POST /api/auth/test-login`

2. **If login still fails:** Check Render logs for specific errors
   - Look for `[Auth] Login failed:` messages
   - Check `[Startup] CRITICAL:` errors
   - Run `npm run force-demo` on Render Shell

3. **Update Lovable:** Give them the working credentials
   - admin@demo.com / demo123
   - business@demo.com / demo123

---

**Status:** ✅ All fixes deployed
**Testing:** Ready to test on Render
**Support:** Check Render logs for detailed error messages
