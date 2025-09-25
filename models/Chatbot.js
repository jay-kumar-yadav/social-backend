const mongoose = require('mongoose');

const conversationSchema = new mongoose.Schema({
  user: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  sessionId: {
    type: String,
    required: true
  },
  messages: [{
    role: {
      type: String,
      enum: ['user', 'assistant', 'system'],
      required: true
    },
    content: {
      type: String,
      required: true
    },
    timestamp: {
      type: Date,
      default: Date.now
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {}
    }
  }],
  context: {
    businessInfo: {
      name: String,
      industry: String,
      description: String,
      targetAudience: String,
      brandVoice: String,
      goals: [String]
    },
    preferences: {
      tone: {
        type: String,
        enum: ['professional', 'casual', 'friendly', 'authoritative', 'humorous'],
        default: 'professional'
      },
      length: {
        type: String,
        enum: ['short', 'medium', 'long'],
        default: 'medium'
      },
      style: {
        type: String,
        enum: ['informative', 'promotional', 'engaging', 'educational'],
        default: 'engaging'
      }
    },
    recentTopics: [String],
    generatedContent: [{
      type: {
        type: String,
        enum: ['post', 'caption', 'hashtags', 'ideas', 'text', 'image', 'video'],
        required: true
      },
      content: String,
      platform: String,
      createdAt: {
        type: Date,
        default: Date.now
      }
    }]
  },
  isActive: {
    type: Boolean,
    default: true
  },
  lastActivity: {
    type: Date,
    default: Date.now
  }
}, {
  timestamps: true
});

// Indexes
conversationSchema.index({ user: 1, sessionId: 1 });
conversationSchema.index({ lastActivity: 1 });

// Method to add message
conversationSchema.methods.addMessage = function(role, content, metadata = {}) {
  this.messages.push({
    role,
    content,
    metadata
  });
  this.lastActivity = new Date();
  return this.save();
};

// Method to get recent messages
conversationSchema.methods.getRecentMessages = function(limit = 10) {
  return this.messages.slice(-limit);
};

// Method to update context
conversationSchema.methods.updateContext = function(updates) {
  this.context = { ...this.context, ...updates };
  this.lastActivity = new Date();
  return this.save();
};

// Method to add generated content
conversationSchema.methods.addGeneratedContent = function(type, content, platform = null) {
  this.context.generatedContent.push({
    type,
    content,
    platform,
    createdAt: new Date()
  });
  this.lastActivity = new Date();
  return this.save();
};

// Static method to find or create conversation
conversationSchema.statics.findOrCreate = async function(userId, sessionId) {
  let conversation = await this.findOne({ user: userId, sessionId, isActive: true });
  
  if (!conversation) {
    conversation = new this({
      user: userId,
      sessionId,
      messages: [],
      context: {
        businessInfo: {},
        preferences: {
          tone: 'professional',
          length: 'medium',
          style: 'engaging'
        },
        recentTopics: [],
        generatedContent: []
      }
    });
    await conversation.save();
  }
  
  return conversation;
};

module.exports = mongoose.model('Conversation', conversationSchema);
