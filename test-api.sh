#!/bin/bash
# Test script for verifying backend API is working
# Run this to test the backend before debugging Lovable frontend

echo "=== Testing AI Phone Ordering Backend ==="
echo ""

# 1. Test server health
echo "1. Testing server health..."
curl -s http://localhost:3000/health | jq . || echo "❌ Server not running on localhost:3000"
echo ""

# 2. Test login (get JWT token)
echo "2. Testing login with demo user..."
TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"business@demo.com","password":"demo123"}' \
  | jq -r '.token // empty')

if [ -z "$TOKEN" ]; then
  echo "❌ Login failed - could not get token"
  echo "Make sure server is running: npm start"
  exit 1
else
  echo "✅ Login successful, got token"
fi
echo ""

# 3. Test getting phone requests
echo "3. Testing GET /api/phone-requests..."
curl -s -X GET http://localhost:3000/api/phone-requests \
  -H "Authorization: Bearer $TOKEN" \
  | jq .
echo ""

# 4. Test creating phone request
echo "4. Testing POST /api/phone-requests..."
curl -s -X POST http://localhost:3000/api/phone-requests \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"notes":"Test phone request from CLI"}' \
  | jq .
echo ""

# 5. Verify request was created
echo "5. Verifying request was created..."
curl -s -X GET http://localhost:3000/api/phone-requests \
  -H "Authorization: Bearer $TOKEN" \
  | jq .
echo ""

# 6. Test admin login
echo "6. Testing admin login..."
ADMIN_TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@demo.com","password":"demo123"}' \
  | jq -r '.token // empty')

if [ -z "$ADMIN_TOKEN" ]; then
  echo "❌ Admin login failed"
else
  echo "✅ Admin login successful"
fi
echo ""

# 7. Test admin viewing requests
echo "7. Testing admin view of phone requests..."
curl -s -X GET http://localhost:3000/api/phone-requests \
  -H "Authorization: Bearer $ADMIN_TOKEN" \
  | jq .
echo ""

echo "=== Test Complete ==="
echo ""
echo "If all tests pass, the backend is working correctly."
echo "The problem is likely in the Lovable frontend setup."
