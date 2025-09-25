const mongoose = require('mongoose');

const postSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  title: {
    type: String,
    required: true,
    trim: true
  },
  content: {
    text: {
      type: String,
      required: true
    },
    hashtags: [String],
    mentions: [String],
    links: [String]
  },
  media: {
    images: [{
      url: String,
      alt: String,
      caption: String
    }],
    videos: [{
      url: String,
      thumbnail: String,
      duration: Number
    }]
  },
  platforms: [{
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
    status: {
      type: String,
      enum: ['draft', 'scheduled', 'published', 'failed', 'cancelled'],
      default: 'draft'
    },
    scheduledAt: Date,
    publishedAt: Date,
    platformPostId: String,
    platformUrl: String,
    error: String,
    metrics: {
      likes: { type: Number, default: 0 },
      shares: { type: Number, default: 0 },
      comments: { type: Number, default: 0 },
      views: { type: Number, default: 0 },
      lastUpdated: { type: Date, default: Date.now }
    }
  }],
  type: {
    type: String,
    enum: ['text', 'image', 'video', 'carousel', 'story'],
    default: 'text'
  },
  category: {
    type: String,
    enum: ['promotional', 'educational', 'entertainment', 'news', 'personal', 'other'],
    default: 'other'
  },
  status: {
    type: String,
    enum: ['draft', 'scheduled', 'published', 'archived'],
    default: 'draft'
  },
  scheduledAt: Date,
  publishedAt: Date,
  tags: [String],
  isAIGenerated: {
    type: Boolean,
    default: false
  },
  aiPrompt: String,
  aiModel: String,
  engagement: {
    totalLikes: { type: Number, default: 0 },
    totalShares: { type: Number, default: 0 },
    totalComments: { type: Number, default: 0 },
    totalViews: { type: Number, default: 0 },
    engagementRate: { type: Number, default: 0 },
    lastUpdated: { type: Date, default: Date.now }
  },
  analytics: {
    impressions: { type: Number, default: 0 },
    reach: { type: Number, default: 0 },
    clicks: { type: Number, default: 0 },
    saves: { type: Number, default: 0 },
    profileVisits: { type: Number, default: 0 }
  }
}, {
  timestamps: true
});

// Indexes for better query performance
postSchema.index({ user: 1, status: 1 });
postSchema.index({ scheduledAt: 1, status: 1 });
postSchema.index({ 'platforms.platform': 1, 'platforms.status': 1 });
postSchema.index({ publishedAt: 1 });
postSchema.index({ tags: 1 });

// Virtual for total engagement
postSchema.virtual('totalEngagement').get(function() {
  return this.engagement.totalLikes + this.engagement.totalShares + this.engagement.totalComments;
});

// Method to update platform status
postSchema.methods.updatePlatformStatus = function(platform, status, data = {}) {
  const platformPost = this.platforms.find(p => p.platform === platform);
  if (platformPost) {
    platformPost.status = status;
    if (data.publishedAt) platformPost.publishedAt = data.publishedAt;
    if (data.platformPostId) platformPost.platformPostId = data.platformPostId;
    if (data.platformUrl) platformPost.platformUrl = data.platformUrl;
    if (data.error) platformPost.error = data.error;
    if (data.metrics) platformPost.metrics = { ...platformPost.metrics, ...data.metrics };
  }
  return this.save();
};

// Method to check if post is ready to publish
postSchema.methods.isReadyToPublish = function() {
  return this.status === 'scheduled' && 
         this.scheduledAt && 
         new Date() >= this.scheduledAt &&
         this.platforms.some(p => p.status === 'scheduled');
};

// Method to get platform-specific content
postSchema.methods.getPlatformContent = function(platform) {
  const platformPost = this.platforms.find(p => p.platform === platform);
  if (!platformPost) return null;

  let content = this.content.text;
  
  // Platform-specific formatting
  switch (platform) {
    case 'twitter':
      // Twitter character limit handling
      if (content.length > 280) {
        content = content.substring(0, 277) + '...';
      }
      break;
    case 'linkedin':
      // LinkedIn allows longer posts
      break;
    case 'instagram':
      // Instagram caption formatting
      if (this.content.hashtags.length > 0) {
        content += '\n\n' + this.content.hashtags.map(tag => `#${tag}`).join(' ');
      }
      break;
  }

  return {
    content,
    media: this.media,
    platformPost
  };
};

// Static method to get posts ready for publishing
postSchema.statics.getPostsToPublish = function() {
  return this.find({
    status: 'scheduled',
    scheduledAt: { $lte: new Date() },
    'platforms.status': 'scheduled'
  }).populate('user platforms.socialAccount');
};

module.exports = mongoose.model('Post', postSchema);
