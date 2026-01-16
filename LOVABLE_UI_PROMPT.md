# Lovable UI Prompt - Clean Dashboard with Phone/Email Settings

## Overview
Create a clean, professional dashboard UI for Posh Dental AI Receptionist with **NO fake/demo data**, and settings to manage Twilio phone number integration and account credentials.

---

## 🎯 Requirements

### 1. Clean Dashboard - NO Demo Data
- **Remove all fake data** from the current UI
- Show **empty states** when user has no calls/appointments yet
- Display real data from API only
- Use loading skeletons while fetching data
- Show appropriate "No data yet" messages with helpful CTAs

### 2. Settings Page - Phone Number Management
Create a **Settings** page where users can:
- View their current Twilio phone number
- Update/change their Twilio phone number
- See phone number assignment status
- Get instructions on Twilio webhook configuration

### 3. Account Settings - Email & Password
Add **Account Settings** section where users can:
- Update their email address
- Change their password (with current password verification)
- See their account details

### 4. Twilio Integration Explanation
Show users **how their phone number connects to the AI**:
- Visual diagram showing call flow
- Webhook URL to configure in Twilio
- Step-by-step setup instructions

---

## 📱 API Endpoints (Already Built)

### Authentication
```typescript
// Get current user info
GET /api/auth/me
Authorization: Bearer {token}
Response: {
  success: true,
  user: {
    id: number,
    email: string,
    fullName: string,
    role: string,
    tenantId: number,
    tenant: {
      id: number,
      businessName: string,
      businessType: string,
      twilioPhoneNumber: string | null
    }
  }
}

// Update email
PUT /api/auth/update-email
Authorization: Bearer {token}
Body: {
  newEmail: string
}
Response: {
  success: boolean,
  message: string
}

// Update password
PUT /api/auth/update-password
Authorization: Bearer {token}
Body: {
  currentPassword: string,
  newPassword: string  // Min 8 characters
}
Response: {
  success: boolean,
  message: string
}
```

### Tenant Management
```typescript
// Get tenant details
GET /api/tenants/:tenantId
Authorization: Bearer {token}
Response: {
  success: true,
  tenant: {
    id: number,
    businessName: string,
    businessType: string,
    phoneNumber: string,
    email: string,
    status: string,
    twilioPhoneNumber: string | null,
    settings: {...},
    users: [...],
    createdAt: number,
    updatedAt: number
  }
}

// Update Twilio phone number
PUT /api/tenants/:tenantId/phone
Authorization: Bearer {token}
Body: {
  twilioPhoneNumber: string  // E.164 format: +15551234567
}
Response: {
  success: boolean,
  message: string,
  twilioPhoneNumber: string
}

// Get tenant statistics
GET /api/tenants/:tenantId/stats
Authorization: Bearer {token}
Response: {
  success: true,
  stats: {
    totalCalls: number,
    completedCalls: number,
    failedCalls: number,
    escalatedCalls: number,
    avgConfidence: string,
    avgDuration: number,
    totalOrders: number,
    successRate: string
  }
}
```

### Appointments (Dental-specific)
```typescript
// Get appointment requests
GET /api/appointments/:tenantId
Authorization: Bearer {token}
Response: {
  success: true,
  appointments: [
    {
      id: number,
      patientName: string,
      patientPhone: string,
      serviceType: string,
      preferredDate: string,
      preferredTime: string,
      isEmergency: boolean,
      isNewPatient: boolean,
      additionalNotes: string,
      status: "pending" | "confirmed" | "cancelled",
      emailSent: boolean,
      createdAt: number
    }
  ]
}
```

---

## 🎨 UI Design Specifications

### Page Structure
```
Dashboard Layout:
├── Sidebar Navigation
│   ├── Dashboard (Overview)
│   ├── Appointments
│   ├── Call History
│   ├── Settings
│   │   ├── Phone Configuration
│   │   └── Account Settings
│   └── Help
└── Main Content Area
```

### 1. Dashboard (Home Page)

**When NO data exists:**
```tsx
<EmptyState
  icon={<Phone />}
  title="No calls yet"
  description="Your AI receptionist (Sarah) is ready! When patients call your Twilio number, their appointments will appear here."
  action={
    <Button onClick={() => navigate('/settings/phone')}>
      Configure Phone Number
    </Button>
  }
/>
```

**When data exists, show:**
- Total calls this week
- Pending appointments (from appointment_requests table)
- Success rate
- Recent activity (last 5 calls/appointments)

