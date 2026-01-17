#!/bin/bash
# Test script to update phone number via API

# First, login to get a token
echo "Logging in as drnajlanajeeb@gmail.com..."
LOGIN_RESPONSE=$(curl -s -X POST https://ai-phone-ordering-tv3y.onrender.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"drnajlanajeeb@gmail.com","password":"poshdental123"}')

echo "Login response: $LOGIN_RESPONSE"

# Extract token (basic parsing - works if jq not available)
TOKEN=$(echo $LOGIN_RESPONSE | grep -o '"token":"[^"]*' | cut -d'"' -f4)

if [ -z "$TOKEN" ]; then
  echo "Failed to get token. Check credentials."
  exit 1
fi

echo "Got token: ${TOKEN:0:20}..."

# Now try to update phone number
echo ""
echo "Updating phone number for tenant 2..."
UPDATE_RESPONSE=$(curl -s -X PUT https://ai-phone-ordering-tv3y.onrender.com/api/tenants/2/phone \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"twilioPhoneNumber":"+18447100365"}')

echo "Update response: $UPDATE_RESPONSE"
