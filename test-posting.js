const axios = require('axios');

const API_BASE = 'http://localhost:5000/api';
let authToken = '';

async function testPosting() {
  try {
    console.log('🧪 Testing Social Media Posting Functionality\n');

    // Step 1: Login
    console.log('1. Logging in...');
    const loginResponse = await axios.post(`${API_BASE}/auth/login`, {
      email: 'jay94588@gmail.com',
      password: 'your_password_here' // Replace with actual password
    });
    
    authToken = loginResponse.data.token;
    console.log('✅ Login successful\n');

    // Step 2: Check connected accounts
    console.log('2. Checking connected social accounts...');
    const accountsResponse = await axios.get(`${API_BASE}/test/accounts`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    console.log(`Found ${accountsResponse.data.count} connected accounts:`);
    accountsResponse.data.accounts.forEach(account => {
      console.log(`  - ${account.platform}: @${account.username} (${account.displayName})`);
    });
    console.log('');

    if (accountsResponse.data.count === 0) {
      console.log('❌ No social accounts connected. Please connect accounts first.');
      return;
    }

    // Step 3: Create a test post
    console.log('3. Creating test post...');
    const createPostResponse = await axios.post(`${API_BASE}/test/create-post`, {}, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    const testPost = createPostResponse.data.post;
    console.log(`✅ Test post created: ${testPost.id}`);
    console.log(`   Title: ${testPost.title}`);
    console.log(`   Content: ${testPost.content}`);
    console.log(`   Platforms: ${testPost.platforms.map(p => p.platform).join(', ')}\n`);

    // Step 4: Test publishing to each platform
    for (const platform of testPost.platforms) {
      console.log(`4. Testing publish to ${platform.platform}...`);
      
      try {
        const publishResponse = await axios.post(`${API_BASE}/test/publish`, {
          postId: testPost.id,
          platform: platform.platform
        }, {
          headers: { Authorization: `Bearer ${authToken}` }
        });
        
        console.log(`✅ Successfully published to ${platform.platform}`);
        console.log(`   Post ID: ${publishResponse.data.result.postId}`);
        console.log(`   URL: ${publishResponse.data.result.url}\n`);
      } catch (error) {
        console.log(`❌ Failed to publish to ${platform.platform}`);
        console.log(`   Error: ${error.response?.data?.message || error.message}\n`);
      }
    }

    // Step 5: Check final post status
    console.log('5. Checking final post status...');
    const postStatusResponse = await axios.get(`${API_BASE}/posts/${testPost.id}`, {
      headers: { Authorization: `Bearer ${authToken}` }
    });
    
    const finalPost = postStatusResponse.data.post;
    console.log(`Post Status: ${finalPost.status}`);
    console.log('Platform Statuses:');
    finalPost.platforms.forEach(platform => {
      console.log(`  - ${platform.platform}: ${platform.status}`);
      if (platform.platformUrl) {
        console.log(`    URL: ${platform.platformUrl}`);
      }
      if (platform.error) {
        console.log(`    Error: ${platform.error}`);
      }
    });

    console.log('\n🎉 Testing completed!');

  } catch (error) {
    console.error('❌ Test failed:', error.response?.data?.message || error.message);
    
    if (error.response?.data?.details) {
      console.error('Details:', error.response.data.details);
    }
  }
}

// Run the test
testPosting();
