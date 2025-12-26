# Demo Users for Dashboard Testing

This document contains demo user credentials for testing the AI Phone Ordering analytics dashboard.

## Quick Start

### Automatic Creation (Production)

Demo users are **automatically created** when the server starts. You don't need to do anything manually - the users will be available as soon as the server is running.

### Manual Creation (Local Development)

To manually create demo users in your local database, run:

```bash
node scripts/create-demo-users.js
```

This script is **idempotent** - it can be run multiple times safely and will skip creation if users already exist.

### How It Works

The server automatically runs `create-demo-users.js` on startup (see `server-new.js` line 196-205). This ensures demo users are always available in production without manual intervention.

---

## Demo Credentials

### Admin User (Platform Administrator)

```
Email: admin@demo.com
Password: demo123
```

**Permissions:**
- ✅ Full platform access
- ✅ View all tenants and their data
- ✅ Access all API endpoints (including admin-only routes)
- ✅ Manage tenants, users, and system settings
- ✅ View aggregated analytics across all businesses

**Use this account to test:**
- Platform-wide analytics and metrics
- Multi-tenant management
- Admin-only features (user management, tenant creation)
- System health monitoring

---

### Business User (Tenant-Scoped)

```
Email: business@demo.com
Password: demo123
```

**Permissions:**
- ✅ Access to "Demo Pizza Restaurant" tenant only
- ✅ View call logs for their business
- ✅ View customer data for their business
- ✅ View analytics scoped to their tenant
- ❌ Cannot see other tenants' data
- ❌ Cannot access admin endpoints

**Use this account to test:**
- Tenant-scoped analytics
- Call history and transcripts for specific business
- Customer insights for specific business
- Role-based access control (RBAC)

---

## Associated Demo Tenant

**Tenant Name:** Demo Pizza Restaurant
**Business Type:** Restaurant
**Tenant ID:** 1
**Phone:** +1-555-DEMO-001
**Email:** contact@demopizza.com

---

## Testing Scenarios

### 1. Login Flow
- Test login with both accounts
- Verify JWT token is returned
- Verify user info is correct
- Test invalid credentials (should fail gracefully)

### 2. Dashboard Access
- **Admin:** Should see data from all tenants
- **Business:** Should only see "Demo Pizza Restaurant" data

### 3. Protected Routes
- Test that `/dashboard`, `/calls`, `/customers` require authentication
- Test that admin routes require admin role
- Verify 401 redirect to login when token expires

### 4. WebSocket Connection
- Verify WebSocket connects after login
- Test real-time updates when new calls come in
- Test reconnection on disconnect

### 5. API Endpoints
```bash
# Test login
curl -X POST https://ai-phone-ordering-tv3y.onrender.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email": "admin@demo.com", "password": "demo123"}'

# Test protected endpoint (use token from login response)
curl https://ai-phone-ordering-tv3y.onrender.com/api/calls \
  -H "Authorization: Bearer YOUR_TOKEN_HERE"

# Test token verification
curl https://ai-phone-ordering-tv3y.onrender.com/api/auth/verify \
  -H "Authorization: Bearer YOUR_TOKEN_HERE"
```

---

## Password Security

**⚠️ IMPORTANT:** These are **DEMO CREDENTIALS ONLY** for testing purposes.

In production:
1. Change these passwords immediately
2. Use strong, unique passwords for each account
3. Consider implementing password reset functionality
4. Enable 2FA for admin accounts
5. Rotate credentials regularly

---

## Creating Additional Users

To create custom users programmatically:

```javascript
const dbMulti = require('./src/lib/database-multitenant');

// Create a new user
const userId = await dbMulti.createUser({
  tenantId: 1,  // or null for admin
  email: 'newuser@example.com',
  password: 'securepassword',
  fullName: 'New User Name',
  role: 'user'  // 'user' or 'admin'
});
```

Or use the `/api/auth/register` endpoint (requires admin authentication):

```bash
curl -X POST https://ai-phone-ordering-tv3y.onrender.com/api/auth/register \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer ADMIN_TOKEN" \
  -d '{
    "tenantId": 1,
    "email": "newuser@example.com",
    "password": "securepassword",
    "fullName": "New User Name",
    "role": "user"
  }'
```

---

## Troubleshooting

### "User already exists" error
The script checks for existing users and skips creation. This is normal and expected.

### Can't login with demo credentials
1. Verify the backend is running
2. Check that users were created (run the script)
3. Check database file exists at `data/customers.db`
4. Verify CORS is configured correctly for your frontend domain

### Token expires immediately
Check that `JWT_EXPIRES_IN` environment variable is set correctly (default: 24h)

---

## Related Documentation

- [LOVABLE_PROMPT.md](./LOVABLE_PROMPT.md) - Complete Lovable.dev integration guide
- [LOVABLE_INTEGRATION.md](./LOVABLE_INTEGRATION.md) - Detailed API client code and examples
- Backend API documentation in `/src/routes/`
