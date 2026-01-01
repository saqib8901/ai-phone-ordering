# Lovable Frontend - Signup Integration Guide

**Date:** 2025-12-31
**Status:** ✅ Fixed and Ready

---

## Problem Fixed

**Issue:** Lovable signup page wasn't working
**Root Cause:** No public signup endpoint existed - only admin user creation
**Solution:** Created `/api/auth/signup` for self-service business registration

---

## API Endpoint for Signup

### **POST /api/auth/signup**

**Purpose:** Public endpoint for new businesses to self-register

**URL:** `https://ai-phone-ordering-tv3y.onrender.com/api/auth/signup`

**Request Body:**
```json
{
  "email": "john@pizzaplace.com",
  "password": "securePassword123",
  "fullName": "John Smith",
  "businessName": "John's Pizza Place",
  "businessType": "restaurant",
  "phoneNumber": "+15551234567"
}
```

**Required Fields:**
- `email` - User's email (must be unique)
- `password` - User's password (will be hashed)
- `fullName` - User's full name
- `businessName` - Business name
- `phoneNumber` - Business phone number

**Optional Fields:**
- `businessType` - Defaults to "restaurant" (can be "cafe", "bakery", etc.)

---

## Response Format

### Success Response (201 Created)

```json
{
  "success": true,
  "message": "Account created successfully. Pending admin approval.",
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 5,
    "email": "john@pizzaplace.com",
    "fullName": "John Smith",
    "role": "owner",
    "tenantId": 3,
    "tenant": {
      "id": 3,
      "businessName": "John's Pizza Place",
      "businessType": "restaurant",
      "status": "pending"
    }
  }
}
```

**What Happens:**
1. Creates new tenant (business) with `status: 'pending'`
2. Creates owner user for that tenant
3. Returns JWT token immediately (user can login)
4. Admin must approve tenant before Twilio routing works

---

### Error Responses

#### 400 Bad Request - Missing Fields
```json
{
  "success": false,
  "error": "Email, password, full name, business name, and phone number are required"
}
```

#### 409 Conflict - Email Already Exists
```json
{
  "success": false,
  "error": "User with this email already exists"
}
```

#### 500 Internal Server Error
```json
{
  "success": false,
  "error": "Internal server error"
}
```

---

## Lovable Frontend Integration

### 1. Signup Form Component

```typescript
// src/components/SignupForm.tsx
import { useState } from 'react';
import { api } from '../lib/api';

export function SignupForm() {
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    fullName: '',
    businessName: '',
    businessType: 'restaurant',
    phoneNumber: ''
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const response = await fetch('https://ai-phone-ordering-tv3y.onrender.com/api/auth/signup', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(formData)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Signup failed');
      }

      // Save token to localStorage
      localStorage.setItem('auth_token', data.token);

      // Redirect to dashboard
      window.location.href = '/dashboard';

    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <h2 className="text-2xl font-bold">Sign Up for AI Phone Ordering</h2>

      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded">
          {error}
        </div>
      )}

      <div>
        <label htmlFor="fullName" className="block text-sm font-medium">
          Full Name
        </label>
        <input
          type="text"
          id="fullName"
          required
          value={formData.fullName}
          onChange={(e) => setFormData({ ...formData, fullName: e.target.value })}
          className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
        />
      </div>

      <div>
        <label htmlFor="email" className="block text-sm font-medium">
          Email
        </label>
        <input
          type="email"
          id="email"
          required
          value={formData.email}
          onChange={(e) => setFormData({ ...formData, email: e.target.value })}
          className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
        />
      </div>

      <div>
        <label htmlFor="password" className="block text-sm font-medium">
          Password
        </label>
        <input
          type="password"
          id="password"
          required
          minLength={8}
          value={formData.password}
          onChange={(e) => setFormData({ ...formData, password: e.target.value })}
          className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
        />
      </div>

      <div>
        <label htmlFor="businessName" className="block text-sm font-medium">
          Business Name
        </label>
        <input
          type="text"
          id="businessName"
          required
          value={formData.businessName}
          onChange={(e) => setFormData({ ...formData, businessName: e.target.value })}
          className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
        />
      </div>

      <div>
        <label htmlFor="phoneNumber" className="block text-sm font-medium">
          Business Phone Number
        </label>
        <input
          type="tel"
          id="phoneNumber"
          required
          placeholder="+15551234567"
          value={formData.phoneNumber}
          onChange={(e) => setFormData({ ...formData, phoneNumber: e.target.value })}
          className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
        />
      </div>

      <div>
        <label htmlFor="businessType" className="block text-sm font-medium">
          Business Type
        </label>
        <select
          id="businessType"
          value={formData.businessType}
          onChange={(e) => setFormData({ ...formData, businessType: e.target.value })}
          className="mt-1 block w-full rounded-md border-gray-300 shadow-sm"
        >
          <option value="restaurant">Restaurant</option>
          <option value="cafe">Cafe</option>
          <option value="bakery">Bakery</option>
          <option value="pizzeria">Pizzeria</option>
          <option value="other">Other</option>
        </select>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full bg-blue-600 text-white py-2 px-4 rounded-md hover:bg-blue-700 disabled:bg-gray-400"
      >
        {loading ? 'Creating Account...' : 'Sign Up'}
      </button>

      <p className="text-sm text-gray-600 text-center">
        Already have an account?{' '}
        <a href="/login" className="text-blue-600 hover:underline">
          Log in
        </a>
      </p>
    </form>
  );
}
```

