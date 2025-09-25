const axios = require('axios');

const API_BASE = 'http://localhost:5000/api';

async function testFrontendContentTypes() {
  try {
    console.log('🎨 Testing Frontend Content Types\n');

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

    // Step 2: Test the exact content types that frontend sends
    const frontendTests = [
      {
        type: 'text',
        prompt: 'Generate a creative social media post about my business. Make it engaging and authentic.',
        platform: 'twitter'
      },
      {
        type: 'image',
        prompt: 'Create a caption for an image post about my business. Make it engaging and authentic.',
        platform: 'twitter'
      },
      {
        type: 'video',
        prompt: 'Write a description for a video post about my business. Make it engaging and authentic.',
        platform: 'twitter'
      }
    ];

    for (let i = 0; i < frontendTests.length; i++) {
      const test = frontendTests[i];
      console.log(`${i + 2}. Testing ${test.type} generation (frontend format)...`);
      
      try {
        const response = await axios.post(`${API_BASE}/chatbot/generate-content`, {
          prompt: test.prompt,
          platform: test.platform,
          contentType: test.type
        }, {
          headers: { Authorization: `Bearer ${authToken}` }
        });
        
        console.log(`✅ ${test.type} generated successfully`);
        console.log(`Content: ${response.data.content.substring(0, 150)}...`);
        
        if (response.data.warning) {
          console.log(`⚠️  Warning: ${response.data.warning}`);
        }
        console.log('');
      } catch (error) {
        console.log(`❌ Failed to generate ${test.type}: ${error.response?.data?.message || error.message}`);
        if (error.response?.data?.errors) {
          console.log('Validation errors:', error.response.data.errors);
        }
        console.log('');
      }
    }

    console.log('🎉 Frontend content type testing completed!');

  } catch (error) {
    console.error('❌ Test failed:', error.response?.data?.message || error.message);
    
    if (error.response?.data?.error) {
      console.error('Error details:', error.response.data.error);
    }
  }
}

// Run the test
testFrontendContentTypes();
