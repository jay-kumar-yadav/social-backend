const express = require('express');
const Analytics = require('../models/Analytics');
const Post = require('../models/Post');
const SocialAccount = require('../models/SocialAccount');
const { auth } = require('../middleware/auth');

const router = express.Router();

// @route   GET /api/analytics/overview
// @desc    Get analytics overview
// @access  Private
router.get('/overview', auth, async (req, res) => {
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

    // Get analytics data
    const analytics = await Analytics.getUserAnalytics(userId, startDate, now);

    // Calculate overview statistics
    const overview = {
      totalPosts: analytics.length,
      totalEngagement: 0,
      totalImpressions: 0,
      totalReach: 0,
      avgEngagementRate: 0,
      platformBreakdown: {
        twitter: { posts: 0, engagement: 0, impressions: 0 },
        linkedin: { posts: 0, engagement: 0, impressions: 0 },
        instagram: { posts: 0, engagement: 0, impressions: 0 }
      },
      topPerformingPosts: [],
      engagementTrend: []
    };

    // Process analytics data
    analytics.forEach(analyticsItem => {
      const metrics = analyticsItem.metrics;
      const platform = analyticsItem.platform;
      
      // Total metrics
      overview.totalEngagement += metrics.likes + metrics.shares + metrics.comments;
      overview.totalImpressions += metrics.impressions;
      overview.totalReach += metrics.reach;
      
      // Platform breakdown
      if (overview.platformBreakdown[platform]) {
        overview.platformBreakdown[platform].posts++;
        overview.platformBreakdown[platform].engagement += metrics.likes + metrics.shares + metrics.comments;
        overview.platformBreakdown[platform].impressions += metrics.impressions;
      }
    });

    // Calculate average engagement rate
    if (overview.totalImpressions > 0) {
      overview.avgEngagementRate = (overview.totalEngagement / overview.totalImpressions) * 100;
    }

    // Get top performing posts
    const topPosts = await Analytics.getTopPosts(userId, null, 5);
    overview.topPerformingPosts = topPosts.map(item => ({
      id: item.post._id,
      title: item.post.title,
      platform: item.platform,
      engagementRate: item.metrics.engagementRate,
      totalEngagement: item.metrics.likes + item.metrics.shares + item.metrics.comments,
      publishedAt: item.post.publishedAt
    }));

    // Get engagement trend (last 7 days)
    const trendStartDate = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    const trendAnalytics = await Analytics.getUserAnalytics(userId, trendStartDate, now);

    for (let i = 6; i >= 0; i--) {
      const date = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
      
      const dayAnalytics = trendAnalytics.filter(item => 
        item.createdAt >= dayStart && item.createdAt < dayEnd
      );
      
      const dayEngagement = dayAnalytics.reduce((sum, item) => 
        sum + item.metrics.likes + item.metrics.shares + item.metrics.comments, 0
      );
      
      overview.engagementTrend.push({
        date: dayStart.toISOString().split('T')[0],
        engagement: dayEngagement,
        posts: dayAnalytics.length
      });
    }

    res.json({ overview });
  } catch (error) {
    console.error('Get analytics overview error:', error);
    res.status(500).json({ message: 'Error fetching analytics overview' });
  }
});

