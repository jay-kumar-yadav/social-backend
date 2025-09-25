const axios = require('axios');

const API_BASE = 'http://localhost:5000/api';

async function testChatbotDirect() {
  try {
    console.log('🤖 Testing Chatbot Directly\n');

    // Step 1: Check if server is running
    console.log('1. Checking server status...');
    const healthResponse = await axios.get(`${API_BASE}/health`);
    console.log('✅ Server is running\n');

    // Step 2: Test chatbot endpoint accessibility
    console.log('2. Testing chatbot endpoint...');
    try {
      await axios.post(`${API_BASE}/chatbot/test`);
    } catch (error) {
      if (error.response?.status === 401) {
        console.log('✅ Chatbot endpoint is accessible (requires authentication)\n');
      } else {
        console.log(`❌ Unexpected error: ${error.response?.status} - ${error.response?.data?.message}\n`);
      }
    }

    // Step 3: Test with a simple registration
    console.log('3. Creating test user...');
    const testEmail = `test_${Date.now()}@example.com`;
    const testPassword = 'testpassword123';
    
    try {
      const registerResponse = await axios.post(`${API_BASE}/auth/register`, {
        email: testEmail,
        password: testPassword,
        firstName: 'Test',
        lastName: 'User'
      });
      
      console.log('✅ User registered successfully');
      const authToken = registerResponse.data.token;
      
      // Step 4: Test chatbot with valid token
      console.log('\n4. Testing chatbot with valid token...');
      const testResponse = await axios.post(`${API_BASE}/chatbot/test`, {}, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      
      console.log('✅ Chatbot test successful');
      console.log(`AI Response: ${testResponse.data.aiResponse}`);
      
      if (testResponse.data.aiResponse.includes('quota') || testResponse.data.aiResponse.includes('billing')) {
        console.log('⚠️  OpenAI quota exceeded - using fallback response');
      } else {
        console.log('✅ OpenAI API working properly');
      }

      // Step 5: Test session creation
      console.log('\n5. Testing session creation...');
      const createSessionResponse = await axios.post(`${API_BASE}/chatbot/session`, {}, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      
      const sessionId = createSessionResponse.data.sessionId;
      console.log(`✅ Session created: ${sessionId}`);

      // Step 6: Test message sending
      console.log('\n6. Testing message sending...');
      const messageResponse = await axios.post(`${API_BASE}/chatbot/message`, {
        sessionId: sessionId,
        message: 'Hello! Can you help me create a social media post?'
      }, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      
      console.log('✅ Message sent successfully');
      console.log(`AI Response: ${messageResponse.data.message}`);
      
      if (messageResponse.data.warning) {
        console.log(`⚠️  Warning: ${messageResponse.data.warning}`);
      }

      console.log('\n🎉 All chatbot tests completed successfully!');

    } catch (registerError) {
      console.log('❌ Registration failed:', registerError.response?.data?.message || registerError.message);
      
      if (registerError.response?.data?.errors) {
        console.log('Validation errors:', registerError.response.data.errors);
      }
    }

  } catch (error) {
    console.error('❌ Test failed:', error.message);
    
    if (error.code === 'ECONNREFUSED') {
      console.log('\n💡 The server is not running. Please start it with: npm start');
    }
  }
}

// Run the test
testChatbotDirect();
