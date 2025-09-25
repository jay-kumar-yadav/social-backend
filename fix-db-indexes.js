const mongoose = require('mongoose');
require('dotenv').config();

async function fixDatabaseIndexes() {
  try {
    console.log('🔧 Fixing Database Indexes\n');

    // Connect to MongoDB
    console.log('1. Connecting to MongoDB...');
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/ai-social-platform', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log('✅ MongoDB connected successfully\n');

    // Get the database
    const db = mongoose.connection.db;

    // Check and fix users collection indexes
    console.log('2. Checking users collection indexes...');
    const usersIndexes = await db.collection('users').indexes();
    console.log('Current indexes:', usersIndexes.map(idx => idx.name));

    // Drop problematic indexes
    const indexesToDrop = usersIndexes.filter(idx => 
      idx.name.includes('username') || 
      idx.name.includes('_1') ||
      idx.name === 'username_1'
    );

    for (const index of indexesToDrop) {
      try {
        await db.collection('users').dropIndex(index.name);
        console.log(`✅ Dropped index: ${index.name}`);
      } catch (error) {
        console.log(`⚠️  Could not drop index ${index.name}: ${error.message}`);
      }
    }

    // Recreate proper indexes
    console.log('\n3. Creating proper indexes...');
    try {
      await db.collection('users').createIndex({ email: 1 }, { unique: true });
      console.log('✅ Created email index');
    } catch (error) {
      console.log(`⚠️  Email index already exists: ${error.message}`);
    }

    // Check conversations collection
    console.log('\n4. Checking conversations collection...');
    try {
      const conversationsIndexes = await db.collection('conversations').indexes();
      console.log('Conversations indexes:', conversationsIndexes.map(idx => idx.name));
    } catch (error) {
      console.log('Conversations collection does not exist yet');
    }

    // Check socialaccounts collection
    console.log('\n5. Checking socialaccounts collection...');
    try {
      const socialAccountsIndexes = await db.collection('socialaccounts').indexes();
      console.log('Social accounts indexes:', socialAccountsIndexes.map(idx => idx.name));
    } catch (error) {
      console.log('Social accounts collection does not exist yet');
    }

    console.log('\n🎉 Database index fix completed!');

  } catch (error) {
    console.error('❌ Database fix failed:', error.message);
  } finally {
    // Close connection
    await mongoose.connection.close();
    console.log('Database connection closed');
  }
}

// Run the fix
fixDatabaseIndexes();
