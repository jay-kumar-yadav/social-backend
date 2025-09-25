const mongoose = require('mongoose');

const calendarEventSchema = new mongoose.Schema({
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
  title: {
    type: String,
    required: true,
    trim: true
  },
  description: String,
  startDate: {
    type: Date,
    required: true
  },
  endDate: {
    type: Date,
    required: true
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
    scheduledAt: Date,
    status: {
      type: String,
      enum: ['scheduled', 'published', 'failed', 'cancelled'],
      default: 'scheduled'
    }
  }],
  type: {
    type: String,
    enum: ['post', 'campaign', 'reminder', 'event'],
    default: 'post'
  },
  category: {
    type: String,
    enum: ['promotional', 'educational', 'entertainment', 'news', 'personal', 'other'],
    default: 'other'
  },
  color: {
    type: String,
    default: '#3B82F6'
  },
  isRecurring: {
    type: Boolean,
    default: false
  },
  recurringPattern: {
    frequency: {
      type: String,
      enum: ['daily', 'weekly', 'monthly', 'yearly']
    },
    interval: {
      type: Number,
      default: 1
    },
    daysOfWeek: [Number], // 0-6 (Sunday-Saturday)
    endDate: Date,
    occurrences: Number
  },
  status: {
    type: String,
    enum: ['draft', 'scheduled', 'published', 'cancelled', 'completed'],
    default: 'draft'
  },
  tags: [String],
  notes: String,
  metadata: {
    type: mongoose.Schema.Types.Mixed,
    default: {}
  }
}, {
  timestamps: true
});

// Indexes
calendarEventSchema.index({ user: 1, startDate: 1 });
calendarEventSchema.index({ user: 1, status: 1 });
calendarEventSchema.index({ startDate: 1, endDate: 1 });
calendarEventSchema.index({ 'platforms.platform': 1, 'platforms.status': 1 });

// Virtual for duration
calendarEventSchema.virtual('duration').get(function() {
  return this.endDate.getTime() - this.startDate.getTime();
});

// Method to check if event is active
calendarEventSchema.methods.isActive = function() {
  const now = new Date();
  return this.startDate <= now && this.endDate >= now;
};

// Method to check if event is upcoming
calendarEventSchema.methods.isUpcoming = function() {
  return this.startDate > new Date();
};

// Method to update platform status
calendarEventSchema.methods.updatePlatformStatus = function(platform, status) {
  const platformEvent = this.platforms.find(p => p.platform === platform);
  if (platformEvent) {
    platformEvent.status = status;
    if (status === 'published') {
      platformEvent.scheduledAt = new Date();
    }
  }
  return this.save();
};

// Static method to get events for date range
calendarEventSchema.statics.getEventsForDateRange = function(userId, startDate, endDate) {
  return this.find({
    user: userId,
    startDate: { $lte: endDate },
    endDate: { $gte: startDate },
    status: { $in: ['draft', 'scheduled'] }
  }).populate('post platforms.socialAccount');
};

// Static method to get upcoming events
calendarEventSchema.statics.getUpcomingEvents = function(userId, limit = 10) {
  return this.find({
    user: userId,
    startDate: { $gte: new Date() },
    status: { $in: ['draft', 'scheduled'] }
  })
  .sort({ startDate: 1 })
  .limit(limit)
  .populate('post platforms.socialAccount');
};

// Static method to get events ready for publishing
calendarEventSchema.statics.getEventsToPublish = function() {
  return this.find({
    status: 'scheduled',
    startDate: { $lte: new Date() },
    'platforms.status': 'scheduled'
  }).populate('user post platforms.socialAccount');
};

module.exports = mongoose.model('CalendarEvent', calendarEventSchema);
