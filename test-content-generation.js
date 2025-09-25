const axios = require('axios');

const API_BASE = 'http://localhost:5000/api';

async function testContentGeneration() {
  try {
    console.log('🎨 Testing Content Generation\n');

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

    // Step 2: Test different content types
    const contentTests = [
      {
        type: 'post',
        prompt: 'Launching a new AI-powered social media platform',
        platform: 'twitter'
      },
      {
        type: 'caption',
        prompt: 'Behind the scenes of our product development',
        platform: 'instagram'
      },
      {
        type: 'hashtags',
        prompt: 'AI technology and social media',
        platform: 'linkedin'
      },
      {
        type: 'ideas',
        prompt: 'Digital marketing strategies',
        platform: 'twitter'
      }
    ];

    for (let i = 0; i < contentTests.length; i++) {
      const test = contentTests[i];
      console.log(`${i + 2}. Testing ${test.type} generation for ${test.platform}...`);
      
      try {
        const response = await axios.post(`${API_BASE}/chatbot/generate-content`, {
          prompt: test.prompt,
          platform: test.platform,
          contentType: test.type
        }, {
          headers: { Authorization: `Bearer ${authToken}` }
        });
        
        console.log(`✅ ${test.type} generated successfully`);
        console.log(`Content: ${response.data.content.substring(0, 100)}...`);
        
        if (response.data.warning) {
          console.log(`⚠️  Warning: ${response.data.warning}`);
        }
        console.log('');
      } catch (error) {
        console.log(`❌ Failed to generate ${test.type}: ${error.response?.data?.message || error.message}\n`);
      }
    }

    console.log('🎉 Content generation testing completed!');

  } catch (error) {
    console.error('❌ Test failed:', error.response?.data?.message || error.message);
    
    if (error.response?.data?.error) {
      console.error('Error details:', error.response.data.error);
    }
  }
}

// Run the test
testContentGeneration();