**Stats Cards:**
```tsx
<Card>
  <CardHeader>
    <CardTitle>Total Calls</CardTitle>
  </CardHeader>
  <CardContent>
    <p className="text-3xl font-bold">{stats.totalCalls}</p>
    <p className="text-sm text-muted-foreground">
      {stats.completedCalls} completed
    </p>
  </CardContent>
</Card>
```

### 2. Settings Page - Phone Configuration

**Phone Number Section:**
```tsx
<Card>
  <CardHeader>
    <CardTitle>Twilio Phone Number</CardTitle>
    <CardDescription>
      This is the phone number patients call to reach Sarah (your AI receptionist)
    </CardDescription>
  </CardHeader>
  <CardContent>
    {tenant.twilioPhoneNumber ? (
      <div>
        <Label>Current Number</Label>
        <div className="flex items-center gap-2 mt-2">
          <Input
            value={tenant.twilioPhoneNumber}
            disabled
            className="font-mono"
          />
          <Badge variant={isConnected ? "success" : "warning"}>
            {isConnected ? "Active" : "Setup Required"}
          </Badge>
        </div>
      </div>
    ) : (
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertTitle>No phone number configured</AlertTitle>
        <AlertDescription>
          Add your Twilio phone number to start receiving calls.
        </AlertDescription>
      </Alert>
    )}

    <Button
      variant="outline"
      onClick={() => setShowEditPhone(true)}
      className="mt-4"
    >
      {tenant.twilioPhoneNumber ? "Change Number" : "Add Number"}
    </Button>
  </CardContent>
</Card>
```

**Edit Phone Number Dialog:**
```tsx
<Dialog open={showEditPhone} onOpenChange={setShowEditPhone}>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Update Twilio Phone Number</DialogTitle>
      <DialogDescription>
        Enter your Twilio phone number in E.164 format
      </DialogDescription>
    </DialogHeader>

    <div className="space-y-4">
      <div>
        <Label htmlFor="phone">Phone Number</Label>
        <Input
          id="phone"
          placeholder="+15551234567"
          value={newPhone}
          onChange={(e) => setNewPhone(e.target.value)}
        />
        <p className="text-sm text-muted-foreground mt-1">
          Format: +[country code][number] (e.g., +15165551234)
        </p>
      </div>

      <Alert>
        <Info className="h-4 w-4" />
        <AlertDescription>
          After saving, you must configure this number in Twilio Console.
        </AlertDescription>
      </Alert>
    </div>

    <DialogFooter>
      <Button variant="outline" onClick={() => setShowEditPhone(false)}>
        Cancel
      </Button>
      <Button onClick={handleUpdatePhone} disabled={updating}>
        {updating ? "Updating..." : "Save Number"}
      </Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

**Twilio Setup Instructions (Expandable):**
```tsx
<Collapsible>
  <CollapsibleTrigger asChild>
    <Button variant="ghost" className="w-full justify-between">
      <span>📞 How to configure Twilio webhook</span>
      <ChevronDown className="h-4 w-4" />
    </Button>
  </CollapsibleTrigger>
  <CollapsibleContent>
    <Card className="mt-2">
      <CardContent className="pt-6">
        <ol className="list-decimal list-inside space-y-3">
          <li>
            Go to <a href="https://console.twilio.com" target="_blank" className="text-blue-600 underline">Twilio Console</a>
          </li>
          <li>Navigate to Phone Numbers → Manage → Active Numbers</li>
          <li>Click on your phone number: <code className="bg-muted px-2 py-1 rounded">{tenant.twilioPhoneNumber}</code></li>
          <li>
            Under "Voice & Fax":
            <ul className="list-disc list-inside ml-6 mt-2">
              <li>A CALL COMES IN: <strong>Webhook</strong></li>
              <li>URL: <code className="bg-muted px-2 py-1 rounded">https://ai-phone-ordering-tv3y.onrender.com/twilio/voice</code></li>
              <li>HTTP Method: <strong>POST</strong></li>
            </ul>
          </li>
          <li>Click "Save" at the bottom</li>
        </ol>

        <div className="mt-4 p-3 bg-green-50 border border-green-200 rounded">
          <p className="text-sm font-medium text-green-800">
            ✅ Once configured, calls to {tenant.twilioPhoneNumber} will be handled by Sarah (your AI receptionist)
          </p>
        </div>
      </CardContent>
    </Card>
  </CollapsibleContent>
