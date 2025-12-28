// Quick test script for rate limiting
const http = require('http');

const makeRequest = (count) => {
  return new Promise((resolve) => {
    const req = http.request({
      hostname: 'localhost',
      port: 3000,
      path: '/twilio/voice',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      }
    }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({ status: res.statusCode, count });
      });
    });

    req.on('error', (err) => {
      resolve({ status: 'error', error: err.message, count });
    });

    // Send minimal valid Twilio data
    req.write('CallSid=TEST&From=%2B1234567890&To=%2B1234567890');
    req.end();
  });
};

async function testRateLimit() {
  console.log('Testing rate limiting on /twilio/voice endpoint...');
  console.log('Limit: 30 requests per minute per IP\n');

  // Make 35 rapid requests (should hit rate limit after 30)
  const promises = [];
  for (let i = 1; i <= 35; i++) {
    promises.push(makeRequest(i));
    // Small delay to avoid overwhelming
    await new Promise(r => setTimeout(r, 50));
  }

  const results = await Promise.all(promises);

  const successful = results.filter(r => r.status === 200 || r.status === 400).length;
  const rateLimited = results.filter(r => r.status === 429).length;

  console.log(`Results:`);
  console.log(`  ✅ Successful: ${successful}`);
  console.log(`  🚫 Rate Limited (429): ${rateLimited}`);

  if (rateLimited > 0) {
    console.log('\n✅ Rate limiting is WORKING! Protected from spam attacks.');
  } else {
    console.log('\n⚠️  No rate limits hit. May need to check configuration.');
  }

  // Show first rate-limited request
  const firstRateLimited = results.find(r => r.status === 429);
  if (firstRateLimited) {
    console.log(`\nFirst rate limit hit at request #${firstRateLimited.count}`);
  }
}

testRateLimit().then(() => {
  console.log('\nTest complete!');
  process.exit(0);
}).catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});
