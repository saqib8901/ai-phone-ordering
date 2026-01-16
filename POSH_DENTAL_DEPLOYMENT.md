# Posh Dental Deployment Guide

**Date:** 2026-01-16
**Commit:** 6936c6c
**Status:** ✅ Ready for Deployment

---

## What Was Built

A complete AI receptionist system for Posh Dental with email-based appointment booking:

### Core Features
- ✅ "Sarah" AI receptionist personality (professional, warm, "posh")
- ✅ Email notifications to Dr. Najeeb when appointments are booked
- ✅ Emergency detection and prioritization
- ✅ New patient discount promotion (30% off)
- ✅ Multilingual support (English, Hindi, Urdu)
- ✅ Professional HTML email templates
- ✅ Appointment request tracking in database

### Technical Implementation
- ✅ Email service module with nodemailer
- ✅ Appointment requests database table
- ✅ Dental-specific system prompt
- ✅ Appointment finalization workflow
- ✅ Setup script for tenant creation

---

## Deployment Steps

### Step 1: Configure SMTP (Email Service)

#### Option A: Gmail (Recommended)

1. Go to Google Account Settings: https://myaccount.google.com/apppasswords
2. Generate an App Password for "Mail"
3. Add to Render environment variables:

```bash
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-16-digit-app-password
```

#### Option B: SendGrid (Alternative)

```bash
SMTP_HOST=smtp.sendgrid.net
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=apikey
SMTP_PASS=your-sendgrid-api-key
```

### Step 2: Deploy to Render

1. Push code to GitHub:
```bash
git push origin main
```

2. Render will auto-deploy (takes ~3-5 minutes)

3. Check deployment logs for:
```
✅ JWT_SECRET properly configured
[Email] Email service initialized successfully
```

### Step 3: Setup Posh Dental Tenant

Once deployment is complete, run the setup script via Render Shell:

1. Go to Render dashboard: https://dashboard.render.com/
2. Click your service: `ai-phone-ordering-tv3y`
3. Click "Shell" tab (top right)
4. Run:
```bash
npm run setup-posh-dental
```

**Expected Output:**
```
=== Posh Dental Setup ===

[1/4] Creating Posh Dental tenant...
✅ Created Posh Dental tenant (ID: X)

[2/4] Configuring tenant settings...
✅ Tenant settings configured

[3/4] Creating admin user...
✅ Created admin user (ID: X)

[4/4] Checking email service configuration...
✅ Email service is configured
✅ Email connection test PASSED

=== Posh Dental Setup Complete ===

Login Credentials:
Email: drnajlanajeeb@gmail.com
Password: poshdental123
```

### Step 4: Assign Twilio Phone Number

1. Go to Twilio Console: https://console.twilio.com/
2. Navigate to Phone Numbers → Manage → Active Numbers
3. Click on the number you want to assign to Posh Dental
4. Configure Voice:
   - **A CALL COMES IN:** Webhook
   - **URL:** `https://ai-phone-ordering-tv3y.onrender.com/twilio/voice`
   - **HTTP Method:** POST
5. Save changes

6. Update tenant in database with the Twilio number:
   - Run in Render Shell:
   ```bash
   node -e "const db = require('./src/lib/database-multitenant'); db.updateTenant(TENANT_ID, { twilioPhoneNumber: '+1234567890' });"
   ```
   (Replace TENANT_ID with the ID from Step 3, and +1234567890 with your Twilio number)

---

## Testing the System

### Test 1: Call the Twilio Number

1. Call the Twilio number assigned to Posh Dental
2. Say: "I need a cleaning appointment"
3. Sarah should respond with Posh Dental greeting
4. Provide when prompted:
   - Your name
   - Phone number
   - Preferred day/time

**Expected Result:**
- Sarah books the appointment
- You receive confirmation message
- Dr. Najeeb receives email at Drnajlanajeeb@gmail.com

### Test 2: Emergency Appointment

1. Call the Twilio number
2. Say: "I have a severe toothache"
3. Sarah should:
   - Detect emergency
   - Prioritize immediately
   - Mention 24-hour emergency care

**Expected Result:**
- Email marked as EMERGENCY
- Message mentions same-day appointment

### Test 3: New Patient Discount

1. Call the Twilio number
2. Say: "I'm a new patient, how much does a cleaning cost?"
3. Sarah should:
   - Mention 30% discount
   - Mention Photo ID and Insurance Card requirement