</Collapsible>
```

**Visual Flow Diagram:**
```tsx
<Card className="mt-6">
  <CardHeader>
    <CardTitle>How It Works</CardTitle>
  </CardHeader>
  <CardContent>
    <div className="flex items-center justify-between">
      <div className="text-center">
        <Phone className="h-8 w-8 mx-auto mb-2" />
        <p className="text-sm font-medium">Patient Calls</p>
        <p className="text-xs text-muted-foreground">{tenant.twilioPhoneNumber}</p>
      </div>

      <ArrowRight className="h-5 w-5 text-muted-foreground" />

      <div className="text-center">
        <Cloud className="h-8 w-8 mx-auto mb-2" />
        <p className="text-sm font-medium">Twilio</p>
        <p className="text-xs text-muted-foreground">Routes to webhook</p>
      </div>

      <ArrowRight className="h-5 w-5 text-muted-foreground" />

      <div className="text-center">
        <Bot className="h-8 w-8 mx-auto mb-2" />
        <p className="text-sm font-medium">Sarah (AI)</p>
        <p className="text-xs text-muted-foreground">Books appointment</p>
      </div>

      <ArrowRight className="h-5 w-5 text-muted-foreground" />

      <div className="text-center">
        <Mail className="h-8 w-8 mx-auto mb-2" />
        <p className="text-sm font-medium">Email Sent</p>
        <p className="text-xs text-muted-foreground">To Dr. Najeeb</p>
      </div>
    </div>
  </CardContent>
</Card>
```

### 3. Settings Page - Account Settings

**Email Update Section:**
```tsx
<Card>
  <CardHeader>
    <CardTitle>Email Address</CardTitle>
    <CardDescription>
      Used for login and appointment notifications
    </CardDescription>
  </CardHeader>
  <CardContent>
    <div className="space-y-4">
      <div>
        <Label>Current Email</Label>
        <Input
          value={user.email}
          disabled
          className="mt-2"
        />
      </div>

      <Button
        variant="outline"
        onClick={() => setShowEditEmail(true)}
      >
        Change Email
      </Button>
    </div>
  </CardContent>
</Card>
```

**Email Change Dialog:**
```tsx
<Dialog open={showEditEmail} onOpenChange={setShowEditEmail}>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Update Email Address</DialogTitle>
    </DialogHeader>

    <div className="space-y-4">
      <div>
        <Label htmlFor="newEmail">New Email</Label>
        <Input
          id="newEmail"
          type="email"
          placeholder="newemail@example.com"
          value={newEmail}
          onChange={(e) => setNewEmail(e.target.value)}
        />
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </div>

    <DialogFooter>
      <Button variant="outline" onClick={() => setShowEditEmail(false)}>
        Cancel
      </Button>
      <Button onClick={handleUpdateEmail} disabled={updating}>
        {updating ? "Updating..." : "Update Email"}
      </Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

**Password Update Section:**
```tsx
<Card>
  <CardHeader>
    <CardTitle>Password</CardTitle>
    <CardDescription>
      Change your account password
    </CardDescription>
  </CardHeader>
  <CardContent>
    <Button
      variant="outline"
      onClick={() => setShowEditPassword(true)}
    >
      Change Password
    </Button>
  </CardContent>
</Card>
```

**Password Change Dialog:**
```tsx
<Dialog open={showEditPassword} onOpenChange={setShowEditPassword}>
  <DialogContent>
    <DialogHeader>
      <DialogTitle>Change Password</DialogTitle>
    </DialogHeader>

    <div className="space-y-4">
      <div>
        <Label htmlFor="currentPassword">Current Password</Label>
        <Input
          id="currentPassword"
          type="password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
        />
      </div>

      <div>
        <Label htmlFor="newPassword">New Password</Label>
        <Input
          id="newPassword"
          type="password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
        />
        <p className="text-sm text-muted-foreground mt-1">
          Must be at least 8 characters
        </p>
      </div>

      <div>
        <Label htmlFor="confirmPassword">Confirm New Password</Label>
        <Input
          id="confirmPassword"
          type="password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}
    </div>

    <DialogFooter>
      <Button variant="outline" onClick={() => setShowEditPassword(false)}>
        Cancel
      </Button>
      <Button onClick={handleUpdatePassword} disabled={updating}>
        {updating ? "Updating..." : "Update Password"}
      </Button>
    </DialogFooter>
  </DialogContent>
</Dialog>
```

### 4. Appointments Page

