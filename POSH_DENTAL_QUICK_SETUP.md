# Posh Dental - Quick Setup Guide

**Goal:** Get AI phone calls working + email notifications for appointments

---

## Step 1: Configure SMTP Email (Gmail Recommended)

### Get Gmail App Password:
1. Go to: https://myaccount.google.com/apppasswords
2. Select app: "Mail", device: "Other (Custom name)" → "Posh Dental"
3. Copy the 16-digit password

### Add to Render Environment Variables:
1. Go to Render dashboard: https://dashboard.render.com/
2. Click your service: `ai-phone-ordering-tv3y`
3. Click "Environment" tab
4. Add these variables:

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-gmail@gmail.com
SMTP_PASS=your-16-digit-app-password
```

5. Click "Save Changes" (will trigger redeploy)

---

## Step 2: Setup Posh Dental Tenant

### Via Render Shell:
1. In Render dashboard, click your service
2. Click "Shell" tab (top right)
3. Run:
```bash
npm run setup-posh-dental
```

**Expected Output:**
```
✅ Created Posh Dental tenant (ID: X)
✅ Tenant settings configured
✅ Created admin user (ID: X)
✅ Email service is configured

Login credentials:
  Email: drnajlanajeeb@gmail.com
  Password: poshdental123
```

---

## Step 3: Assign Twilio Phone Number

### Get Your Twilio Number:
1. Go to Twilio Console: https://console.twilio.com/
2. Navigate to: Phone Numbers → Manage → Active Numbers
3. Copy your phone number (format: +1234567890)

### Update Tenant with Phone Number:

**Option A - Via Render Shell:**
```bash
node -e "const db = require('./src/lib/database-multitenant'); \
  const tenants = db.getAllTenants(); \
  const posh = tenants.find(t => t.business_name === 'Posh Dental'); \
  if (posh) { \
    db.updateTenant(posh.id, { twilioPhoneNumber: '+18447100365' }); \
    console.log('✅ Phone number updated for tenant', posh.id); \
  } else { \
    console.log('❌ Posh Dental not found'); \
  }"
```

Replace `+18447100365` with your actual Twilio number.

**Option B - Via Database Update Script:**
Create this in Render Shell:
```bash
cat > update-phone.js << 'EOF'
const db = require('./src/lib/database-multitenant');
const tenants = db.getAllTenants();
console.log('Tenants:', tenants.map(t => ({ id: t.id, name: t.business_name })));

const poshId = tenants.find(t => t.business_name === 'Posh Dental')?.id;
if (poshId) {
  db.updateTenant(poshId, { twilioPhoneNumber: '+18447100365' });
  console.log('✅ Updated tenant', poshId);
}
EOF

node update-phone.js
```

---

## Step 4: Configure Twilio Webhook

1. Go to Twilio Console: https://console.twilio.com/
2. Navigate to: Phone Numbers → Manage → Active Numbers
3. Click on your phone number
4. Under "Voice Configuration":
   - **A CALL COMES IN:** Webhook
   - **URL:** `https://ai-phone-ordering-tv3y.onrender.com/twilio/voice`
   - **HTTP Method:** POST
5. Click "Save"

---

## Step 5: Test the System

### Test 1: Make a Call
1. Call your Twilio number: `+18447100365`
2. Sarah (AI receptionist) should answer with Posh Dental greeting
3. Say: "I need a dental cleaning"
4. Provide your name, phone number, and preferred time

**Expected Result:**
- Sarah books the appointment
- You hear confirmation message
- Dr. Najeeb receives email at `Drnajlanajeeb@gmail.com`

### Test 2: Check Email
1. Check inbox: `Drnajlanajeeb@gmail.com`
2. Should see email with subject: "New Appointment Request - [Patient Name]"
3. Email contains: patient info, service type, preferred date/time

### Test 3: Check Render Logs
```
[Email] Email service initialized successfully
[Voice] Incoming call for tenant: Posh Dental
[Appointment] Created appointment request ID: X
[Email] Appointment notification sent
```

---

## Troubleshooting

### Problem: Call doesn't connect / No AI response

**Check:**
1. Twilio webhook URL is correct: `https://ai-phone-ordering-tv3y.onrender.com/twilio/voice`
2. Tenant exists and has phone number assigned
3. Render logs for errors

**Fix:**
```bash
# In Render Shell:
node -e "const db = require('./src/lib/database-multitenant'); \
  console.log('Tenants:', db.getAllTenants().map(t => ({ \
    id: t.id, \
    name: t.business_name, \
    phone: t.twilio_phone_number \
  })));"
```

### Problem: Email not sending

**Check:**
1. SMTP environment variables are set
2. Gmail App Password is correct (not regular password)
3. Render logs for email errors

**Fix:**
- Regenerate Gmail App Password
- Update `SMTP_PASS` on Render
- Check logs: `[Email] Send error: ...`

### Problem: Wrong AI personality (acts like restaurant)

**Check:**
- Tenant businessType is 'dental'
- System prompt detection in openai.js

**Fix:**
```bash
# In Render Shell:
node -e "const db = require('./src/lib/database-multitenant'); \
  const posh = db.getAllTenants().find(t => t.business_name === 'Posh Dental'); \
  if (posh) db.updateTenant(posh.id, { businessType: 'dental' });"
```

---

## Quick Verification Commands

### Check Posh Dental Tenant:
```bash
node -e "const db = require('./src/lib/database-multitenant'); \
  const t = db.getAllTenants().find(t => t.business_name === 'Posh Dental'); \
  console.log(t || 'Not found');"
```

### Check Email Service:
```bash
node -e "const email = require('./src/services/email'); \
  email.testConnection().then(r => console.log(r));"
```

### Test Appointment Email:
```bash
node -e "const email = require('./src/services/email'); \
  email.sendAppointmentNotification({ \
    to: 'Drnajlanajeeb@gmail.com', \
    patientName: 'Test Patient', \
    patientPhone: '516-555-1234', \
    serviceType: 'Cleaning', \
    preferredDate: 'Monday', \
    preferredTime: 'Morning', \
    isEmergency: false \
  }).then(r => console.log(r));"
```

---

## Environment Variables Checklist

**Required:**
- ✅ `SMTP_HOST` - smtp.gmail.com
- ✅ `SMTP_PORT` - 587
- ✅ `SMTP_SECURE` - false
- ✅ `SMTP_USER` - your Gmail address
- ✅ `SMTP_PASS` - 16-digit app password
- ✅ `TWILIO_ACCOUNT_SID` - (already set)
- ✅ `TWILIO_AUTH_TOKEN` - (already set)
- ✅ `OPENAI_API_KEY` - (already set)
- ✅ `JWT_SECRET` - (already set)

---

## Summary

1. **SMTP** → Email notifications work
2. **Setup Script** → Posh Dental tenant created
3. **Phone Number** → Assigned to tenant in database
4. **Twilio Webhook** → Calls routed to your server
5. **Test Call** → Sarah answers, books appointment, sends email

**Estimated Time:** 10-15 minutes

---

## Support

If issues persist, check:
1. Render logs: https://dashboard.render.com/ → Your Service → Logs
2. Twilio logs: https://console.twilio.com/monitor/logs/calls
3. Email test: Run test command above

**AI Receptionist:** Sarah (Professional, Warm, Dental)
**Emergency Detection:** Automatic (severe pain, bleeding, etc.)
**Languages:** English, Hindi, Urdu
**New Patient Discount:** 30% off (automatically mentioned)
