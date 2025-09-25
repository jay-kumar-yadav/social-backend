const mongoose = require('mongoose');
const User = require('../models/User');
require('dotenv').config();

async function migrateUsers() {
  try {
    // Connect to MongoDB
    await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/ai-social-platform', {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log('Connected to MongoDB');

    // Find users missing firstName or lastName
    const usersToUpdate = await User.find({
      $or: [
        { firstName: { $exists: false } },
        { lastName: { $exists: false } },
        { firstName: null },
        { lastName: null },
        { firstName: '' },
        { lastName: '' }
      ]
    });

    console.log(`Found ${usersToUpdate.length} users to migrate`);

    for (const user of usersToUpdate) {
      console.log(`Migrating user: ${user.email}`);
      
      // Extract name from email if firstName/lastName are missing
      const emailName = user.email.split('@')[0];
      const nameParts = emailName.split('.');
      
      const updates = {};
      
      if (!user.firstName || user.firstName === '') {
        updates.firstName = nameParts[0] || 'User';
      }
      
      if (!user.lastName || user.lastName === '') {
        updates.lastName = nameParts[1] || 'Name';
      }

      // If no updates needed, skip
      if (Object.keys(updates).length === 0) {
        console.log(`User ${user.email} already has required fields`);
        continue;
      }

      // Update user with default values
      await User.findByIdAndUpdate(user._id, updates, { runValidators: false });
      console.log(`Updated user ${user.email} with firstName: ${updates.firstName}, lastName: ${updates.lastName}`);
    }

    console.log('Migration completed successfully');
    process.exit(0);
  } catch (error) {
    console.error('Migration error:', error);
    process.exit(1);
  }
}

// Run migration if called directly
if (require.main === module) {
  migrateUsers();
}

module.exports = migrateUsers;
