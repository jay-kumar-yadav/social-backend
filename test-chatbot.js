const axios = require('axios');

const API_BASE = 'http://localhost:5000/api';
let authToken = '';

async function testChatbot() {
  try {
    console.log('🤖 Testing Chatbot Functionality\n');

    // Step 1: Login
    console.log('1. Logging in...');
    const loginResponse = await axios.post(`${API_BASE}/auth/login`, {
      email: 'jay94588@gmail.com',
      password: 'your_password_here' // Replace with actual password
    });
    
    authToken = loginResponse.data.token;
    console.log('✅ Login successful\n');

    // Step 2: Create a new session
    console.log('2. Creating new chat session...');
    const createSessionResponse = await axios.post(`${API_BASE}/chatbot/session`, {}, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    const sessionId = createSessionResponse.data.sessionId;
    console.log(`✅ Session created: ${sessionId}\n`);

    // Step 3: Send a message
    console.log('3. Sending message to chatbot...');
    const messageResponse = await axios.post(`${API_BASE}/chatbot/message`, {
      sessionId: sessionId,
      message: 'Hello! Can you help me create a social media post about my new product launch?'
    }, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    console.log('✅ Message sent successfully');
    console.log(`AI Response: ${messageResponse.data.message}\n`);

    // Step 4: Generate content
    console.log('4. Testing content generation...');
    const generateResponse = await axios.post(`${API_BASE}/chatbot/generate-content`, {
      prompt: 'Create a Twitter post about launching a new AI-powered social media platform',
      platform: 'twitter',
      contentType: 'post'
    }, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    console.log('✅ Content generated successfully');
    console.log(`Generated Content: ${generateResponse.data.content}\n`);

    // Step 5: Get sessions
    console.log('5. Getting all sessions...');
    const sessionsResponse = await axios.get(`${API_BASE}/chatbot/sessions`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    console.log(`✅ Found ${sessionsResponse.data.sessions.length} sessions`);
    sessionsResponse.data.sessions.forEach((session, index) => {
      console.log(`  ${index + 1}. ${session.sessionId} (${session.messageCount} messages)`);
    });

    console.log('\n🎉 Chatbot testing completed successfully!');

  } catch (error) {
    console.error('❌ Test failed:', error.response?.data?.message || error.message);
    
    if (error.response?.data?.details) {
      console.error('Details:', error.response.data.details);
    }
    
    if (error.response?.data?.errors) {
      console.error('Validation errors:', error.response.data.errors);
    }
  }
}

// Run the test
testChatbot();
