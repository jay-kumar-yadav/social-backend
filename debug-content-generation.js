const axios = require('axios');

const API_BASE = 'http://localhost:5000/api';

async function debugContentGeneration() {
  try {
    console.log('🔍 Debugging Content Generation\n');

    // Step 1: Create a test user
    console.log('1. Creating test user...');
    const testEmail = `test_${Date.now()}@example.com`;
    const testPassword = 'testpassword123';
    
    const registerResponse = await axios.post(`${API_BASE}/auth/register`, {
      email: testEmail,
      password: testPassword,
      firstName: 'Test',
      lastName: 'User'
    });
    
    const authToken = registerResponse.data.token;
    console.log('✅ User created successfully\n');

    // Step 2: Test with minimal data
    console.log('2. Testing with minimal data...');
    try {
      const response = await axios.post(`${API_BASE}/chatbot/generate-content`, {
        prompt: 'Test prompt'
      }, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      
      console.log('✅ Content generated successfully');
      console.log(`Response:`, JSON.stringify(response.data, null, 2));
    } catch (error) {
      console.log(`❌ Content generation failed: ${error.response?.data?.message || error.message}`);
      console.log(`Status: ${error.response?.status}`);
      console.log(`Data:`, JSON.stringify(error.response?.data, null, 2));
    }

  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

// Run the test
debugContentGeneration();
