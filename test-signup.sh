#!/bin/bash
# Test signup endpoint to verify it persists data

echo "=== Testing Backend Signup Persistence ==="
echo ""

# 1. Create a test user via signup
echo "1. Creating test user via signup..."
SIGNUP_RESPONSE=$(curl -s -X POST http://localhost:3000/api/auth/signup \
  -H "Content-Type: application/json" \
  -d '{
    "email":"testuser@example.com",
    "password":"testpass123",
    "fullName":"Test User",
    "businessName":"Test Business",
    "businessType":"restaurant",
    "phoneNumber":"+15555555555"
  }')

echo "$SIGNUP_RESPONSE" | jq .
TOKEN=$(echo "$SIGNUP_RESPONSE" | jq -r '.token // empty')

if [ -z "$TOKEN" ]; then
  echo "❌ Signup failed"
  exit 1
else
  echo "✅ Signup successful, got token"
fi
echo ""

# 2. Verify user can login with same credentials
echo "2. Testing login with same credentials..."
LOGIN_RESPONSE=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email":"testuser@example.com",
    "password":"testpass123"
  }')

echo "$LOGIN_RESPONSE" | jq .

LOGIN_SUCCESS=$(echo "$LOGIN_RESPONSE" | jq -r '.success')
if [ "$LOGIN_SUCCESS" = "true" ]; then
  echo "✅ Login successful - user persisted!"
else
  echo "❌ Login failed - user NOT persisted"
fi
echo ""

# 3. Check user info via /me endpoint
echo "3. Fetching user profile..."
curl -s -X GET http://localhost:3000/api/auth/me \
  -H "Authorization: Bearer $TOKEN" \
  | jq .
echo ""

# 4. Check tenant was created
echo "4. Verifying tenant was created..."
curl -s -X GET http://localhost:3000/api/tenants \
  -H "Authorization: Bearer $TOKEN" \
  | jq .
echo ""

echo "=== Test Complete ==="
echo ""
echo "If all tests pass, the backend is correctly persisting signups to SQLite."
echo "The issue is that Lovable is using Supabase instead of calling this API."
