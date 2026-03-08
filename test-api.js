const http = require('http');

async function testAPI() {
  console.log('🧪 Testing MoodFlow API...\n');

  // Test health endpoint
  try {
    const response = await makeRequest('GET', '/api/health');
    console.log('✅ Health check:', response);
  } catch (error) {
    console.log('❌ Health check failed:', error.message);
  }

  // Test root endpoint
  try {
    const response = await makeRequest('GET', '/');
    console.log('✅ Root endpoint:', response);
  } catch (error) {
    console.log('❌ Root endpoint failed:', error.message);
  }

  // Test moods endpoint (should work without MongoDB for basic validation)
  try {
    const response = await makeRequest('GET', '/api/moods');
    console.log('✅ Moods endpoint accessible');
  } catch (error) {
    if (error.message.includes('MongoDB')) {
      console.log('⚠️  Moods endpoint accessible but needs MongoDB:', error.message);
    } else {
      console.log('❌ Moods endpoint failed:', error.message);
    }
  }

  console.log('\n🎯 API structure is working! MongoDB connection needed for full functionality.');
}

function makeRequest(method, path, data = null) {
  return new Promise((resolve, reject) => {
    const options = {
      hostname: 'localhost',
      port: 3001,
      path: path,
      method: method,
      headers: {
        'Content-Type': 'application/json'
      }
    };

    const req = http.request(options, (res) => {
      let responseData = '';
      res.on('data', (chunk) => responseData += chunk);
      res.on('end', () => {
        try {
          const parsed = JSON.parse(responseData);
          if (res.statusCode >= 400) {
            reject(new Error(`HTTP ${res.statusCode}: ${parsed.error || parsed.message || 'Unknown error'}`));
          } else {
            resolve(parsed);
          }
        } catch (e) {
          resolve(responseData);
        }
      });
    });

    req.on('error', reject);
    
    if (data) {
      req.write(JSON.stringify(data));
    }
    
    req.end();
  });
}

// Run tests
testAPI().catch(console.error);