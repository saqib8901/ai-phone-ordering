# AI Phone Ordering - Frontend

Multi-tenant admin portal built with Next.js 14, TypeScript, and Tailwind CSS.

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Set Up Environment Variables

The `.env.local` file has been created for you. Update if needed:

```bash
# Backend API URL
BACKEND_URL=https://ai-phone-ordering-tv3y.onrender.com
NEXT_PUBLIC_BACKEND_URL=https://ai-phone-ordering-tv3y.onrender.com

# NextAuth Configuration
NEXTAUTH_URL=http://localhost:3001
NEXTAUTH_SECRET=your-super-secret-key-change-this-in-production
```

### 3. Create Admin User (First Time Setup)

From the **backend root directory** (not frontend):

```bash
cd ..
node scripts/create-admin.js
node scripts/create-demo-tenant.js
```

This creates:
- **Admin user**: `admin@example.com` / `admin123`
- **Demo tenant user**: `demo@restaurant.com` / `demo123`

### 4. Run Development Server

```bash
npm run dev
```

The frontend will start at: **http://localhost:3001**

(Note: Port 3001 to avoid conflict with backend on 3000)

### 5. Access the Dashboards

Open your browser:

- **Home**: http://localhost:3001
- **User Login**: http://localhost:3001/login
- **Admin Login**: http://localhost:3001/admin/login

**Login credentials:**

For business owner dashboard:
- Email: `demo@restaurant.com`
- Password: `demo123`

For admin/developer dashboard:
- Email: `admin@example.com`
- Password: `admin123`

## Project Structure

```
frontend/
├── app/
│   ├── page.tsx              # Landing page
│   ├── login/                # User login
│   ├── admin/login/          # Admin login
│   ├── dashboard/            # User dashboard
│   │   ├── layout.tsx        # Dashboard layout
│   │   ├── page.tsx          # Overview
│   │   ├── orders/           # Orders page
│   │   ├── calls/            # Call history
│   │   ├── menu/             # Menu management
│   │   └── analytics/        # Analytics
│   └── api/auth/             # NextAuth API
├── components/               # Reusable components
├── lib/                      # Utilities and config
└── types/                    # TypeScript types
```

## Features

### User Dashboard (Business Owners)
- View orders and call statistics
- Manage menu items
- Review call transcripts
- Analytics and insights
- Settings configuration

### Admin Dashboard (Platform Admins)
- View ALL tenants
- Platform-wide analytics
- User management
- Tenant management

## Tech Stack

- **Framework**: Next.js 14 (App Router)
- **Language**: TypeScript
- **Styling**: Tailwind CSS
- **Authentication**: NextAuth.js
- **API Client**: Axios
- **Charts**: Chart.js + react-chartjs-2

## Development

### Run in development mode:
```bash
npm run dev
```

### Build for production:
```bash
npm run build
npm start
```

### Lint:
```bash
npm run lint
```

## Deployment

This frontend is designed to be deployed to **Vercel**.

1. Push to GitHub
2. Connect repository to Vercel
3. Set environment variables in Vercel dashboard:
   - `BACKEND_URL`
   - `NEXT_PUBLIC_BACKEND_URL`
   - `NEXTAUTH_URL`
   - `NEXTAUTH_SECRET`
4. Deploy

## Troubleshooting

### Port already in use
If port 3001 is taken, edit `package.json`:
```json
"scripts": {
  "dev": "next dev -p 3002"
}
```

### Backend connection error
Make sure your backend is running and the URL in `.env.local` is correct.

### Login not working
1. Make sure backend is running
2. Verify admin/demo users were created (run scripts)
3. Check browser console for errors

## Support

For issues, check the main [README.md](../README.md) or [DASHBOARD_GUIDE.md](../DASHBOARD_GUIDE.md).
