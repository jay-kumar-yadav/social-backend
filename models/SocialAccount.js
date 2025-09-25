const mongoose = require('mongoose');

const socialAccountSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  platform: {
    type: String,
    required: true,
    enum: ['twitter', 'linkedin', 'instagram']
  },
  accountId: {
    type: String,
    required: true
  },
  username: {
    type: String,
    required: true
  },
  displayName: {
    type: String,
    required: true
  },
  profilePicture: {
    type: String,
    default: null
  },
  accessToken: {
    type: String,
    required: true
  },
  refreshToken: {
    type: String,
    default: null
  },
  tokenExpiresAt: {
    type: Date,
    required: true
  },
  isActive: {
    type: Boolean,
    default: true
  },
  connectedAt: {
    type: Date,
    default: Date.now
  },
  lastSync: {
    type: Date,
    default: Date.now
  },
  settings: {
    autoPost: {
      type: Boolean,
      default: false
    },
    postingHours: {
      start: {
        type: String,
        default: '09:00'
      },
      end: {
        type: String,
        default: '17:00'
      }
    },
    maxPostsPerDay: {
      type: Number,
      default: 3,
      min: 1,
      max: 10
    },
    hashtags: [String],
    mentions: [String]
  },
  stats: {
    followers: {
      type: Number,
      default: 0
    },
    following: {
      type: Number,
      default: 0
    },
    posts: {
      type: Number,
      default: 0
    },
    lastUpdated: {
      type: Date,
      default: Date.now
    }
  },
  platformSpecific: {
    // Twitter specific
    twitter: {
      verified: Boolean,
      location: String,
      bio: String
    },
    // LinkedIn specific
    linkedin: {
      headline: String,
      industry: String,
      location: String,
      company: String
    },
    // Instagram specific
    instagram: {
      accountType: String,
      mediaCount: Number,
      biography: String
    }
  }
}, {
  timestamps: true
});

// Compound index for user and platform uniqueness
socialAccountSchema.index({ user: 1, platform: 1 }, { unique: true });
socialAccountSchema.index({ accountId: 1, platform: 1 });

// Remove sensitive data from JSON output
socialAccountSchema.methods.toJSON = function() {
  const account = this.toObject();
  delete account.accessToken;
  delete account.refreshToken;
  return account;
};

// Check if token is expired
socialAccountSchema.methods.isTokenExpired = function() {
  return new Date() >= this.tokenExpiresAt;
};

// Get platform-specific data
socialAccountSchema.methods.getPlatformData = function() {
  return this.platformSpecific[this.platform] || {};
};

module.exports = mongoose.model('SocialAccount', socialAccountSchema);
