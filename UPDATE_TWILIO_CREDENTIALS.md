# Update Twilio Credentials

## On Render.com

1. Go to your Render dashboard: https://dashboard.render.com/
2. Click on your **ai-phone-ordering** service
3. Go to **Environment** tab on the left
4. Update these environment variables:

### Required Variables

```
TWILIO_ACCOUNT_SID=<your-new-account-sid>
TWILIO_AUTH_TOKEN=<your-new-auth-token>
TWILIO_PHONE_NUMBER=<your-new-phone-number>
```

Example values (replace with yours):
```
TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxxxxxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_auth_token_here
TWILIO_PHONE_NUMBER=+15551234567
```

5. Click **Save Changes**
6. Render will automatically redeploy with new credentials (takes ~2 minutes)

## Configure Twilio Webhooks

After Render redeploys, configure your Twilio phone number:

1. Go to [Twilio Console → Phone Numbers](https://console.twilio.com/us1/develop/phone-numbers/manage/incoming)
2. Click on your phone number
3. Scroll to **Voice & Fax** section
4. Set **A CALL COMES IN** to:
   - **Webhook**: `https://ai-phone-ordering-tv3y.onrender.com/twilio/voice`
   - **HTTP POST**

5. Set **CALL STATUS CHANGES** to:
   - **Webhook**: `https://ai-phone-ordering-tv3y.onrender.com/twilio/status`
   - **HTTP POST**

6. Click **Save**

## Test Your New Number

Call your new Twilio number. You should hear:
> "Hi there! I can speak English, Spanish, and Chinese. What language would you like to use today?"

If you hear that, everything is working! 🎉

## Troubleshooting

### If call doesn't connect:
1. Check Render logs for errors
2. Verify environment variables are set correctly
3. Verify webhook URLs are correct (no trailing slashes)

### If you get "not authorized" error:
1. Double-check TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN match
2. Make sure you copied the full values (no spaces)

### If voice quality is bad:
1. Check ELEVENLABS_API_KEY is set
2. If not set, system will use Twilio's built-in TTS (lower quality)

## Optional: Update Other Services

If you want to improve voice quality and latency:

### ElevenLabs (Optional - Better Voice)
```
ELEVENLABS_API_KEY=<your-key>
ELEVENLABS_VOICE_ID=<voice-id>
```
Get free key at: https://elevenlabs.io/

### OpenAI (Required for Smart Ordering)
```
OPENAI_API_KEY=sk-...
```
Get key at: https://platform.openai.com/api-keys

---

**Need help?** The backend is already configured to use these environment variables.
Just update them on Render and you're good to go!
