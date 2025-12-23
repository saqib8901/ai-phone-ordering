# AI Phone Ordering - Backend API

**Backend URL:** `https://ai-phone-ordering-tv3y.onrender.com`

This is a backend-only API for AI-powered phone ordering systems. Use this with your frontend framework (Lovable, React, Vue, etc.)

## 🚀 Quick Start

### 1. Initialize Demo Data
```bash
curl -X POST https://ai-phone-ordering-tv3y.onrender.com/api/setup/init
```

This creates:
- Admin user: `admin@example.com` / `admin123`
- Demo restaurant: `demo@restaurant.com` / `demo123`

### 2. Test Authentication
```bash
curl -X POST https://ai-phone-ordering-tv3y.onrender.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"demo@restaurant.com","password":"demo123"}'
```

## 📡 API Endpoints

### Authentication

#### POST `/api/auth/login`
Login user and get user details.

**Request:**
```json
{
  "email": "demo@restaurant.com",
  "password": "demo123"
}
```

**Response:**
```json
{
  "success": true,
  "user": {
    "id": 2,
    "email": "demo@restaurant.com",
    "fullName": "Demo User",
    "role": "user",
    "tenantId": 1,
    "tenant": {
      "id": 1,
      "businessName": "Demo Restaurant",
      "businessType": "restaurant"
    }
  }
}
```

#### POST `/api/auth/register`
Create new user (requires admin).

**Request:**
```json
{
  "tenantId": 1,
  "email": "user@example.com",
  "password": "password123",
  "fullName": "John Doe",
  "role": "user"
}
```

### Menu Management

#### GET `/api/menu`
Get all menu items for tenant.

**Response:**
```json
{
  "success": true,
  "items": [
    {
      "id": 1,
      "name": "Margherita Pizza",
      "description": "Classic pizza with tomato and mozzarella",
      "price": 12.99,
      "category": "main",
      "is_available": true
    }
  ]
}
```

#### POST `/api/menu`
Create new menu item.

**Request:**
```json
{
  "name": "Pepperoni Pizza",
  "description": "Pizza with pepperoni",
  "price": 14.99,
  "category": "main",
  "is_available": true
}
```

#### PUT `/api/menu/:id`
Update menu item.

#### DELETE `/api/menu/:id`
Delete menu item.

#### GET `/api/menu/modifiers/all`
Get all modifiers (toppings, sizes, etc.)

#### POST `/api/menu/modifiers`
Create new modifier.

**Request:**
```json
{
  "name": "Extra Cheese",
  "price": 2.50,
  "type": "topping"
}
```

### Call Logs

#### GET `/api/calls`
Get all calls (with optional filters).

**Query Params:**
- `status` - Filter by status (completed, failed, escalated)
- `limit` - Number of results (default: 50)
- `offset` - Pagination offset

**Response:**
```json
{
  "success": true,
  "calls": [
    {
      "call_sid": "CA123...",
      "customer_phone": "+1234567890",
      "final_status": "completed",
      "confidence_score": 0.95,
      "created_at": "2024-12-22T10:30:00Z",
      "duration": 120,
      "transcript": "Customer: I'd like to order...",
      "extracted_order": {
        "items": [...],
        "total_amount": 25.99
      }
    }
  ]
}
```

#### GET `/api/calls/:callSid`
Get detailed call information.

#### GET `/api/calls/active`
Get currently active calls.

#### GET `/api/calls/failed`
Get failed calls.

#### GET `/api/calls/escalated`
Get escalated calls.

#### GET `/api/calls/stats/summary`
Get call statistics.

**Response:**
```json
{
  "success": true,
  "stats": {
    "total_calls": 150,
    "completed_calls": 120,
    "failed_calls": 20,
    "escalated_calls": 10,
    "average_confidence": 0.87,
    "average_duration": 145
  }
}
```

### Tenant Management (Admin Only)

#### GET `/api/tenants`
Get all tenants.

**Response:**
```json
{
  "success": true,
  "tenants": [
    {
      "id": 1,
      "name": "Demo Restaurant",
      "phone": "+1234567890",
      "business_type": "restaurant",
      "created_at": "2024-12-22T10:00:00Z",
      "is_active": true
    }
  ]
}
```

#### POST `/api/tenants`
Create new tenant.

**Request:**
```json
{
  "name": "Joe's Pizza",
  "phone": "+1234567890",
  "business_type": "restaurant",
  "admin_email": "admin@joespizza.com",
  "admin_password": "password123"
}
```

