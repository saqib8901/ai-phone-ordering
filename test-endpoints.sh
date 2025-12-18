#!/bin/bash
# test-endpoints.sh - Test all endpoints without making a phone call

BASE_URL="${1:-https://ai-phone-ordering-tv3y.onrender.com}"

echo "🧪 Testing AI Phone Ordering System"
echo "Base URL: $BASE_URL"
echo "=================================="
echo ""

# Test 1: Health Check
echo "✅ Test 1: Health Check"
response=$(curl -s "$BASE_URL/")
if [[ $response == *"is running"* ]]; then
  echo "✓ PASS: Server is running"
  echo "   Response: $response"
else
  echo "✗ FAIL: Server not responding correctly"
  echo "   Response: $response"
fi
echo ""

# Test 2: Square Connection
echo "✅ Test 2: Square Connection"
response=$(curl -s "$BASE_URL/test-square")
if [[ $response == *"Square"* ]]; then
  echo "✓ PASS: Square endpoint responding"
  echo "   Response: ${response:0:100}..."
else
  echo "✗ FAIL: Square endpoint error"
  echo "   Response: $response"
fi
echo ""

# Test 3: Admin Customers Endpoint
echo "✅ Test 3: Admin Customers"
response=$(curl -s "$BASE_URL/admin/customers")
if [[ $response == *"customers"* ]]; then
  echo "✓ PASS: Admin endpoint working"
  echo "   Response: ${response:0:100}..."
else
  echo "✗ FAIL: Admin endpoint error"
  echo "   Response: $response"
fi
echo ""

# Test 4: Twilio Voice Webhook (simulates call)
echo "✅ Test 4: Twilio Voice Webhook"
response=$(curl -s -X POST "$BASE_URL/twilio/voice" \
  -d "CallSid=TEST_CALL_123" \
  -d "From=+15551234567" \
  -d "To=+18332932241")
if [[ $response == *"<Response>"* ]]; then
  echo "✓ PASS: Voice webhook responding with TwiML"
  echo "   Has greeting: $(echo "$response" | grep -o "I can speak" || echo "No")"
else
  echo "✗ FAIL: Voice webhook error"
  echo "   Response: ${response:0:200}"
fi
echo ""

# Test 5: Check Environment (from logs endpoint if available)
echo "✅ Test 5: Configuration Check"
echo "   To verify configuration, check Render logs for:"
echo "   - 'OpenAI configured: true'"
echo "   - 'Square configured: true'"
echo "   - 'Fast router enabled: true'"
echo ""

echo "=================================="
echo "🎯 Quick Summary:"
echo "   1. If all tests PASS, your system is ready!"
echo "   2. If Square fails, check Square API keys in Render"
echo "   3. Check Render logs for detailed error messages"
echo ""
echo "💡 Next step: Call your Twilio number to test end-to-end!"