### Test 4: Multilingual Support

1. Call and speak in Hindi or Urdu
2. Sarah should:
   - Respond in the same language
   - OR mention Dr. Najeeb speaks Hindi and Urdu

---

## Verification Checklist

After deployment, verify:

- [ ] Render deployment successful (no errors in logs)
- [ ] SMTP configured (check Render env vars)
- [ ] Posh Dental tenant created (`npm run setup-posh-dental`)
- [ ] Twilio number assigned to tenant
- [ ] Test call works (Sarah responds)
- [ ] Email received at Drnajlanajeeb@gmail.com
- [ ] Emergency detection works
- [ ] New patient discount mentioned
- [ ] Login works (drnajlanajeeb@gmail.com / poshdental123)

---

## Environment Variables Summary

**Required:**
```bash
# SMTP Email Service
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-app-password

# Twilio (already configured)
TWILIO_ACCOUNT_SID=AC...
TWILIO_AUTH_TOKEN=...
TWILIO_PHONE_NUMBER=+1...

# OpenAI (already configured)
OPENAI_API_KEY=sk-...

# JWT (already configured)
JWT_SECRET=your-secret-key
JWT_EXPIRES_IN=24h
```

**Optional:**
```bash
# For setup script (not required)
POSH_DENTAL_TWILIO_NUMBER=+1234567890
```

---

## Email Template Preview

When an appointment is booked, Dr. Najeeb receives an email like this:

**Subject:** New Appointment Request - John Doe

**Body:**
```
📞 New Appointment Request

Patient Name: John Doe
Phone Number: (516) 555-1234
Service Requested: Cleaning
Preferred Date: Monday
Preferred Time: Morning
Received Via: AI Phone Receptionist (Sarah)
Timestamp: 2026-01-16 10:30 AM EST

This appointment request was received via your AI phone system.
Please call the patient to confirm the appointment details.
```

For emergencies, the subject line shows: **🚨 EMERGENCY: New Appointment Request - John Doe**

---

## Troubleshooting

### Email Not Sending

**Symptom:** Appointment created but no email received

**Check:**
1. SMTP environment variables set correctly on Render
2. Gmail App Password (not regular password)
3. Render logs for email errors:
   ```
   [Email] Send error: ...
   ```

**Fix:**
- Regenerate Gmail App Password
- Update SMTP_PASS on Render
- Redeploy

### Sarah Not Responding

**Symptom:** Call connects but Sarah doesn't speak

**Check:**
1. Twilio webhook URL configured correctly
2. Tenant exists in database
3. Twilio number assigned to tenant
4. Render logs for errors

**Fix:**
- Run `npm run setup-posh-dental` again
- Check Render logs for tenant lookup errors

### Wrong Personality

**Symptom:** AI acts like restaurant instead of dental

**Check:**
1. Tenant businessType is 'dental'
2. Tenant name is 'Posh Dental'
3. System prompt detection logic in openai.js

**Fix:**
- Update tenant settings:
  ```bash
  node -e "const db = require('./src/lib/database-multitenant'); db.updateTenant(TENANT_ID, { businessType: 'dental' });"
  ```

---

## Login Credentials

**Dashboard Access:**
- URL: https://ai-phone-ordering-tv3y.onrender.com (or your frontend URL)
- Email: drnajlanajeeb@gmail.com
- Password: poshdental123
- Role: Owner (full access to Posh Dental tenant)

**Change Password After First Login!**

---

## Next Steps

1. **Deploy to Render** (Step 2)
2. **Configure SMTP** (Step 1)
3. **Run setup script** (Step 3)
4. **Assign Twilio number** (Step 4)
5. **Test the system** (Testing section)
6. **Monitor first few calls** (check Render logs)
7. **Train Dr. Najeeb's team** on how appointments work

---

## Support

If you encounter issues:

1. Check Render logs for errors
2. Verify all environment variables are set
3. Test email service independently:
   ```bash
   node -e "require('./src/services/email').testConnection().then(console.log)"
   ```
4. Check database for tenant:
   ```bash
   node -e "const db = require('./src/lib/database-multitenant'); console.log(db.getAllTenants())"
   ```

---

**Status:** ✅ Ready for Production
**Estimated Setup Time:** 15-20 minutes
**AI Receptionist:** Sarah (Professional, Warm, Posh)
**Primary Contact:** Dr. Najla Najeeb (Drnajlanajeeb@gmail.com)