**When NO appointments:**
```tsx
<EmptyState
  icon={<Calendar />}
  title="No appointment requests yet"
  description="When patients call and book appointments, they'll appear here. Sarah will also send an email to Dr. Najeeb."
  action={
    <div className="flex gap-2">
      <Button variant="outline" onClick={() => navigate('/settings/phone')}>
        Check Phone Setup
      </Button>
      <Button onClick={() => window.open('https://console.twilio.com', '_blank')}>
        Open Twilio Console
      </Button>
    </div>
  }
/>
```

**When appointments exist:**
```tsx
<Table>
  <TableHeader>
    <TableRow>
      <TableHead>Patient</TableHead>
      <TableHead>Phone</TableHead>
      <TableHead>Service</TableHead>
      <TableHead>Preferred Date</TableHead>
      <TableHead>Status</TableHead>
      <TableHead>Emergency</TableHead>
      <TableHead>Actions</TableHead>
    </TableRow>
  </TableHeader>
  <TableBody>
    {appointments.map((apt) => (
      <TableRow key={apt.id}>
        <TableCell className="font-medium">{apt.patientName}</TableCell>
        <TableCell>{apt.patientPhone}</TableCell>
        <TableCell>{apt.serviceType}</TableCell>
        <TableCell>{apt.preferredDate} {apt.preferredTime}</TableCell>
        <TableCell>
          <Badge variant={apt.status === 'pending' ? 'warning' : 'success'}>
            {apt.status}
          </Badge>
        </TableCell>
        <TableCell>
          {apt.isEmergency && (
            <Badge variant="destructive">🚨 Emergency</Badge>
          )}
        </TableCell>
        <TableCell>
          <Button size="sm" variant="outline">
            View Details
          </Button>
        </TableCell>
      </TableRow>
    ))}
  </TableBody>
</Table>
```

---

## 🔧 Implementation Functions

### Update Phone Number
```typescript
async function updateTwilioPhone(tenantId: number, phoneNumber: string) {
  try {
    const response = await fetch(
      `${API_URL}/api/tenants/${tenantId}/phone`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ twilioPhoneNumber: phoneNumber })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Failed to update phone number');
    }

    return data;
  } catch (error) {
    console.error('Update phone error:', error);
    throw error;
  }
}
```

### Update Email
```typescript
async function updateEmail(newEmail: string) {
  try {
    const response = await fetch(
      `${API_URL}/api/auth/update-email`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ newEmail })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Failed to update email');
    }

    return data;
  } catch (error) {
    console.error('Update email error:', error);
    throw error;
  }
}
```

### Update Password
```typescript
async function updatePassword(currentPassword: string, newPassword: string) {
  try {
    const response = await fetch(
      `${API_URL}/api/auth/update-password`,
      {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ currentPassword, newPassword })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Failed to update password');
    }

    return data;
  } catch (error) {
    console.error('Update password error:', error);
    throw error;
  }
}
```

---

## 🎯 Key Requirements Summary

1. **NO demo data** - Only show real data from API
2. **Empty states** - Beautiful, helpful empty states when no data
3. **Phone number management** - Easy to update Twilio number
4. **Twilio setup guide** - Visual instructions for webhook configuration
5. **Account settings** - Update email and password
6. **Loading states** - Skeletons while fetching
7. **Error handling** - Clear error messages
8. **Validation** - Phone (E.164), email (format), password (8+ chars)
9. **Responsive** - Mobile-friendly design
10. **Professional** - Clean, modern UI with proper spacing

---

## 🚀 Backend URL

```
Production API: https://ai-phone-ordering-tv3y.onrender.com
```

All API calls should use this base URL.

---

## ✅ Success Criteria

- [ ] Dashboard shows empty state when no calls
- [ ] Can update Twilio phone number
- [ ] Can update email address
- [ ] Can change password
- [ ] Phone number validation works (E.164 format)
- [ ] Email validation works
- [ ] Password validation works (min 8 chars)
- [ ] Shows error if phone already assigned
- [ ] Shows error if email already in use
- [ ] Shows error if current password wrong
- [ ] Twilio setup instructions are clear
- [ ] Visual call flow diagram is shown
- [ ] All forms have proper loading states
- [ ] All errors are handled gracefully
- [ ] UI is responsive on mobile

---

## 📝 Notes

- The phone number entered here will be the ONLY number that routes to Posh Dental's AI receptionist
- Users MUST configure the webhook in Twilio Console after saving the phone number
- Phone format is E.164 (starts with +, includes country code)
- Password must be at least 8 characters
- Email must be unique across all users
- Phone number must be unique across all tenants
