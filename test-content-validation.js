const axios = require('axios');

const API_BASE = 'http://localhost:5000/api';

async function testContentValidation() {
  try {
    console.log('🔍 Testing Content Generation Validation\n');

    // Step 1: Test without authentication (should fail)
    console.log('1. Testing without authentication...');
    try {
      await axios.post(`${API_BASE}/chatbot/generate-content`, {
        prompt: 'Test prompt',
        platform: 'twitter',
        contentType: 'text'
      });
      console.log('❌ Should have failed without auth');
    } catch (error) {
      if (error.response?.status === 401) {
        console.log('✅ Correctly requires authentication\n');
      } else {
        console.log(`❌ Unexpected error: ${error.response?.status}\n`);
      }
    }

    // Step 2: Create a test user
    console.log('2. Creating test user...');
    const testEmail = `test_${Date.now()}@example.com`;
    const testPassword = 'testpassword123';
    
    let authToken;
    try {
      const registerResponse = await axios.post(`${API_BASE}/auth/register`, {
        email: testEmail,
        password: testPassword,
        firstName: 'Test',
        lastName: 'User'
      });
      
      authToken = registerResponse.data.token;
      console.log('✅ User created successfully\n');
    } catch (error) {
      console.log('❌ User creation failed:', error.response?.data?.message || error.message);
      return;
    }

    // Step 3: Test with valid data
    console.log('3. Testing with valid frontend data...');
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
      console.log(`Content: ${response.data.content.substring(0, 100)}...`);
      
      if (response.data.warning) {
        console.log(`⚠️  Warning: ${response.data.warning}`);
      }
      console.log('');
    } catch (error) {
      console.log(`❌ Content generation failed: ${error.response?.data?.message || error.message}`);
      if (error.response?.data?.errors) {
        console.log('Validation errors:', error.response.data.errors);
      }
      console.log('');
    }

    // Step 4: Test with invalid contentType
    console.log('4. Testing with invalid contentType...');
    try {
      await axios.post(`${API_BASE}/chatbot/generate-content`, {
        prompt: 'Test prompt',
        platform: 'twitter',
        contentType: 'invalid_type'
      }, {
        headers: { Authorization: `Bearer ${authToken}` }
      });
      console.log('❌ Should have failed with invalid contentType');
    } catch (error) {
      if (error.response?.status === 400) {
        console.log('✅ Correctly rejected invalid contentType');
        console.log('Validation errors:', error.response.data.errors);
      } else {
        console.log(`❌ Unexpected error: ${error.response?.status}`);
      }
      console.log('');
    }

    console.log('🎉 Content validation testing completed!');

  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

// Run the test
testContentValidation();