---

### 2. Using with Existing API Client

If you already have the API client from the integration guide:

```typescript
// src/lib/api.ts

class APIClient {
  // ... existing methods

  async signup(data: {
    email: string;
    password: string;
    fullName: string;
    businessName: string;
    businessType?: string;
    phoneNumber: string;
  }) {
    const response = await fetch(`${API_BASE_URL}/api/auth/signup`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(data)
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.error || 'Signup failed');
    }

    const result = await response.json();
    this.setToken(result.token);
    return result;
  }
}
```

---

## User Flow After Signup

### 1. **Signup Successful**
- User receives JWT token immediately
- Can login and access dashboard
- Tenant status: `pending`

### 2. **What User Can Do (Pending Status)**
- ✅ View dashboard
- ✅ See call history (will be empty)
- ✅ Manage menu items
- ✅ Update profile
- ❌ Cannot receive calls (no Twilio number assigned)

### 3. **Admin Approval Required**
- Admin reviews new tenant in admin panel
- Admin assigns Twilio phone number
- Admin changes status from `pending` to `active`

### 4. **After Approval**
- Tenant status: `active`
- Twilio routes calls to this tenant
- Full system functionality unlocked

---

## Testing the Signup

### Test with cURL

```bash
curl -X POST https://ai-phone-ordering-tv3y.onrender.com/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email": "test@example.com",
    "password": "testPassword123",
    "fullName": "Test User",
    "businessName": "Test Restaurant",
    "businessType": "restaurant",
    "phoneNumber": "+15551234567"
  }'
```

**Expected Response:**
```json
{
  "success": true,
  "message": "Account created successfully. Pending admin approval.",
  "token": "eyJhbGci...",
  "user": {
    "id": 6,
    "email": "test@example.com",
    "fullName": "Test User",
    "role": "owner",
    "tenantId": 4,
    "tenant": {
      "id": 4,
      "businessName": "Test Restaurant",
      "businessType": "restaurant",
      "status": "pending"
    }
  }
}
```

---

## Pending Approval Dashboard

Show users their pending status:

```typescript
// src/components/PendingApprovalBanner.tsx
export function PendingApprovalBanner({ tenant }) {
  if (tenant.status !== 'pending') return null;

  return (
    <div className="bg-yellow-100 border-l-4 border-yellow-500 p-4 mb-4">
      <div className="flex">
        <div className="flex-shrink-0">
          <svg className="h-5 w-5 text-yellow-500" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M8.257 3.099c.765-1.36 2.722-1.36 3.486 0l5.58 9.92c.75 1.334-.213 2.98-1.742 2.98H4.42c-1.53 0-2.493-1.646-1.743-2.98l5.58-9.92zM11 13a1 1 0 11-2 0 1 1 0 012 0zm-1-8a1 1 0 00-1 1v3a1 1 0 002 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
          </svg>
        </div>
        <div className="ml-3">
          <p className="text-sm text-yellow-700">
            <strong>Account Pending Approval</strong>
            <br />
            Your account is pending admin approval. You'll receive an email once your account is activated and a phone number is assigned.
          </p>
        </div>
      </div>
    </div>
  );
}
```

---

## Admin Approval Flow

Admins can approve tenants via:

1. **Admin Dashboard** (to be built):
   - View pending tenants
   - Assign Twilio phone number
   - Activate tenant

2. **Manual Database Update** (current):
```sql
-- Activate tenant and assign phone number
UPDATE tenants
SET status = 'active', twilio_phone_number = '+15551234567'
WHERE id = 4;
```

---

## Security Notes

- ✅ Passwords are hashed with bcrypt
- ✅ JWT token returned immediately (no email verification required)
- ✅ Rate limiting applied (100 req/min to `/api/auth`)
- ✅ CORS configured for Lovable.dev domains
- ✅ Tenant starts in `pending` status (can't receive calls until approved)

---

## Next Steps

After signup works:
1. Build admin approval UI
2. Add email verification (optional)
3. Add Twilio phone number selector for admins
4. Add tenant onboarding wizard
5. Send welcome email with setup instructions

---

## Summary

### What Changed
- ✅ Added `/api/auth/signup` endpoint
- ✅ Creates tenant + owner user in one request
- ✅ Returns JWT token immediately
- ✅ Tenant starts in `pending` status
- ✅ Protected `/api/auth/register` (requires auth)

### Lovable Integration
- **Endpoint:** `POST /api/auth/signup`
- **Required Fields:** email, password, fullName, businessName, phoneNumber
- **Response:** JWT token + user object
- **Next:** User can login, pending admin approval

### Files Modified
- [src/routes/auth.js](src/routes/auth.js) - Added signup endpoint, protected register

---

**Status:** ✅ Ready for Lovable Integration
**Testing:** ✅ Syntax validated
**Deployment:** Commit and push to activate
