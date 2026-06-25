import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { toast } from 'sonner';
import { Loader2, Search, Phone, Check, PhoneCall, Copy, ExternalLink } from 'lucide-react';
import { twilioConfig } from '@/lib/api';

interface AvailableNumber {
  phoneNumber: string;
  friendlyName: string;
  locality: string;
  region: string;
  capabilities: {
    voice: boolean;
    SMS: boolean;
    MMS: boolean;
  };
}

interface TenantTwilioSettingsProps {
  tenantId: string;
  tenant: {
    id: string;
    businessName?: string;
    name?: string;
    twilioPhoneNumber?: string;
    settings?: {
      use_custom_twilio?: number;
      twilio_account_sid?: string;
      twilio_auth_token?: string;
    };
  };
  onUpdate?: () => void;
}

const WEBHOOK_URL = 'https://ai-phone-ordering-tv3y.onrender.com/twilio/voice';

export function TenantTwilioSettings({ tenantId, tenant, onUpdate }: TenantTwilioSettingsProps) {
  // State for credentials section - initialized from tenant settings
  const [useCustomTwilio, setUseCustomTwilio] = useState(false);
  const [twilioAccountSid, setTwilioAccountSid] = useState('');
  const [twilioAuthToken, setTwilioAuthToken] = useState('');
  const [savingCredentials, setSavingCredentials] = useState(false);
  const [credentialsSaved, setCredentialsSaved] = useState(false);

  // State for phone number
  const [phoneNumber, setPhoneNumber] = useState(tenant.twilioPhoneNumber || '');
  const [savingPhone, setSavingPhone] = useState(false);

  // State for phone number search
  const [areaCode, setAreaCode] = useState('');
  const [searchingNumbers, setSearchingNumbers] = useState(false);
  const [availableNumbers, setAvailableNumbers] = useState<AvailableNumber[]>([]);
  const [purchasingNumber, setPurchasingNumber] = useState<string | null>(null);

  // Validation states
  const [sidError, setSidError] = useState('');

  const businessName = tenant.businessName || tenant.name || 'Tenant';

  // Initialize state from tenant settings
  useEffect(() => {
    const settings = tenant.settings;
    if (settings) {
      const isCustom = settings.use_custom_twilio === 1;
      setUseCustomTwilio(isCustom);
      // Only show masked/placeholder if credentials exist
      if (isCustom && settings.twilio_account_sid) {
        setTwilioAccountSid(settings.twilio_account_sid);
        setCredentialsSaved(true);
      }
      if (isCustom && settings.twilio_auth_token) {
        setTwilioAuthToken(settings.twilio_auth_token);
      }
    }
  }, [tenant.settings]);

  // Update phone number when tenant changes
  useEffect(() => {
    setPhoneNumber(tenant.twilioPhoneNumber || '');
  }, [tenant.twilioPhoneNumber]);

  // Validate Account SID
  const validateAccountSid = (value: string): boolean => {
    if (!value) {
      setSidError('');
      return true;
    }
    if (!value.startsWith('AC')) {
      setSidError('Account SID must start with "AC"');
      return false;
    }
    setSidError('');
    return true;
  };

  // Format phone number to E.164
  const formatE164 = (value: string): string => {
    // Remove all non-digit characters except +
    let cleaned = value.replace(/[^\d+]/g, '');
    
    // Ensure it starts with +
    if (cleaned && !cleaned.startsWith('+')) {
      cleaned = '+' + cleaned;
    }
    
    return cleaned;
  };

  // Save Twilio credentials
  const handleSaveCredentials = async () => {
    if (useCustomTwilio) {
      if (!twilioAccountSid || !twilioAuthToken) {
        toast.error('Please fill in both Account SID and Auth Token');
        return;
      }
      if (!validateAccountSid(twilioAccountSid)) {
        return;
      }
    }

    setSavingCredentials(true);
    
    try {
      await twilioConfig.saveCredentials(tenantId, {
        useCustomTwilio,
        twilioAccountSid: useCustomTwilio ? twilioAccountSid : undefined,
        twilioAuthToken: useCustomTwilio ? twilioAuthToken : undefined,
      });

      toast.success('Twilio credentials saved successfully');
      setCredentialsSaved(useCustomTwilio);
      if (onUpdate) onUpdate();
    } catch (error: any) {
      toast.error(error.message || 'Failed to save Twilio credentials');
    } finally {
      setSavingCredentials(false);
    }
  };

  // Save phone number
  const handleSavePhoneNumber = async () => {
    if (!phoneNumber) {
      toast.error('Please enter a phone number');
      return;
    }

    const formatted = formatE164(phoneNumber);
    if (!formatted.match(/^\+\d{10,15}$/)) {
      toast.error('Please enter a valid E.164 phone number (e.g., +15551234567)');
      return;
    }

    setSavingPhone(true);
    
    try {
      await twilioConfig.updatePhoneNumber(tenantId, formatted);
      setPhoneNumber(formatted);
      toast.success('Phone number saved successfully');
      if (onUpdate) onUpdate();
    } catch (error: any) {
      toast.error(error.message || 'Failed to save phone number');
    } finally {
      setSavingPhone(false);
    }
  };

  // Search for available phone numbers
  const handleSearchNumbers = async () => {
    setSearchingNumbers(true);
    setAvailableNumbers([]);

    try {
      const result = await twilioConfig.searchNumbers(tenantId, {
        country: 'US',
        areaCode: areaCode || undefined,
      });

      setAvailableNumbers(result.numbers);
      toast.success(`Found ${result.count} available phone numbers`);
    } catch (error: any) {
      toast.error(error.message || 'Failed to search phone numbers');
    } finally {
      setSearchingNumbers(false);
    }
  };

  // Purchase a phone number
  const handlePurchaseNumber = async (purchasePhoneNumber: string) => {
    setPurchasingNumber(purchasePhoneNumber);

    try {
      await twilioConfig.purchaseNumber(tenantId, purchasePhoneNumber);

      toast.success(`Phone number ${purchasePhoneNumber} purchased and assigned successfully`);
      setPhoneNumber(purchasePhoneNumber);
      if (onUpdate) onUpdate();
      setAvailableNumbers([]);
    } catch (error: any) {
      toast.error(error.message || 'Failed to purchase phone number');
    } finally {
      setPurchasingNumber(null);
    }
  };

  // Copy webhook URL
  const handleCopyWebhook = () => {
    navigator.clipboard.writeText(WEBHOOK_URL);
    toast.success('Webhook URL copied to clipboard');
  };

  return (
    <div className="space-y-6">
      {/* Webhook URL Display */}
      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-foreground flex items-center gap-2">
            <ExternalLink className="w-5 h-5 text-primary" />
            Twilio Webhook Configuration
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            Configure this webhook URL in your Twilio console for voice calls
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2">
            <Input
              value={WEBHOOK_URL}
              readOnly
              className="bg-secondary border-border text-foreground font-mono text-sm"
            />
            <Button
              variant="outline"
              size="icon"
              onClick={handleCopyWebhook}
              className="border-border text-foreground shrink-0"
            >
              <Copy className="w-4 h-4" />
            </Button>
          </div>
          <p className="text-xs text-muted-foreground mt-2">
            Set this as the webhook URL for incoming voice calls in your Twilio phone number settings.
          </p>
        </CardContent>
      </Card>

      {/* Twilio Credentials Section */}
      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-foreground flex items-center gap-2">
            <PhoneCall className="w-5 h-5 text-primary" />
            Twilio Credentials
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            Configure tenant-specific Twilio credentials. If disabled, tenant will use the global Twilio account.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Use Custom Twilio Toggle */}
          <div className="flex items-center justify-between p-4 rounded-lg bg-secondary">
            <div className="space-y-0.5">
              <Label className="text-foreground font-medium">
                Use Tenant's Own Twilio Account
              </Label>
              <p className="text-sm text-muted-foreground">
                Enable to use {businessName}'s Twilio credentials
              </p>
            </div>
            <Switch
              checked={useCustomTwilio}
              onCheckedChange={setUseCustomTwilio}
            />
          </div>

          {/* Credential Inputs (shown when toggle is ON) */}
          {useCustomTwilio && (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="twilioSid" className="text-foreground">
                  Twilio Account SID
                </Label>
                <Input
                  id="twilioSid"
                  placeholder="ACxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                  value={twilioAccountSid}
                  onChange={(e) => {
                    setTwilioAccountSid(e.target.value);
                    validateAccountSid(e.target.value);
                  }}
                  className={`bg-secondary border-border text-foreground ${
                    sidError ? 'border-red-500' : ''
                  }`}
                />
                {sidError ? (
                  <p className="text-xs text-red-400">{sidError}</p>
                ) : (
                  <p className="text-xs text-muted-foreground">
                    Must start with "AC". Found in Twilio Console → Account Info
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="twilioToken" className="text-foreground">
                  Twilio Auth Token
                </Label>
                <Input
                  id="twilioToken"
                  type="password"
                  placeholder="Your auth token"
                  value={twilioAuthToken}
                  onChange={(e) => setTwilioAuthToken(e.target.value)}
                  className="bg-secondary border-border text-foreground"
                />
                <p className="text-xs text-muted-foreground">
                  Found in Twilio Console → Account Info
                </p>
              </div>
            </div>
          )}

          {/* Saved Credentials Indicator */}
          {credentialsSaved && useCustomTwilio && (
            <div className="flex items-center gap-3 p-4 rounded-lg bg-green-500/10 border border-green-500/30">
              <Check className="w-5 h-5 text-green-400" />
              <div>
                <p className="text-sm font-medium text-foreground">
                  Twilio Credentials Configured
                </p>
                <p className="text-xs text-muted-foreground">
                  Custom Twilio account is active for this tenant
                </p>
              </div>
            </div>
          )}

          {/* Save Credentials Button */}
          <Button
            onClick={handleSaveCredentials}
            disabled={savingCredentials || (useCustomTwilio && (!twilioAccountSid || !twilioAuthToken || !!sidError))}
            className="bg-primary hover:bg-primary/90 text-white"
          >
            {savingCredentials ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                Saving...
              </>
            ) : credentialsSaved && useCustomTwilio ? (
              'Update Credentials'
            ) : (
              'Save Credentials'
            )}
          </Button>
        </CardContent>
      </Card>

      {/* Phone Number Section */}
      <Card className="bg-card border-border">
        <CardHeader>
          <CardTitle className="text-foreground flex items-center gap-2">
            <Phone className="w-5 h-5 text-primary" />
            Phone Number
          </CardTitle>
          <CardDescription className="text-muted-foreground">
            Set the Twilio phone number for this tenant
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Current/Manual Phone Number Input */}
          <div className="space-y-2">
            <Label htmlFor="phoneNumber" className="text-foreground">
              Twilio Phone Number
            </Label>
            <div className="flex gap-2">
              <Input
                id="phoneNumber"
                placeholder="+15551234567"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(formatE164(e.target.value))}
                className="bg-secondary border-border text-foreground"
              />
              <Button
                onClick={handleSavePhoneNumber}
                disabled={savingPhone || !phoneNumber}
                className="bg-primary hover:bg-primary/90 text-white shrink-0"
              >
                {savingPhone ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  'Save'
                )}
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              E.164 format required (e.g., +15551234567)
            </p>
          </div>

          {/* Current Phone Number Display */}
          {tenant.twilioPhoneNumber && (
            <div className="flex items-center gap-3 p-4 rounded-lg bg-green-500/10 border border-green-500/30">
              <Check className="w-5 h-5 text-green-400" />
              <div>
                <p className="text-sm font-medium text-foreground">
                  Current Assigned Number
                </p>
                <p className="text-lg font-bold text-green-400">
                  {tenant.twilioPhoneNumber}
                </p>
              </div>
            </div>
          )}

          {/* Divider */}
          <div className="relative">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-border" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-card px-2 text-muted-foreground">
                Or search for new numbers
              </span>
            </div>
          </div>

          {/* Search by Area Code */}
          <div className="space-y-2">
            <Label className="text-foreground">
              Search by Area Code (Optional)
            </Label>
            <div className="flex gap-2">
              <Input
                placeholder="e.g., 415"
                value={areaCode}
                onChange={(e) => setAreaCode(e.target.value.replace(/\D/g, '').slice(0, 3))}
                maxLength={3}
                className="max-w-[120px] bg-secondary border-border text-foreground"
              />
              <Button
                onClick={handleSearchNumbers}
                disabled={searchingNumbers}
                variant="outline"
                className="border-border text-foreground"
              >
                {searchingNumbers ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <>
                    <Search className="w-4 h-4 mr-2" />
                    Search
                  </>
                )}
              </Button>
            </div>
          </div>

          {/* Available Numbers List */}
          {availableNumbers.length > 0 && (
            <div className="space-y-3">
              <Label className="text-foreground">
                Available Numbers ({availableNumbers.length})
              </Label>
              <div className="max-h-[300px] overflow-y-auto space-y-2 pr-2">
                {availableNumbers.map((number) => (
                  <div
                    key={number.phoneNumber}
                    className="flex items-center justify-between p-3 rounded-lg bg-secondary hover:bg-secondary/80 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <Phone className="w-4 h-4 text-primary" />
                      <div>
                        <p className="font-medium text-foreground">
                          {number.friendlyName}
                        </p>
                        <p className="text-sm text-muted-foreground">
                          {number.locality}, {number.region}
                        </p>
                      </div>
                    </div>
                    <Button
                      onClick={() => handlePurchaseNumber(number.phoneNumber)}
                      disabled={purchasingNumber !== null}
                      size="sm"
                      className="bg-green-600 hover:bg-green-700 text-white"
                    >
                      {purchasingNumber === number.phoneNumber ? (
                        <>
                          <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                          Purchasing...
                        </>
                      ) : (
                        'Purchase'
                      )}
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* No Results Message */}
          {!searchingNumbers && availableNumbers.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-4">
              Click "Search" to find available phone numbers to purchase
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
