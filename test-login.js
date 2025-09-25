const axios = require('axios');

async function testLogin() {
  try {
    console.log('Testing login functionality...');
    
    // Test login endpoint
    const response = await axios.post('http://localhost:5000/api/auth/login', {
      email: 'jay94588@gmail.com',
      password: 'your_password_here' // Replace with actual password
    });

    console.log('Login successful!');
    console.log('Response:', response.data);
  } catch (error) {
    if (error.response) {
      console.log('Login failed with status:', error.response.status);
      console.log('Error message:', error.response.data.message);
    } else {
      console.log('Network error:', error.message);
    }
  }
}

// Run test
testLogin();
