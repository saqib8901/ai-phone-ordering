# Posh Dental - Setup Right Now (5 Minutes)

## ✅ What's Already Done:
- Sarah AI personality ✅
- Appointment booking system ✅
- Email notifications ✅
- Twilio number configured ✅

## 🎯 What You Need To Do:

### Step 1: Configure Gmail for Email Notifications (2 min)

**Get App Password:**
1. Go to: https://myaccount.google.com/apppasswords
2. App: "Mail", Device: "Other" → Type "Posh Dental"
3. Copy the 16-digit password (no spaces)

**Add to Render:**
1. Go to: https://dashboard.render.com/
2. Click: `ai-phone-ordering-tv3y`
3. Click: "Environment" tab
4. Click: "Add Environment Variable"
5. Add these 4 variables:

```
SMTP_HOST = smtp.gmail.com
SMTP_PORT = 587
SMTP_SECURE = false
SMTP_USER = [your gmail here, e.g., drnajlanajeeb@gmail.com]
SMTP_PASS = [16-digit app password from step 1]
```

6. Click "Save Changes" (triggers auto-deploy, takes 3 min)

---

### Step 2: Create Posh Dental Tenant (1 min)

**In Render Shell:**
1. In Render dashboard, click your service
2. Click "Shell" tab (top right corner)
3. Paste and run:

```bash
npm run setup-posh-dental
```

**Expected Output:**
```
✅ Created Posh Dental tenant (ID: 2)
✅ Tenant settings configured
✅ Created admin user
✅ Email service is configured

Login: drnajlanajeeb@gmail.com
Password: poshdental123
```

---

### Step 3: Test It! (1 min)

**Make a test call:**
1. Call your Twilio number
2. Sarah should answer: "Thank you for calling Posh Dental..."
3. Say: "I need a cleaning"
4. Give your name, phone, preferred time

**Expected Results:**
- ✅ Sarah books appointment
- ✅ You get confirmation
- ✅ Email arrives at: drnajlanajeeb@gmail.com

---

## 📧 What the Email Looks Like:

**Subject:** New Appointment Request - [Patient Name]

**Body:**
```
📞 New Appointment Request

Patient Name: John Doe
Phone: (516) 555-1234
Service: Cleaning
Preferred Date: Monday
Preferred Time: Morning
Received Via: AI Phone Receptionist (Sarah)
```

For emergencies, subject shows: **🚨 EMERGENCY: New Appointment Request**

---

## 🎙️ What Sarah Will Say:

**Opening:**
> "Thank you for calling Posh Dental in Levittown! This is Sarah, Dr. Najeeb's AI receptionist. How can I help you today?"

**New Patient Detection:**
> "Great! As a new patient, you'll get 30% off your first check-up, X-ray, and cleaning. Please bring your photo ID and insurance card."

**Emergency Detection:**
> "I understand this is urgent. We offer 24-hour emergency dental care. Let me get you scheduled for a same-day appointment right away."

**Booking Confirmation:**
> "Perfect! I've sent your appointment request to Dr. Najeeb's office. They'll call you back shortly at [phone] to confirm your cleaning appointment. Have a great day!"

---

## 🔍 Troubleshooting

### Problem: Sarah doesn't answer / wrong greeting

**Check Render Logs:**
```
[Voice] Incoming call for tenant: Posh Dental
```

If you see "No tenant found" → Run setup script again

### Problem: Email not sending

**Check Render Logs:**
```
[Email] Email service initialized successfully
[Email] Appointment notification sent
```

If you see "Email service NOT configured" → SMTP variables missing

**Test email manually in Render Shell:**
```bash
node -e "require('./src/services/email').testConnection().then(console.log)"
```

Should show: `{ success: true, message: 'Email service is ready' }`

### Problem: Wrong AI personality

**Check tenant type in Render Shell:**
```bash
node -e "const db = require('./src/lib/database-multitenant'); \
  const t = db.getAllTenants().find(t => t.business_name === 'Posh Dental'); \
  console.log('Tenant:', t?.business_name, 'Type:', t?.business_type);"
```

Should show: `Tenant: Posh Dental Type: dental`

---

## ✅ Final Checklist

Before testing your call:

- [ ] SMTP variables added to Render (4 variables)
- [ ] Deployment completed (check Render logs for "Your service is live")
- [ ] Setup script ran successfully (`npm run setup-posh-dental`)
- [ ] Tenant created (shows in logs: "Created Posh Dental tenant")
- [ ] Email test passed (if you ran the manual test)

**All good? Make a test call!** 📞

---

## 📝 Features Active:

✅ **Sarah AI Receptionist** - Professional, warm, "posh" tone
✅ **Appointment Booking** - Name, phone, service, date/time
✅ **Email Notifications** - Sent to Dr. Najeeb instantly
✅ **Emergency Detection** - Automatic prioritization
✅ **New Patient Discount** - 30% off (auto-mentioned)
✅ **Multilingual Support** - English, Hindi, Urdu
✅ **Business Hours** - Mon-Fri 9:30-6, Sat 9:30-3
✅ **Services Listed** - Cleaning, cosmetic, surgery, etc.

---

## 🎉 You're Done!

Once SMTP is configured and setup script runs, **calls will work immediately.**

Sarah will answer, book appointments, and send emails to Dr. Najeeb.

**No dashboard needed** - everything happens automatically via phone calls and emails.
