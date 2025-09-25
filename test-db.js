const mongoose = require('mongoose');
require('dotenv').config();

async function testDatabase() {
  try {
    console.log('🔍 Testing Database Connection\n');

    // Connect to MongoDB
    console.log('1. Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/ai-social-platform', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log('✅ MongoDB connected successfully\n');

    // Test User model
    console.log('2. Testing User model...');
    const User = require('./models/User');
    
    // Try to find a user
    const userCount = await User.countDocuments();
    console.log(`✅ User model working - Found ${userCount} users in database\n`);

    // Test creating a user
    console.log('3. Testing user creation...');
    const testUser = new User({
      email: `test_${Date.now()}@example.com`,
      password: 'testpassword123',
      firstName: 'Test',
      lastName: 'User'
    });

    await testUser.save();
    console.log('✅ User created successfully');
    console.log(`User ID: ${testUser._id}`);
    console.log(`Email: ${testUser.email}\n`);

    // Clean up - delete test user
    console.log('4. Cleaning up test user...');
    await User.findByIdAndDelete(testUser._id);
    console.log('✅ Test user deleted\n');

    console.log('🎉 Database test completed successfully!');

  } catch (error) {
    console.error('❌ Database test failed:', error.message);
    
    if (error.name === 'MongoNetworkError') {
      console.log('\n💡 MongoDB connection failed. Please check:');
      console.log('1. MongoDB is running');
      console.log('2. MONGODB_URI is correct in your .env file');
      console.log('3. Network connectivity');
    }
  } finally {
    // Close connection
    await mongoose.connection.close();
    console.log('Database connection closed');
  }
}

// Run the test
testDatabase();
