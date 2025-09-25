const axios = require('axios');

async function testSimpleRequest() {
  try {
    console.log('🔍 Testing Simple Request\n');

    // Test 1: Health check
    console.log('1. Testing health endpoint...');
    const healthResponse = await axios.get('http://localhost:5000/api/health');
    console.log('✅ Health check passed:', healthResponse.data.message);

    // Test 2: Try to register a user
    console.log('\n2. Testing user registration...');
    try {
      const registerResponse = await axios.post('http://localhost:5000/api/auth/register', {
        email: `test_${Date.now()}@example.com`,
        password: 'testpassword123',
        firstName: 'Test',
        lastName: 'User'
      });
      
      console.log('✅ User registered successfully');
      const authToken = registerResponse.data.token;
      
      // Test 3: Test content generation
      console.log('\n3. Testing content generation...');
      const contentResponse = await axios.post('http://localhost:5000/api/chatbot/generate-content', {
        prompt: 'Test prompt for content generation',
        platform: 'twitter',
        contentType: 'text'
      }, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      
      console.log('✅ Content generation successful');
      console.log('Response:', JSON.stringify(contentResponse.data, null, 2));
      
    } catch (registerError) {
      console.log('❌ Registration failed:', registerError.response?.data?.message || registerError.message);
      if (registerError.response?.data?.errors) {
        console.log('Validation errors:', registerError.response.data.errors);
      }
    }

  } catch (error) {
    console.error('❌ Test failed:', error.message);
    if (error.response) {
      console.error('Response status:', error.response.status);
      console.error('Response data:', error.response.data);
    }
  }
}

testSimpleRequest();
