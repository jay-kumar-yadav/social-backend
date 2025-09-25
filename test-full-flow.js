const axios = require('axios');

const API_BASE = 'http://localhost:5000/api';

async function testFullFlow() {
  try {
    console.log('🧪 Testing Full Chatbot Flow\n');

    // Step 1: Register a test user
    console.log('1. Registering test user...');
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
      
      // Step 2: Test chatbot directly
      console.log('\n2. Testing chatbot directly...');
      const testResponse = await axios.post(`${API_BASE}/chatbot/test`, {}, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      
      console.log('✅ Chatbot test successful');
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

      console.log('🎉 Full chatbot flow test completed successfully!');

    } catch (registerError) {
      if (registerError.response?.status === 400 && registerError.response?.data?.message?.includes('already exists')) {
        console.log('⚠️  User already exists, trying to login...');
        
        // Try to login instead
        const loginResponse = await axios.post(`${API_BASE}/auth/login`, {
          email: testEmail,
          password: testPassword
        });
        
        console.log('✅ Login successful');
        const authToken = loginResponse.data.token;
        
        // Continue with chatbot tests...
        console.log('\n2. Testing chatbot directly...');
        const testResponse = await axios.post(`${API_BASE}/chatbot/test`, {}, {
          headers: { Authorization: `Bearer ${authToken}` }
        });
        
        console.log('✅ Chatbot test successful');
        console.log(`AI Response: ${testResponse.data.aiResponse}\n`);

        // Create session and send message
        console.log('3. Creating new chat session...');
        const createSessionResponse = await axios.post(`${API_BASE}/chatbot/session`, {}, {
          headers: { Authorization: `Bearer ${authToken}` }
        });
        
        const sessionId = createSessionResponse.data.sessionId;
        console.log(`✅ Session created: ${sessionId}\n`);

        console.log('4. Sending message to chatbot...');
        const messageResponse = await axios.post(`${API_BASE}/chatbot/message`, {
          sessionId: sessionId,
          message: 'Hello! Can you help me create a social media post?'
        }, {
          headers: { Authorization: `Bearer ${authToken}` }
        });
        
        console.log('✅ Message sent successfully');
        console.log(`AI Response: ${messageResponse.data.message}\n`);

        console.log('🎉 Full chatbot flow test completed successfully!');
      } else {
        throw registerError;
      }
    }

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
testFullFlow();
