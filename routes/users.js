const express = require('express');
const { body, validationResult } = require('express-validator');
const User = require('../models/User');
const SocialAccount = require('../models/SocialAccount');
const Post = require('../models/Post');
const { auth, requireSubscription } = require('../middleware/auth');

const router = express.Router();

// @route   GET /api/users/dashboard
// @desc    Get dashboard data for user
// @access  Private
router.get('/dashboard', auth, async (req, res) => {
  try {
    const userId = req.user._id;

    // Get connected social accounts
    const socialAccounts = await SocialAccount.find({
      user: userId,
      isActive: true
    }).select('-accessToken -refreshToken');

    // Get recent posts
    const recentPosts = await Post.find({
      user: userId
    })
    .sort({ createdAt: -1 })
    .limit(5)
    .populate('platforms.socialAccount', 'platform username displayName');

    // Get scheduled posts count
    const scheduledPostsCount = await Post.countDocuments({
      user: userId,
      status: 'scheduled'
    });

    // Get published posts count
    const publishedPostsCount = await Post.countDocuments({
      user: userId,
      status: 'published'
    });

    // Get total engagement (simplified)
    const totalEngagement = await Post.aggregate([
      { $match: { user: userId, status: 'published' } },
      {
        $group: {
          _id: null,
          totalLikes: { $sum: '$engagement.totalLikes' },
          totalShares: { $sum: '$engagement.totalShares' },
          totalComments: { $sum: '$engagement.totalComments' }
        }
      }
    ]);

    const engagement = totalEngagement[0] || {
      totalLikes: 0,
      totalShares: 0,
      totalComments: 0
    };

    res.json({
      user: {
        id: req.user._id,
        firstName: req.user.firstName,
        lastName: req.user.lastName,
        fullName: req.user.fullName,
        avatar: req.user.avatar,
        businessInfo: req.user.businessInfo,
        subscription: req.user.subscription
      },
      stats: {
        connectedAccounts: socialAccounts.length,
        scheduledPosts: scheduledPostsCount,
        publishedPosts: publishedPostsCount,
        totalEngagement: engagement.totalLikes + engagement.totalShares + engagement.totalComments,
        engagement: engagement
      },
      socialAccounts,
      recentPosts
    });
  } catch (error) {
    console.error('Dashboard error:', error);
    res.status(500).json({ message: 'Error fetching dashboard data' });
  }
});

// @route   GET /api/users/stats
// @desc    Get user statistics
// @access  Private
router.get('/stats', auth, async (req, res) => {
  try {
    const userId = req.user._id;
    const { period = '30d' } = req.query;

    // Calculate date range
    const now = new Date();
    let startDate;
    
    switch (period) {
      case '7d':
        startDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        break;
      case '30d':
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        break;
      case '90d':
        startDate = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);
        break;
      default:
        startDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    }

    // Get posts in date range
    const posts = await Post.find({
      user: userId,
      createdAt: { $gte: startDate }
    });

    // Calculate statistics
    const stats = {
      totalPosts: posts.length,
      publishedPosts: posts.filter(p => p.status === 'published').length,
      scheduledPosts: posts.filter(p => p.status === 'scheduled').length,
      draftPosts: posts.filter(p => p.status === 'draft').length,
      totalEngagement: 0,
      platformBreakdown: {
        twitter: 0,
        linkedin: 0,
        instagram: 0
      },
      engagementTrend: []
    };

    // Calculate engagement and platform breakdown
    posts.forEach(post => {
      if (post.status === 'published') {
        stats.totalEngagement += post.engagement.totalLikes + 
                                post.engagement.totalShares + 
                                post.engagement.totalComments;
        
        post.platforms.forEach(platform => {
          if (platform.status === 'published') {
            stats.platformBreakdown[platform.platform]++;
          }
        });
      }
    });

    // Get engagement trend (last 7 days)
    const trendStartDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const trendPosts = await Post.find({
      user: userId,
      publishedAt: { $gte: trendStartDate },
      status: 'published'
    });

    for (let i = 6; i >= 0; i--) {
      const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
      
      const dayPosts = trendPosts.filter(post => 
        post.publishedAt >= dayStart && post.publishedAt < dayEnd
      );
      
      const dayEngagement = dayPosts.reduce((sum, post) => 
        sum + post.engagement.totalLikes + post.engagement.totalShares + post.engagement.totalComments, 0
      );
      
      stats.engagementTrend.push({
        date: dayStart.toISOString().split('T')[0],
        engagement: dayEngagement,
        posts: dayPosts.length
      });
    }

    res.json({ stats });
  } catch (error) {
    console.error('Stats error:', error);
    res.status(500).json({ message: 'Error fetching statistics' });
  }
});

// @route   GET /api/users/activity
// @desc    Get user activity feed
// @access  Private
router.get('/activity', auth, async (req, res) => {
  try {
    const userId = req.user._id;
    const { page = 1, limit = 20 } = req.query;

    const skip = (page - 1) * limit;

    // Get recent posts with platform details
    const posts = await Post.find({
      user: userId
    })
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(parseInt(limit))
    .populate('platforms.socialAccount', 'platform username displayName profilePicture');

    // Get social account connections
    const socialAccounts = await SocialAccount.find({
      user: userId
    }).sort({ connectedAt: -1 });

    // Combine and format activity
    const activity = [];

    // Add posts to activity
    posts.forEach(post => {
      activity.push({
        type: 'post',
        id: post._id,
        title: post.title,
        status: post.status,
        createdAt: post.createdAt,
        scheduledAt: post.scheduledAt,
        publishedAt: post.publishedAt,
        platforms: post.platforms,
        engagement: post.engagement
      });
    });

    // Add social account connections to activity
    socialAccounts.forEach(account => {
      activity.push({
        type: 'account_connected',
        id: account._id,
        platform: account.platform,
        username: account.username,
        displayName: account.displayName,
        createdAt: account.connectedAt
      });
    });

    // Sort by date
    activity.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json({
      activity: activity.slice(0, limit),
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: activity.length,
        hasMore: activity.length > skip + limit
      }
    });
  } catch (error) {
    console.error('Activity error:', error);
    res.status(500).json({ message: 'Error fetching activity' });
  }
});

// @route   DELETE /api/users/account
// @desc    Delete user account
// @access  Private
router.delete('/account', [
  auth,
  body('password').notEmpty().withMessage('Password is required for account deletion')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { password } = req.body;

    // Verify password
    const user = await User.findById(req.user._id);
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(400).json({ message: 'Invalid password' });
    }

    // Delete user and related data
    await Promise.all([
      User.findByIdAndDelete(req.user._id),
      SocialAccount.deleteMany({ user: req.user._id }),
      Post.deleteMany({ user: req.user._id })
    ]);

    res.json({ message: 'Account deleted successfully' });
  } catch (error) {
    console.error('Delete account error:', error);
    res.status(500).json({ message: 'Error deleting account' });
  }
});

module.exports = router;
