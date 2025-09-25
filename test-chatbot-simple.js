const axios = require('axios');

const API_BASE = 'http://localhost:5000/api';
let authToken = '';

async function testChatbotSimple() {
  try {
    console.log('🤖 Testing Chatbot Functionality (Simple)\n');

    // Step 1: Login
    console.log('1. Logging in...');
    const loginResponse = await axios.post(`${API_BASE}/auth/login`, {
      email: 'jay94588@gmail.com',
      password: 'your_password_here' // Replace with actual password
    });
    
    authToken = loginResponse.data.token;
    console.log('✅ Login successful\n');

    // Step 2: Test chatbot directly
    console.log('2. Testing chatbot directly...');
    const testResponse = await axios.post(`${API_BASE}/chatbot/test`, {}, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    console.log('✅ Chatbot test successful');
    console.log(`Test Message: ${testResponse.data.testMessage}`);
    console.log(`AI Response: ${testResponse.data.aiResponse}\n`);

    // Step 3: Create a session
    console.log('3. Creating new chat session...');
    const createSessionResponse = await axios.post(`${API_BASE}/chatbot/session`, {}, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    const sessionId = createSessionResponse.data.sessionId;
    console.log(`✅ Session created: ${sessionId}\n`);

    // Step 4: Send a message
    console.log('4. Sending message to chatbot...');
    const messageResponse = await axios.post(`${API_BASE}/chatbot/message`, {
      sessionId: sessionId,
      message: 'Hello! Can you help me create a social media post?'
    }, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    console.log('✅ Message sent successfully');
    console.log(`AI Response: ${messageResponse.data.message}\n`);

    console.log('🎉 All chatbot tests completed successfully!');

  } catch (error) {
    console.error('❌ Test failed:', error.response?.data?.message || error.message);
    
    if (error.response?.data?.error) {
      console.error('Error details:', error.response.data.error);
    }
    
    if (error.response?.data?.details) {
      console.error('Stack trace:', error.response.data.details);
    }
    
    if (error.response?.data?.errors) {
      console.error('Validation errors:', error.response.data.errors);
    }
  }
}

// Run the test
testChatbotSimple();
