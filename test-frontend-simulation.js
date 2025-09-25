const axios = require('axios');

async function testFrontendSimulation() {
  try {
    console.log('🎯 Testing Frontend Simulation\n');

    // Step 1: Create a user (simulating frontend registration)
    console.log('1. Creating user (frontend simulation)...');
    const testEmail = `frontend_test_${Date.now()}@example.com`;
    
    const registerResponse = await axios.post('http://localhost:5000/api/auth/register', {
      email: testEmail,
      password: 'testpassword123',
      firstName: 'Frontend',
      lastName: 'Test'
    });
    
    const authToken = registerResponse.data.token;
    console.log('✅ User created successfully');
    console.log(`Token: ${authToken.substring(0, 20)}...`);

    // Step 2: Test the exact request the frontend makes
    console.log('\n2. Testing frontend content generation request...');
    
    const frontendRequest = {
      prompt: 'Generate a creative social media post about my business. Make it engaging and authentic.',
      platform: 'twitter',
      contentType: 'text'
    };
    
    console.log('Request data:', JSON.stringify(frontendRequest, null, 2));
    
    const contentResponse = await axios.post('http://localhost:5000/api/chatbot/generate-content', frontendRequest, {
      headers: { 
        Authorization: `Bearer ${authToken}`,
        'Content-Type': 'application/json'
      }
    });
    
    console.log('✅ Content generation successful!');
    console.log('Response status:', contentResponse.status);
    console.log('Response data:', JSON.stringify(contentResponse.data, null, 2));

  } catch (error) {
    console.error('❌ Test failed:', error.message);
    
    if (error.response) {
      console.error('Response status:', error.response.status);
      console.error('Response data:', JSON.stringify(error.response.data, null, 2));
      
      if (error.response.status === 400) {
        console.log('\n🔍 This is a 400 Bad Request error - likely a validation issue');
        if (error.response.data.errors) {
          console.log('Validation errors:', error.response.data.errors);
        }
      }
    } else if (error.request) {
      console.error('No response received:', error.request);
    } else {
      console.error('Request setup error:', error.message);
    }
  }
}

testFrontendSimulation();
