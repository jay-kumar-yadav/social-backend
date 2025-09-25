const axios = require('axios');

const API_BASE = 'http://localhost:5000/api';

async function testWithExistingUser() {
  try {
    console.log('🔍 Testing with Existing User\n');

    // Step 1: Try to login with a test user
    console.log('1. Attempting login...');
    let authToken;
    
    try {
      const loginResponse = await axios.post(`${API_BASE}/auth/login`, {
        email: 'test@example.com',
        password: 'testpassword123'
      });
      
      authToken = loginResponse.data.token;
      console.log('✅ Login successful\n');
    } catch (loginError) {
      console.log('❌ Login failed, creating new user...');
      
      // Create a new user
      const registerResponse = await axios.post(`${API_BASE}/auth/register`, {
        email: 'test@example.com',
        password: 'testpassword123',
        firstName: 'Test',
        lastName: 'User'
      });
      
      authToken = registerResponse.data.token;
      console.log('✅ User created successfully\n');
    }

    // Step 2: Test content generation
    console.log('2. Testing content generation...');
    try {
      const response = await axios.post(`${API_BASE}/chatbot/generate-content`, {
        prompt: 'Generate a creative social media post about my business. Make it engaging and authentic.',
        platform: 'twitter',
        contentType: 'text'
      }, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      
      console.log('✅ Content generated successfully');
      console.log(`Content Type: ${response.data.contentType}`);
      console.log(`Content: ${response.data.content.substring(0, 200)}...`);
      
      if (response.data.warning) {
        console.log(`⚠️  Warning: ${response.data.warning}`);
      }
    } catch (error) {
      console.log(`❌ Content generation failed: ${error.response?.data?.message || error.message}`);
      console.log(`Status: ${error.response?.status}`);
      if (error.response?.data?.errors) {
        console.log('Validation errors:', error.response.data.errors);
      }
      if (error.response?.data?.error) {
        console.log('Error details:', error.response.data.error);
      }
    }

  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

// Run the test
testWithExistingUser();
