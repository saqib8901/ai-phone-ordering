# Frontend Setup Guide

## How to Run the Frontend

### Step 1: Navigate to Frontend Directory
```bash
cd frontend
```

### Step 2: Start the Development Server
```bash
npm run dev
```

The frontend will start at: **http://localhost:3001**

---

## Login Credentials

### Admin Login (Platform Administrator)
- **URL**: http://localhost:3001/admin/login
- **Email**: `admin@example.com`
- **Password**: `admin123`
- **Access**: Can see ALL tenants and platform-wide data

### User Login (Business Owner)
- **URL**: http://localhost:3001/login
- **Email**: `demo@restaurant.com`
- **Password**: `demo123`
- **Access**: Can only see their own business data

---

## What You'll See

### User Dashboard (demo@restaurant.com)
After logging in, you'll see:
- **Overview**: Total calls, orders, success rate, confidence score
- **Orders**: List of all orders (currently empty - make a call to populate)
- **Call History**: All phone calls with transcripts
- **Menu Management**: Upload and edit menu items
- **Analytics**: Charts and insights
- **Settings**: Configure escalation, thresholds, etc.

### Admin Dashboard (admin@example.com)
After logging in, you'll see:
- **All Tenants**: List of all businesses using the platform
- **Platform Stats**: Combined analytics across all tenants
- **User Management**: Create/edit users
- **Tenant Management**: Add new businesses

---

## Architecture

```
┌─────────────────────────────────────────┐
│         Frontend (Port 3001)            │
│      Next.js + NextAuth + Tailwind      │
└──────────────┬──────────────────────────┘
               │ HTTP Requests
               ↓
┌─────────────────────────────────────────┐
│         Backend (Port 3000)             │
│    Express + SQLite + Multi-Tenant DB   │
└──────────────┬──────────────────────────┘
               │ Twilio Webhooks
               ↓
┌─────────────────────────────────────────┐
│              Twilio                     │
│         (Phone Calls)                   │
└─────────────────────────────────────────┘
```

---

## Testing the Full Flow

1. **Start Backend** (in root directory):
   ```bash
   npm start
   ```

2. **Start Frontend** (in frontend directory):
   ```bash
   npm run dev
   ```

3. **Make a Test Call**:
   - Call your Twilio number
   - Order something
   - AI will process it

4. **View in Dashboard**:
   - Login to http://localhost:3001/login
   - Go to "Call History" to see the call
   - Go to "Orders" to see the order

---

## Troubleshooting

### Port 3001 already in use
```bash
# Kill the process
lsof -ti:3001 | xargs kill -9

# Or change port in package.json
"dev": "next dev -p 3002"
```

### Backend connection error
Make sure backend is running on port 3000:
```bash
# In root directory
npm start
```

### "Cannot find module" errors
Reinstall dependencies:
```bash
cd frontend
rm -rf node_modules package-lock.json
npm install
```

### Login doesn't work
1. Check backend is running
2. Verify users exist:
   ```bash
   # In root directory
   node scripts/create-admin.js
   node scripts/create-demo-tenant.js
   ```

---

## Environment Variables

The `.env.local` file in `frontend/` directory:

```bash
# Backend API (your Render URL)
BACKEND_URL=https://ai-phone-ordering-tv3y.onrender.com
NEXT_PUBLIC_BACKEND_URL=https://ai-phone-ordering-tv3y.onrender.com

# NextAuth
NEXTAUTH_URL=http://localhost:3001
NEXTAUTH_SECRET=your-super-secret-key-change-this-in-production
```

For production, change:
- `NEXTAUTH_URL` to your Vercel domain
- `NEXTAUTH_SECRET` to a secure random string

---

## Next Steps

1. **Customize the Dashboard**: Edit files in `frontend/app/dashboard/`
2. **Add More Pages**: Create new routes in `app/` directory
3. **Style Changes**: Modify `tailwind.config.ts` or component styles
4. **Deploy to Vercel**: Connect your GitHub repo to Vercel

---

## File Structure

```
frontend/
├── app/
│   ├── page.tsx                    # Home/landing page
│   ├── login/page.tsx              # User login
│   ├── admin/login/page.tsx        # Admin login
│   ├── dashboard/
│   │   ├── layout.tsx              # Dashboard shell (sidebar, nav)
│   │   └── page.tsx                # Dashboard overview
│   └── api/auth/[...nextauth]/     # NextAuth API routes
├── components/
│   └── Providers.tsx               # Session provider
├── lib/
│   └── auth.ts                     # NextAuth config
├── middleware.ts                   # Route protection
├── .env.local                      # Environment variables
└── package.json                    # Dependencies
```

---

## Questions?

- Check `frontend/README.md` for more details
- Review the main `README.md` in the root directory
- Look at `DASHBOARD_GUIDE.md` for backend dashboard info