#### GET `/api/tenants/:id`
Get tenant details.

#### PUT `/api/tenants/:id`
Update tenant.

**Request:**
```json
{
  "name": "Joe's Pizza & Pasta",
  "escalation_phone": "+9876543210",
  "auto_escalate_threshold": 3,
  "min_confidence_threshold": 0.7
}
```

#### GET `/api/tenants/:id/stats`
Get tenant statistics.

### Twilio Voice (Webhook)

#### POST `/api/twilio/voice`
Twilio webhook for incoming calls (called by Twilio).

#### POST `/api/twilio/status`
Call status callback (called by Twilio).

## 🔧 CORS Configuration

The backend accepts requests from any origin for development. In production, update CORS settings in `server.js`:

```javascript
const cors = require('cors');
app.use(cors({
  origin: 'https://your-frontend-domain.com',
  credentials: true
}));
```

## 🔑 Environment Variables

Required for backend:

```env
# Database
DATABASE_URL=your_postgres_url (if using Postgres)

# Twilio
TWILIO_ACCOUNT_SID=your_sid
TWILIO_AUTH_TOKEN=your_token
TWILIO_PHONE_NUMBER=your_number

# OpenAI
OPENAI_API_KEY=sk-...

# ElevenLabs (optional)
ELEVENLABS_API_KEY=your_key

# Server
PORT=3000
```

## 🚀 Connecting from Lovable

### 1. Set Base URL
In your Lovable project, create an API client:

```typescript
// lib/api.ts
const API_BASE_URL = 'https://ai-phone-ordering-tv3y.onrender.com';

export const api = {
  // Auth
  login: async (email: string, password: string) => {
    const res = await fetch(`${API_BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password })
    });
    return res.json();
  },

  // Menu
  getMenu: async () => {
    const res = await fetch(`${API_BASE_URL}/api/menu`);
    return res.json();
  },

  // Add more endpoints as needed...
};
```

### 2. Example Login Component

```typescript
import { useState } from 'react';
import { api } from '@/lib/api';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleLogin = async () => {
    const result = await api.login(email, password);
    if (result.success) {
      // Store user data, redirect, etc.
      localStorage.setItem('user', JSON.stringify(result.user));
    }
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); handleLogin(); }}>
      <input value={email} onChange={e => setEmail(e.target.value)} />
      <input type="password" value={password} onChange={e => setPassword(e.target.value)} />
      <button type="submit">Login</button>
    </form>
  );
}
```

## 📊 Data Models

### User
```typescript
interface User {
  id: number;
  email: string;
  fullName: string;
  role: 'admin' | 'user';
  tenantId: number | null;
  tenant?: Tenant;
}
```

### Tenant
```typescript
interface Tenant {
  id: number;
  name: string;
  phone: string;
  business_type: string;
  is_active: boolean;
  escalation_phone?: string;
  auto_escalate_threshold?: number;
  min_confidence_threshold?: number;
}
```

### MenuItem
```typescript
interface MenuItem {
  id: number;
  name: string;
  description?: string;
  price: number;
  category: string;
  is_available: boolean;
}
```

### Call
```typescript
interface Call {
  call_sid: string;
  customer_phone: string;
  final_status: 'completed' | 'failed' | 'escalated' | 'in-progress';
  confidence_score: number;
  created_at: string;
  duration?: number;
  transcript?: string;
  extracted_order?: Order;
}
```

### Order
```typescript
interface Order {
  items: OrderItem[];
  total_amount: number;
  delivery_method: 'pickup' | 'delivery';
  delivery_address?: string;
  customer_name?: string;
}

interface OrderItem {
  name: string;
  quantity: number;
  price: number;
  modifiers?: string[];
}
```

## 🐛 Troubleshooting

### Backend is slow on first request
Render free tier spins down after inactivity. First request may take 30-60 seconds to wake up.

### CORS errors
Check that CORS is enabled in `server.js` and allows your frontend domain.

### Authentication not working
Make sure you've run `/api/setup/init` to create demo users.

### No data showing
The database starts empty. You need to:
1. Create a tenant (via admin)
2. Add menu items
3. Make test calls (or add seed data)

## 📞 Support

For issues with the backend API, check:
- Server logs on Render dashboard
- API.md for detailed endpoint documentation
- Test endpoints with `test-endpoints.sh`
