const mongoose = require('mongoose');

const analyticsSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  post: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Post',
    required: true
  },
  platform: {
    type: String,
    enum: ['twitter', 'linkedin', 'instagram'],
    required: true
  },
  socialAccount: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'SocialAccount',
    required: true
  },
  platformPostId: {
    type: String,
    required: true
  },
  metrics: {
    // Engagement metrics
    likes: {
      type: Number,
      default: 0
    },
    shares: {
      type: Number,
      default: 0
    },
    comments: {
      type: Number,
      default: 0
    },
    retweets: {
      type: Number,
      default: 0
    },
    saves: {
      type: Number,
      default: 0
    },
    
    // Reach metrics
    impressions: {
      type: Number,
      default: 0
    },
    reach: {
      type: Number,
      default: 0
    },
    profileVisits: {
      type: Number,
      default: 0
    },
    
    // Click metrics
    clicks: {
      type: Number,
      default: 0
    },
    linkClicks: {
      type: Number,
      default: 0
    },
    
    // Video metrics (for video posts)
    videoViews: {
      type: Number,
      default: 0
    },
    videoCompletionRate: {
      type: Number,
      default: 0
    },
    
    // Story metrics (for Instagram stories)
    storyViews: {
      type: Number,
      default: 0
    },
    storyExits: {
      type: Number,
      default: 0
    },
    
    // Calculated metrics
    engagementRate: {
      type: Number,
      default: 0
    },
    clickThroughRate: {
      type: Number,
      default: 0
    }
  },
  demographics: {
    ageGroups: [{
      range: String,
      percentage: Number
    }],
    genders: [{
      gender: String,
      percentage: Number
    }],
    locations: [{
      country: String,
      city: String,
      percentage: Number
    }],
    interests: [{
      category: String,
      percentage: Number
    }]
  },
  hashtagPerformance: [{
    hashtag: String,
    impressions: Number,
    clicks: Number,
    engagement: Number
  }],
  linkPerformance: [{
    url: String,
    clicks: Number,
    impressions: Number,
    clickThroughRate: Number
  }],
  timeSeries: [{
    timestamp: Date,
    metrics: {
      likes: Number,
      shares: Number,
      comments: Number,
      impressions: Number,
      reach: Number
    }
  }],
  lastUpdated: {
    type: Date,
    default: Date.now
  },
  dataSource: {
    type: String,
    enum: ['api', 'manual', 'estimated'],
    default: 'api'
  }
}, {
  timestamps: true
});

// Indexes
analyticsSchema.index({ user: 1, post: 1, platform: 1 });
analyticsSchema.index({ platformPostId: 1, platform: 1 });
analyticsSchema.index({ lastUpdated: 1 });

// Method to calculate engagement rate
analyticsSchema.methods.calculateEngagementRate = function() {
  const totalEngagement = this.metrics.likes + this.metrics.shares + this.metrics.comments + this.metrics.retweets;
  if (this.metrics.impressions > 0) {
    this.metrics.engagementRate = (totalEngagement / this.metrics.impressions) * 100;
  }
  return this.metrics.engagementRate;
};

// Method to calculate click-through rate
analyticsSchema.methods.calculateClickThroughRate = function() {
  if (this.metrics.impressions > 0) {
    this.metrics.clickThroughRate = (this.metrics.clicks / this.metrics.impressions) * 100;
  }
  return this.metrics.clickThroughRate;
};

// Method to update metrics
analyticsSchema.methods.updateMetrics = function(newMetrics) {
  this.metrics = { ...this.metrics, ...newMetrics };
  this.calculateEngagementRate();
  this.calculateClickThroughRate();
  this.lastUpdated = new Date();
  return this.save();
};

// Method to add time series data
analyticsSchema.methods.addTimeSeriesData = function(metrics) {
  this.timeSeries.push({
    timestamp: new Date(),
    metrics
  });
  
  // Keep only last 30 days of time series data
  const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
  this.timeSeries = this.timeSeries.filter(ts => ts.timestamp > thirtyDaysAgo);
  
  this.lastUpdated = new Date();
  return this.save();
};

// Static method to get analytics for user
analyticsSchema.statics.getUserAnalytics = function(userId, startDate, endDate, platform = null) {
  const query = {
    user: userId,
    createdAt: { $gte: startDate, $lte: endDate }
  };
  
  if (platform) {
    query.platform = platform;
  }
  
  return this.find(query).populate('post socialAccount');
};

// Static method to get top performing posts
analyticsSchema.statics.getTopPosts = function(userId, platform = null, limit = 10) {
  const query = { user: userId };
  if (platform) {
    query.platform = platform;
  }
  
  return this.find(query)
    .sort({ 'metrics.engagementRate': -1 })
    .limit(limit)
    .populate('post socialAccount');
};

// Static method to get platform comparison
analyticsSchema.statics.getPlatformComparison = function(userId, startDate, endDate) {
  return this.aggregate([
    {
      $match: {
        user: mongoose.Types.ObjectId(userId),
        createdAt: { $gte: startDate, $lte: endDate }
      }
    },
    {
      $group: {
        _id: '$platform',
        totalPosts: { $sum: 1 },
        totalLikes: { $sum: '$metrics.likes' },
        totalShares: { $sum: '$metrics.shares' },
        totalComments: { $sum: '$metrics.comments' },
        totalImpressions: { $sum: '$metrics.impressions' },
        totalReach: { $sum: '$metrics.reach' },
        avgEngagementRate: { $avg: '$metrics.engagementRate' }
      }
    }
  ]);
};

module.exports = mongoose.model('Analytics', analyticsSchema);
