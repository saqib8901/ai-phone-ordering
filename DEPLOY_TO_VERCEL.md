# 🚀 Deploy Frontend to Vercel

## Method 1: Vercel Dashboard (Easiest - 2 minutes)

### Step 1: Go to Vercel
1. Visit: https://vercel.com/signup
2. Sign up with your GitHub account
3. Click "Continue with GitHub"

### Step 2: Import Your Repository
1. Click "Add New..." → "Project"
2. Find your repository: `saqib8901/ai-phone-ordering`
3. Click "Import"

### Step 3: Configure Project
1. **Root Directory**: Click "Edit" and set to `frontend`
2. **Framework Preset**: Next.js (should auto-detect)
3. **Build Command**: Leave as default (`npm run build`)
4. **Output Directory**: Leave as default (`.next`)

### Step 4: Add Environment Variables
Click "Environment Variables" and add these:

| Name | Value |
|------|-------|
| `BACKEND_URL` | `https://ai-phone-ordering-tv3y.onrender.com` |
| `NEXT_PUBLIC_BACKEND_URL` | `https://ai-phone-ordering-tv3y.onrender.com` |
| `NEXTAUTH_URL` | `https://your-app.vercel.app` (copy this after deploy) |
| `NEXTAUTH_SECRET` | `your-super-secret-random-string-here` |

**To generate NEXTAUTH_SECRET:**
```bash
openssl rand -base64 32
```
Or use: `7X9k2P4mN6vB8qR3tY5wE1zA0sD4fG6hJ8kL2nM5pQ7r`

### Step 5: Deploy
1. Click "Deploy"
2. Wait 2-3 minutes for build to complete
3. You'll get a URL like: `https://ai-phone-ordering-xyz.vercel.app`

### Step 6: Update NEXTAUTH_URL
1. Copy your Vercel URL
2. Go to Project Settings → Environment Variables
3. Edit `NEXTAUTH_URL` to your actual Vercel URL
4. Click "Redeploy" to apply changes

---

## Method 2: Vercel CLI (For Advanced Users)

### Install Vercel CLI:
```bash
npm install -g vercel
```

### Login:
```bash
vercel login
```

### Deploy:
```bash
cd frontend
vercel
```

### Follow prompts:
- Set up and deploy? **Yes**
- Which scope? **Your account**
- Link to existing project? **No**
- Project name? **ai-ordering-frontend**
- Directory? **./frontend**
- Override settings? **No**

### Set Environment Variables:
```bash
vercel env add BACKEND_URL
# Paste: https://ai-phone-ordering-tv3y.onrender.com

vercel env add NEXT_PUBLIC_BACKEND_URL
# Paste: https://ai-phone-ordering-tv3y.onrender.com

vercel env add NEXTAUTH_SECRET
# Generate with: openssl rand -base64 32
```

### Deploy to Production:
```bash
vercel --prod
```

---

## After Deployment

### Test Your App:
1. Go to your Vercel URL
2. Click "User Login"
3. Login with:
   - Email: `demo@restaurant.com`
   - Password: `demo123`

### Expected Result:
✅ You should see the dashboard with stats

---

## Troubleshooting

### "Invalid email or password"
- Make sure backend is running: https://ai-phone-ordering-tv3y.onrender.com
- Users should already be created from earlier setup

### "NEXTAUTH_URL mismatch"
- Update `NEXTAUTH_URL` to your actual Vercel URL
- Redeploy after updating

### Build fails
- Check build logs in Vercel dashboard
- Make sure `frontend` is set as root directory

### White text in inputs
- Hard refresh: `Cmd+Shift+R` (Mac) or `Ctrl+Shift+R` (Windows)
- Should be fixed with the CSS changes we made

---

## Auto-Deploy on Git Push

Once set up, Vercel automatically deploys when you push to GitHub:

```bash
git add .
git commit -m "Update frontend"
git push origin main
```

Vercel will automatically rebuild and deploy in 2-3 minutes!

---

## Custom Domain (Optional)

### Add Your Domain:
1. Go to Project Settings → Domains
2. Add your domain (e.g., `orders.yourbusiness.com`)
3. Follow DNS setup instructions
4. Update `NEXTAUTH_URL` to your custom domain

---

## Your Deployed URLs

After deployment, you'll have:

| Component | URL |
|-----------|-----|
| Frontend | https://your-app.vercel.app |
| Backend | https://ai-phone-ordering-tv3y.onrender.com |
| User Login | https://your-app.vercel.app/login |
| Admin Login | https://your-app.vercel.app/admin/login |

---

**Questions?** Check Vercel deployment logs or browser console for errors.
