const express = require('express');
const { auth } = require('../middleware/auth');
const socialPostingService = require('../services/socialPosting');
const Post = require('../models/Post');
const SocialAccount = require('../models/SocialAccount');

const router = express.Router();

// @route   POST /api/test/publish
// @desc    Test post publishing functionality
// @access  Private
router.post('/publish', auth, async (req, res) => {
  try {
    const { postId, platform } = req.body;

    if (!postId || !platform) {
      return res.status(400).json({ 
        message: 'Post ID and platform are required',
        example: { postId: 'post_id_here', platform: 'twitter' }
      });
    }

    // Check if post exists and belongs to user
    const post = await Post.findOne({
      _id: postId,
      user: req.user._id
    }).populate('platforms.socialAccount');

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Check if user has connected social accounts
    const socialAccounts = await SocialAccount.find({
      user: req.user._id,
      platform: platform,
      isActive: true
    });

    if (socialAccounts.length === 0) {
      return res.status(400).json({ 
        message: `No active ${platform} account connected`,
        suggestion: 'Please connect your social media account first'
      });
    }

    // Test the posting service
    const result = await socialPostingService.publishPost(postId, platform);

    res.json({
      message: 'Test publish successful',
      result,
      post: {
        id: post._id,
        title: post.title,
        content: post.content.text.substring(0, 100) + '...',
        platform: platform
      }
    });
  } catch (error) {
    console.error('Test publish error:', error);
    res.status(500).json({ 
      message: 'Test publish failed',
      error: error.message,
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// @route   GET /api/test/accounts
// @desc    Get user's connected social accounts
// @access  Private
router.get('/accounts', auth, async (req, res) => {
  try {
    const accounts = await SocialAccount.find({
      user: req.user._id,
      isActive: true
    }).select('-accessToken -refreshToken');

    res.json({
      message: 'Connected social accounts',
      accounts,
      count: accounts.length
    });
  } catch (error) {
    console.error('Get accounts error:', error);
    res.status(500).json({ message: 'Error fetching accounts' });
  }
});

// @route   GET /api/test/posts
// @desc    Get user's posts for testing
// @access  Private
router.get('/posts', auth, async (req, res) => {
  try {
    const posts = await Post.find({
      user: req.user._id,
      status: { $in: ['draft', 'scheduled'] }
    })
    .populate('platforms.socialAccount', 'platform username displayName')
    .limit(10)
    .sort({ createdAt: -1 });

    res.json({
      message: 'Available posts for testing',
      posts: posts.map(post => ({
        id: post._id,
        title: post.title,
        content: post.content.text.substring(0, 100) + '...',
        status: post.status,
        platforms: post.platforms.map(p => ({
          platform: p.platform,
          status: p.status,
          socialAccount: p.socialAccount ? {
            username: p.socialAccount.username,
            displayName: p.socialAccount.displayName
          } : null
        }))
      })),
      count: posts.length
    });
  } catch (error) {
    console.error('Get posts error:', error);
    res.status(500).json({ message: 'Error fetching posts' });
  }
});

// @route   POST /api/test/create-post
// @desc    Create a test post
// @access  Private
router.post('/create-post', auth, async (req, res) => {
  try {
    // Get user's social accounts
    const socialAccounts = await SocialAccount.find({
      user: req.user._id,
      isActive: true
    });

    if (socialAccounts.length === 0) {
      return res.status(400).json({ 
        message: 'No social accounts connected',
        suggestion: 'Please connect at least one social media account first'
      });
    }

    // Create a test post
    const testPost = new Post({
      user: req.user._id,
      title: 'Test Post - ' + new Date().toISOString(),
      content: {
        text: 'This is a test post created via the API. Testing social media posting functionality! 🚀 #test #socialmedia',
        hashtags: ['test', 'socialmedia'],
        mentions: []
      },
      platforms: socialAccounts.map(account => ({
        platform: account.platform,
        socialAccount: account._id,
        status: 'draft'
      })),
      type: 'text',
      category: 'other',
      status: 'draft',
      isAIGenerated: false
    });

    await testPost.save();
    await testPost.populate('platforms.socialAccount', 'platform username displayName');

    res.json({
      message: 'Test post created successfully',
      post: {
        id: testPost._id,
        title: testPost.title,
        content: testPost.content.text,
        platforms: testPost.platforms.map(p => ({
          platform: p.platform,
          status: p.status,
          socialAccount: {
            username: p.socialAccount.username,
            displayName: p.socialAccount.displayName
          }
        }))
      }
    });
  } catch (error) {
    console.error('Create test post error:', error);
    res.status(500).json({ message: 'Error creating test post' });
  }
});

module.exports = router;
