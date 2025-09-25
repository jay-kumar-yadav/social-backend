const axios = require('axios');

async function testServer() {
  try {
    console.log('🔍 Testing Server Status\n');

    // Test health endpoint
    console.log('1. Testing health endpoint...');
    const healthResponse = await axios.get('http://localhost:5000/api/health');
    console.log('✅ Server is running');
    console.log(`Status: ${healthResponse.data.status}`);
    console.log(`Message: ${healthResponse.data.message}\n`);

    // Test if we can reach the chatbot endpoint (without auth)
    console.log('2. Testing chatbot endpoint accessibility...');
    try {
      await axios.post('http://localhost:5000/api/chatbot/test');
    } catch (error) {
      if (error.response?.status === 401) {
        console.log('✅ Chatbot endpoint is accessible (requires authentication)');
      } else {
        console.log(`❌ Unexpected error: ${error.response?.status} - ${error.response?.data?.message}`);
      }
    }

    console.log('\n🎉 Server is running and accessible!');

  } catch (error) {
    console.error('❌ Server test failed:', error.message);
    
    if (error.code === 'ECONNREFUSED') {
      console.log('\n💡 The server is not running. Please start it with: npm start');
    }
  }
}

// Run the test
testServer();