// @route   GET /api/analytics/posts
// @desc    Get post analytics
// @access  Private
router.get('/posts', auth, async (req, res) => {
  try {
    const userId = req.user._id;
    const { 
      page = 1, 
      limit = 10, 
      platform, 
      sortBy = 'createdAt',
      sortOrder = 'desc',
      startDate,
      endDate
    } = req.query;

    const skip = (page - 1) * limit;
    let query = { user: userId };

    // Apply date filter
    if (startDate && endDate) {
      query.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    // Apply platform filter
    if (platform) {
      query.platform = platform;
    }

    // Build sort object
    const sort = {};
    sort[sortBy] = sortOrder === 'desc' ? -1 : 1;

    const analytics = await Analytics.find(query)
      .sort(sort)
      .skip(skip)
      .limit(parseInt(limit))
      .populate('post', 'title content type category publishedAt')
      .populate('socialAccount', 'platform username displayName');

    const total = await Analytics.countDocuments(query);

    res.json({
      analytics,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get post analytics error:', error);
    res.status(500).json({ message: 'Error fetching post analytics' });
  }
});

// @route   GET /api/analytics/posts/:id
// @desc    Get specific post analytics
// @access  Private
router.get('/posts/:id', auth, async (req, res) => {
  try {
    const userId = req.user._id;
    const postId = req.params.id;

    // Verify post belongs to user
    const post = await Post.findOne({
      _id: postId,
      user: userId
    });

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Get analytics for this post
    const analytics = await Analytics.find({
      user: userId,
      post: postId
    }).populate('socialAccount', 'platform username displayName');

    res.json({
      post: {
        id: post._id,
        title: post.title,
        content: post.content,
        type: post.type,
        category: post.category,
        publishedAt: post.publishedAt,
        platforms: post.platforms
      },
      analytics
    });
  } catch (error) {
    console.error('Get post analytics error:', error);
    res.status(500).json({ message: 'Error fetching post analytics' });
  }
});

// @route   GET /api/analytics/platforms
// @desc    Get platform comparison analytics
// @access  Private
router.get('/platforms', auth, async (req, res) => {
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

    // Get platform comparison
    const platformComparison = await Analytics.getPlatformComparison(userId, startDate, now);

    // Get top posts by platform
    const topPostsByPlatform = {};
    const platforms = ['twitter', 'linkedin', 'instagram'];

    for (const platform of platforms) {
      const topPosts = await Analytics.getTopPosts(userId, platform, 3);
      topPostsByPlatform[platform] = topPosts.map(item => ({
        id: item.post._id,
        title: item.post.title,
        engagementRate: item.metrics.engagementRate,
        totalEngagement: item.metrics.likes + item.metrics.shares + item.metrics.comments,
        publishedAt: item.post.publishedAt
      }));
    }

    res.json({
      platformComparison,
      topPostsByPlatform
    });
  } catch (error) {
    console.error('Get platform analytics error:', error);
    res.status(500).json({ message: 'Error fetching platform analytics' });
  }
});

// @route   GET /api/analytics/engagement
// @desc    Get engagement analytics
// @access  Private
router.get('/engagement', auth, async (req, res) => {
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

    // Get engagement data
    const analytics = await Analytics.getUserAnalytics(userId, startDate, now);

    // Calculate engagement metrics
    const engagement = {
      totalLikes: 0,
      totalShares: 0,
      totalComments: 0,
      totalImpressions: 0,
      totalReach: 0,
      avgEngagementRate: 0,
      engagementByType: {
        likes: 0,
        shares: 0,
        comments: 0
      },
      engagementTrend: [],
      bestPerformingContent: []
    };

    // Process analytics data
    analytics.forEach(item => {
      const metrics = item.metrics;
      
      engagement.totalLikes += metrics.likes;
      engagement.totalShares += metrics.shares;
      engagement.totalComments += metrics.comments;
      engagement.totalImpressions += metrics.impressions;
      engagement.totalReach += metrics.reach;
    });

    // Calculate average engagement rate
    if (engagement.totalImpressions > 0) {
      engagement.avgEngagementRate = 
        ((engagement.totalLikes + engagement.totalShares + engagement.totalComments) / engagement.totalImpressions) * 100;
    }

    // Calculate engagement by type percentages
    const totalEngagement = engagement.totalLikes + engagement.totalShares + engagement.totalComments;
    if (totalEngagement > 0) {
      engagement.engagementByType.likes = (engagement.totalLikes / totalEngagement) * 100;
      engagement.engagementByType.shares = (engagement.totalShares / totalEngagement) * 100;
      engagement.engagementByType.comments = (engagement.totalComments / totalEngagement) * 100;
    }

    // Get engagement trend (daily)
    const daysDiff = Math.ceil((now - startDate) / (1000 * 60 * 60 * 24));
    const interval = Math.max(1, Math.floor(daysDiff / 30)); // Max 30 data points

    for (let i = 0; i < daysDiff; i += interval) {
      const date = new Date(startDate.getTime() + i * 24 * 60 * 60 * 1000);
      const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
      const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
      
      const dayAnalytics = analytics.filter(item => 
        item.createdAt >= dayStart && item.createdAt < dayEnd
      );
      
      const dayEngagement = dayAnalytics.reduce((sum, item) => 
        sum + item.metrics.likes + item.metrics.shares + item.metrics.comments, 0
      );
      
      engagement.engagementTrend.push({
        date: dayStart.toISOString().split('T')[0],
        engagement: dayEngagement,
        posts: dayAnalytics.length
      });
    }

    // Get best performing content
    const bestPosts = await Analytics.getTopPosts(userId, null, 10);
    engagement.bestPerformingContent = bestPosts.map(item => ({
      id: item.post._id,
      title: item.post.title,
      platform: item.platform,
      type: item.post.type,
      category: item.post.category,
      engagementRate: item.metrics.engagementRate,
      totalEngagement: item.metrics.likes + item.metrics.shares + item.metrics.comments,
      publishedAt: item.post.publishedAt
    }));

    res.json({ engagement });
  } catch (error) {
    console.error('Get engagement analytics error:', error);
    res.status(500).json({ message: 'Error fetching engagement analytics' });
  }
});

// @route   POST /api/analytics/sync
// @desc    Sync analytics data from social platforms
// @access  Private
router.post('/sync', auth, async (req, res) => {
  try {
    const userId = req.user._id;
    const { platform, postId } = req.body;

    // This would integrate with social media APIs to fetch latest analytics
    // For now, we'll return a success message
    res.json({ 
      message: 'Analytics sync initiated',
      platform,
      postId
    });
  } catch (error) {
    console.error('Sync analytics error:', error);
    res.status(500).json({ message: 'Error syncing analytics' });
  }
});

// @route   GET /api/analytics/export
// @desc    Export analytics data
// @access  Private
router.get('/export', auth, async (req, res) => {
  try {
    const userId = req.user._id;
    const { format = 'json', startDate, endDate } = req.query;

    let query = { user: userId };
    
    if (startDate && endDate) {
      query.createdAt = {
        $gte: new Date(startDate),
        $lte: new Date(endDate)
      };
    }

    const analytics = await Analytics.find(query)
      .populate('post', 'title content type category publishedAt')
      .populate('socialAccount', 'platform username displayName');

    if (format === 'csv') {
      // Convert to CSV format
      const csvData = analytics.map(item => ({
        'Post Title': item.post.title,
        'Platform': item.platform,
        'Published Date': item.post.publishedAt,
        'Likes': item.metrics.likes,
        'Shares': item.metrics.shares,
        'Comments': item.metrics.comments,
        'Impressions': item.metrics.impressions,
        'Reach': item.metrics.reach,
        'Engagement Rate': item.metrics.engagementRate
      }));

      res.setHeader('Content-Type', 'text/csv');
      res.setHeader('Content-Disposition', 'attachment; filename=analytics.csv');
      
      // Simple CSV conversion
      const csv = Object.keys(csvData[0] || {}).join(',') + '\n' +
        csvData.map(row => Object.values(row).join(',')).join('\n');
      
      res.send(csv);
    } else {
      res.json({ analytics });
    }
  } catch (error) {
    console.error('Export analytics error:', error);
    res.status(500).json({ message: 'Error exporting analytics' });
  }
});

module.exports = router;
