import { useState, useEffect } from 'react';
import {
  Phone, Mail, Lock, Save, Loader2, Settings2, AlertCircle,
  CheckCircle, ExternalLink, ArrowRight, Copy, Info, User, Bot
} from 'lucide-react';
import { AppLayout } from '@/components/AppLayout';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { tenants, account, Tenant } from '@/lib/api';

export default function Settings() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  
  // Get tenantId from user object - could be user.tenantId or user.tenant.id
  const tenantId = user?.tenantId || user?.tenant?.id;
  
  // Fetch tenant data
  const { data: tenantData, isLoading: tenantLoading } = useQuery({
    queryKey: ['tenant', tenantId],
    queryFn: () => tenants.get(String(tenantId)),
    enabled: !!tenantId,
  });

  // Phone number state
  const [showEditPhone, setShowEditPhone] = useState(false);
  const [newPhone, setNewPhone] = useState('');
  const [phoneUpdating, setPhoneUpdating] = useState(false);
  const [phoneError, setPhoneError] = useState('');

  // Email state
  const [showEditEmail, setShowEditEmail] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailUpdating, setEmailUpdating] = useState(false);
  const [emailError, setEmailError] = useState('');

  // Password state
  const [showEditPassword, setShowEditPassword] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordUpdating, setPasswordUpdating] = useState(false);
  const [passwordError, setPasswordError] = useState('');

  // Instructions open state
  const [instructionsOpen, setInstructionsOpen] = useState(false);

  // AI Agent settings state
  const days = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const;
  type Day = typeof days[number];
  const dayLabels: Record<Day, string> = {
    monday: 'Monday', tuesday: 'Tuesday', wednesday: 'Wednesday',
    thursday: 'Thursday', friday: 'Friday', saturday: 'Saturday', sunday: 'Sunday'
  };
  const defaultHours = () => days.reduce((acc, d) => ({
    ...acc,
    [d]: { open: '09:00', close: '17:00', closed: d === 'sunday' }
  }), {} as Record<Day, { open: string; close: string; closed: boolean }>);

  const [aiBusinessName, setAiBusinessName] = useState('');
  const [aiAddress, setAiAddress] = useState('');
  const [aiHours, setAiHours] = useState<Record<Day, { open: string; close: string; closed: boolean }>>(defaultHours());
  const [aiCustomInstructions, setAiCustomInstructions] = useState('');
  const [savingAI, setSavingAI] = useState(false);

  // Initialize AI Agent form from tenant data
  useEffect(() => {
    if (!tenantData) return;
    setAiBusinessName(tenantData.businessName || '');
    setAiCustomInstructions((tenantData as any).agentCustomPrompt || '');
    // Parse hours
    const rawHours = tenantData.settings?.business_hours;
    if (rawHours) {
      try {
        const parsed = typeof rawHours === 'string' ? JSON.parse(rawHours) : rawHours;
        setAiHours(h => ({ ...defaultHours(), ...parsed }));
      } catch { /* keep defaults */ }
    }
    // Parse address from settings_json
    const rawJson = tenantData.settings?.settings_json;
    if (rawJson) {
      try {
        const parsed = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
        setAiAddress(parsed.businessAddress || '');
      } catch { /* keep empty */ }
    }
  }, [tenantData]);

  const handleSaveAI = async () => {
    if (!tenantId) return;
    setSavingAI(true);
    try {
      await tenants.updateSettings(String(tenantId), {
        business_hours: JSON.stringify(aiHours),
        ...{ businessName: aiBusinessName, businessAddress: aiAddress, agentCustomPrompt: aiCustomInstructions } as any,
      });
      queryClient.invalidateQueries({ queryKey: ['tenant', tenantId] });
      toast.success('AI Agent settings saved');
    } catch (error: any) {
      toast.error(error.message || 'Failed to save AI Agent settings');
    } finally {
      setSavingAI(false);
    }
  };

  // Validate E.164 phone format
  const isValidE164 = (phone: string) => {
    return /^\+[1-9]\d{1,14}$/.test(phone);
  };

  // Validate email format
  const isValidEmail = (email: string) => {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
  };

  // Handle phone number update
  const handlePhoneUpdate = async () => {
    setPhoneError('');
    
    if (!tenantId) {
      toast.error('Unable to identify your account. Please log in again.');
      return;
    }
    
    if (!newPhone.trim()) {
      setPhoneError('Phone number is required');
      return;
    }
    
    if (!isValidE164(newPhone)) {
      setPhoneError('Invalid format. Use E.164 format: +15165551234');
      return;
    }

    setPhoneUpdating(true);
    try {
      console.debug('[Settings] Updating Twilio phone', { tenantId, newPhone });
      await tenants.updatePhone(String(tenantId), newPhone);
      queryClient.invalidateQueries({ queryKey: ['tenant', tenantId] });
      toast.success('Phone number updated successfully');
      setShowEditPhone(false);
      setNewPhone('');
    } catch (error: any) {
      const msg = error?.message || 'Failed to update phone number';
      // Some tenants may be restricted from changing phone numbers until approved.
      if (msg.toLowerCase().includes('insufficient permissions')) {
        setPhoneError('Your account is not permitted to change the phone number yet. Please contact support/admin or try again after your account is fully activated.');
      } else {
        setPhoneError(msg);
      }
    } finally {
      setPhoneUpdating(false);
    }
  };

  // Handle email update
  const handleEmailUpdate = async () => {
    setEmailError('');
    
    if (!newEmail.trim()) {
      setEmailError('Email is required');
      return;
    }
    
    if (!isValidEmail(newEmail)) {
      setEmailError('Invalid email format');
      return;
    }

    setEmailUpdating(true);
    try {
      await account.updateEmail(newEmail);
      toast.success('Email updated successfully');
      setShowEditEmail(false);
      setNewEmail('');
    } catch (error: any) {
      setEmailError(error.message || 'Failed to update email');
    } finally {
      setEmailUpdating(false);
    }
  };

  // Handle password update
  const handlePasswordUpdate = async () => {
    setPasswordError('');
    
    if (!currentPassword) {
      setPasswordError('Current password is required');
      return;
    }
    
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters');
      return;
    }
    
    if (newPassword !== confirmPassword) {
      setPasswordError('Passwords do not match');
      return;
    }

    setPasswordUpdating(true);
    try {
      await account.updatePassword(currentPassword, newPassword);
      toast.success('Password updated successfully');
      setShowEditPassword(false);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (error: any) {
      setPasswordError(error.message || 'Failed to update password');
    } finally {
      setPasswordUpdating(false);
    }
  };

  // Copy webhook URL
  const copyWebhookUrl = () => {
    navigator.clipboard.writeText('https://ai-phone-ordering-tv3y.onrender.com/twilio/voice');
    toast.success('Webhook URL copied to clipboard');
  };

  return (
    <AppLayout>
      <div className="space-y-6 max-w-4xl">
        <div>
          <h1 className="text-2xl lg:text-3xl font-bold">Settings</h1>
          <p className="text-muted-foreground mt-1">Manage your phone configuration and account</p>
        </div>

        <Tabs defaultValue="ai" className="space-y-6">
          <TabsList className="grid w-full grid-cols-3 lg:w-auto lg:inline-flex">
            <TabsTrigger value="ai" className="gap-2">
              <Bot className="w-4 h-4" />
              AI Agent
            </TabsTrigger>
            <TabsTrigger value="phone" className="gap-2">
              <Phone className="w-4 h-4" />
              Phone
            </TabsTrigger>
            <TabsTrigger value="account" className="gap-2">
              <User className="w-4 h-4" />
              Account
            </TabsTrigger>
          </TabsList>

          {/* AI Agent Tab */}
          <TabsContent value="ai" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Bot className="w-5 h-5" />
                  Business Information
                </CardTitle>
                <CardDescription>
                  This information is used by your AI agent on every call
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Business Name */}
                <div className="space-y-2">
                  <Label>Business Name</Label>
                  <Input
                    placeholder="e.g. Joe's Pizza"
                    value={aiBusinessName}
                    onChange={(e) => setAiBusinessName(e.target.value)}
                  />
                  <p className="text-xs text-muted-foreground">The AI will greet callers with this name</p>
                </div>

                {/* Business Address */}
                <div className="space-y-2">
                  <Label>Business Address</Label>
                  <Input
                    placeholder="e.g. 123 Main St, New York, NY 10001"
                    value={aiAddress}
                    onChange={(e) => setAiAddress(e.target.value)}
                  />
                </div>

                {/* Business Hours */}
                <div className="space-y-3">
                  <Label>Business Hours</Label>
                  <div className="border rounded-lg divide-y">
                    {days.map((day) => (
                      <div key={day} className="flex items-center gap-3 px-4 py-2.5">
                        <span className="w-24 text-sm font-medium">{dayLabels[day]}</span>
                        <Switch
                          checked={!aiHours[day]?.closed}
                          onCheckedChange={(open) =>
                            setAiHours(h => ({ ...h, [day]: { ...h[day], closed: !open } }))
                          }
                        />
                        {!aiHours[day]?.closed ? (
                          <div className="flex items-center gap-2 ml-2">
                            <Input
                              type="time"
                              value={aiHours[day]?.open || '09:00'}
                              onChange={(e) => setAiHours(h => ({ ...h, [day]: { ...h[day], open: e.target.value } }))}
                              className="w-28 h-8 text-sm"
                            />
                            <span className="text-muted-foreground text-sm">to</span>
                            <Input
                              type="time"
                              value={aiHours[day]?.close || '17:00'}
                              onChange={(e) => setAiHours(h => ({ ...h, [day]: { ...h[day], close: e.target.value } }))}
                              className="w-28 h-8 text-sm"
                            />
                          </div>
                        ) : (
                          <span className="ml-2 text-sm text-muted-foreground">Closed</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {/* Custom AI Instructions */}
                <div className="space-y-2">
                  <Label>Custom AI Instructions</Label>
                  <Textarea
                    placeholder="e.g. Always mention our daily specials. We do not accept credit cards. Delivery is available within 5 miles."
                    value={aiCustomInstructions}
                    onChange={(e) => setAiCustomInstructions(e.target.value)}
                    rows={4}
                  />
                  <p className="text-xs text-muted-foreground">
                    Special instructions the AI will follow on every call
                  </p>
                </div>

                <Button onClick={handleSaveAI} disabled={savingAI} className="gradient-primary">
                  {savingAI ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Saving...
                    </>
                  ) : (
                    <>
                      <Save className="w-4 h-4 mr-2" />
                      Save AI Settings
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Phone Configuration Tab */}
          <TabsContent value="phone" className="space-y-6">
            {/* Current Phone Number */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Phone className="w-5 h-5" />
                  Twilio Phone Number
                </CardTitle>
                <CardDescription>
                  This is the phone number patients call to reach Sarah (your AI receptionist)
                </CardDescription>
              </CardHeader>
              <CardContent>
                {tenantLoading ? (
                  <div className="space-y-4">
                    <Skeleton className="h-12 w-full" />
                    <Skeleton className="h-10 w-32" />
                  </div>
                ) : tenantData?.twilioPhoneNumber ? (
                  <div className="space-y-4">
                    <div className="flex items-center justify-between p-4 bg-muted/50 rounded-lg border">
                      <div>
                        <p className="text-sm text-muted-foreground">Current Number</p>
                        <p className="text-2xl font-mono font-bold">{tenantData.twilioPhoneNumber}</p>
                      </div>
                      <Badge variant="default" className="gap-1">
                        <CheckCircle className="w-3 h-3" />
                        Active
                      </Badge>
                    </div>
                    <Button variant="outline" onClick={() => {
                      setNewPhone(tenantData.twilioPhoneNumber || '');
                      setShowEditPhone(true);
                    }}>
                      Change Number
                    </Button>
                  </div>
                ) : (
                  <div className="text-center py-8 bg-muted/30 rounded-lg border-2 border-dashed">
                    <Phone className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                    <p className="font-medium">No phone number configured</p>
                    <p className="text-sm text-muted-foreground mb-4">
                      Add your Twilio phone number to start receiving calls.
                    </p>
                    <Button onClick={() => setShowEditPhone(true)}>
                      Add Phone Number
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* How It Works Diagram */}
            <Card>
              <CardHeader>
                <CardTitle>How It Works</CardTitle>
                <CardDescription>The call flow from patient to appointment</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap items-center justify-center gap-4 py-6">
                  <div className="flex flex-col items-center text-center p-4 bg-muted/50 rounded-lg min-w-[120px]">
                    <Phone className="w-8 h-8 text-primary mb-2" />
                    <p className="font-medium text-sm">Patient Calls</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {tenantData?.twilioPhoneNumber || 'Your Number'}
                    </p>
                  </div>

                  <ArrowRight className="w-6 h-6 text-muted-foreground hidden sm:block" />

                  <div className="flex flex-col items-center text-center p-4 bg-muted/50 rounded-lg min-w-[120px]">
                    <Settings2 className="w-8 h-8 text-orange-500 mb-2" />
                    <p className="font-medium text-sm">Twilio</p>
                    <p className="text-xs text-muted-foreground mt-1">Routes to webhook</p>
                  </div>

                  <ArrowRight className="w-6 h-6 text-muted-foreground hidden sm:block" />

                  <div className="flex flex-col items-center text-center p-4 bg-muted/50 rounded-lg min-w-[120px]">
                    <div className="w-8 h-8 bg-primary rounded-full flex items-center justify-center text-primary-foreground font-bold mb-2">
                      S
                    </div>
                    <p className="font-medium text-sm">Sarah (AI)</p>
                    <p className="text-xs text-muted-foreground mt-1">Books appointment</p>
                  </div>

                  <ArrowRight className="w-6 h-6 text-muted-foreground hidden sm:block" />

                  <div className="flex flex-col items-center text-center p-4 bg-muted/50 rounded-lg min-w-[120px]">
                    <Mail className="w-8 h-8 text-green-500 mb-2" />
                    <p className="font-medium text-sm">Email Sent</p>
                    <p className="text-xs text-muted-foreground mt-1">To your inbox</p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Twilio Setup Instructions */}
            <Card>
              <CardHeader>
                <Collapsible open={instructionsOpen} onOpenChange={setInstructionsOpen}>
                  <CollapsibleTrigger asChild>
                    <Button variant="ghost" className="w-full justify-between p-0 h-auto hover:bg-transparent">
                      <CardTitle className="flex items-center gap-2">
                        <Info className="w-5 h-5" />
                        How to configure Twilio webhook
                      </CardTitle>
                      <ArrowRight className={`w-5 h-5 transition-transform ${instructionsOpen ? 'rotate-90' : ''}`} />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <CardContent className="pt-4 px-0">
                      <div className="space-y-4">
                        <ol className="space-y-4 list-decimal list-inside">
                          <li className="text-sm">
                            <span className="font-medium">Go to Twilio Console</span>
                            <Button variant="link" size="sm" className="h-auto p-0 ml-2" asChild>
                              <a href="https://console.twilio.com" target="_blank" rel="noopener noreferrer">
                                Open Twilio <ExternalLink className="w-3 h-3 ml-1" />
                              </a>
                            </Button>
                          </li>
                          <li className="text-sm">
                            Navigate to <span className="font-mono bg-muted px-1 rounded">Phone Numbers → Manage → Active Numbers</span>
                          </li>
                          <li className="text-sm">
                            Click on your phone number: <span className="font-mono bg-muted px-1 rounded">{tenantData?.twilioPhoneNumber || 'Your Number'}</span>
                          </li>
                          <li className="text-sm">
                            Under "Voice & Fax", configure:
                            <ul className="mt-2 ml-4 space-y-2 list-disc">
                              <li><strong>A CALL COMES IN:</strong> Webhook</li>
                              <li>
                                <strong>URL:</strong>
                                <div className="flex items-center gap-2 mt-1">
                                  <code className="text-xs bg-muted px-2 py-1 rounded font-mono">
                                    https://ai-phone-ordering-tv3y.onrender.com/twilio/voice
                                  </code>
                                  <Button variant="ghost" size="sm" onClick={copyWebhookUrl}>
                                    <Copy className="w-4 h-4" />
                                  </Button>
                                </div>
                              </li>
                              <li><strong>HTTP Method:</strong> POST</li>
                            </ul>
                          </li>
                          <li className="text-sm">
                            Click "Save" at the bottom
                          </li>
                        </ol>

                        <Alert className="bg-green-500/10 border-green-500/30">
                          <CheckCircle className="w-4 h-4 text-green-500" />
                          <AlertDescription className="text-green-700 dark:text-green-300">
                            Once configured, calls to {tenantData?.twilioPhoneNumber || 'your number'} will be handled by Sarah (your AI receptionist)
                          </AlertDescription>
                        </Alert>
                      </div>
                    </CardContent>
                  </CollapsibleContent>
                </Collapsible>
              </CardHeader>
            </Card>
          </TabsContent>

          {/* Account Settings Tab */}
          <TabsContent value="account" className="space-y-6">
            {/* Email Section */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Mail className="w-5 h-5" />
                  Email Address
                </CardTitle>
                <CardDescription>
                  Used for login and appointment notifications
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-muted-foreground">Current Email</p>
                    <p className="font-medium">{user?.email}</p>
                  </div>
                  <Button variant="outline" onClick={() => {
                    setNewEmail(user?.email || '');
                    setShowEditEmail(true);
                  }}>
                    Change Email
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Password Section */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Lock className="w-5 h-5" />
                  Password
                </CardTitle>
                <CardDescription>
                  Change your account password
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button variant="outline" onClick={() => setShowEditPassword(true)}>
                  Change Password
                </Button>
              </CardContent>
            </Card>

            {/* Account Info */}
            <Card>
              <CardHeader>
                <CardTitle>Account Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <p className="text-sm text-muted-foreground">Name</p>
                    <p className="font-medium">{user?.name || '--'}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Business</p>
                    <p className="font-medium">{user?.businessName || tenantData?.businessName || '--'}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Business Type</p>
                    <p className="font-medium capitalize">{user?.businessType || tenantData?.businessType || '--'}</p>
                  </div>
                  <div>
                    <p className="text-sm text-muted-foreground">Role</p>
                    <p className="font-medium capitalize">{user?.role || '--'}</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>

      {/* Edit Phone Dialog */}
      <Dialog open={showEditPhone} onOpenChange={setShowEditPhone}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {tenantData?.twilioPhoneNumber ? 'Update' : 'Add'} Twilio Phone Number
            </DialogTitle>
            <DialogDescription>
              Enter your Twilio phone number in E.164 format
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Phone Number</Label>
              <Input
                placeholder="+15165551234"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Format: +[country code][number] (e.g., +15165551234)
              </p>
            </div>
            {phoneError && (
              <Alert variant="destructive">
                <AlertCircle className="w-4 h-4" />
                <AlertDescription>{phoneError}</AlertDescription>
              </Alert>
            )}
            <Alert>
              <Info className="w-4 h-4" />
              <AlertDescription>
                After saving, you must configure this number in Twilio Console.
              </AlertDescription>
            </Alert>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setShowEditPhone(false);
              setNewPhone('');
              setPhoneError('');
            }}>
              Cancel
            </Button>
            <Button onClick={handlePhoneUpdate} disabled={phoneUpdating}>
              {phoneUpdating ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Updating...
                </>
              ) : (
                'Save Number'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Email Dialog */}
      <Dialog open={showEditEmail} onOpenChange={setShowEditEmail}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Update Email Address</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>New Email</Label>
              <Input
                type="email"
                placeholder="you@example.com"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
              />
            </div>
            {emailError && (
              <Alert variant="destructive">
                <AlertCircle className="w-4 h-4" />
                <AlertDescription>{emailError}</AlertDescription>
              </Alert>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setShowEditEmail(false);
              setNewEmail('');
              setEmailError('');
            }}>
              Cancel
            </Button>
            <Button onClick={handleEmailUpdate} disabled={emailUpdating}>
              {emailUpdating ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Updating...
                </>
              ) : (
                'Update Email'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Password Dialog */}
      <Dialog open={showEditPassword} onOpenChange={setShowEditPassword}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Change Password</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Current Password</Label>
              <Input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>New Password</Label>
              <Input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Must be at least 8 characters
              </p>
            </div>
            <div className="space-y-2">
              <Label>Confirm New Password</Label>
              <Input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
            {passwordError && (
              <Alert variant="destructive">
                <AlertCircle className="w-4 h-4" />
                <AlertDescription>{passwordError}</AlertDescription>
              </Alert>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setShowEditPassword(false);
              setCurrentPassword('');
              setNewPassword('');
              setConfirmPassword('');
              setPasswordError('');
            }}>
              Cancel
            </Button>
            <Button onClick={handlePasswordUpdate} disabled={passwordUpdating}>
              {passwordUpdating ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Updating...
                </>
              ) : (
                'Update Password'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AppLayout>
  );
}