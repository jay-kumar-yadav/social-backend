const express = require('express');
const { body, validationResult } = require('express-validator');
const Post = require('../models/Post');
const SocialAccount = require('../models/SocialAccount');
const { auth, requireSubscription } = require('../middleware/auth');
const multer = require('multer');
const sharp = require('sharp');
const path = require('path');
const fs = require('fs');

const router = express.Router();

// Configure multer for file uploads
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB limit
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/') || file.mimetype.startsWith('video/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image and video files are allowed'), false);
    }
  }
});

// @route   GET /api/posts
// @desc    Get user's posts
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const userId = req.user._id;
    const { 
      page = 1, 
      limit = 10, 
      status, 
      platform, 
      category,
      sortBy = 'createdAt',
      sortOrder = 'desc'
    } = req.query;

    const skip = (page - 1) * limit;
    const query = { user: userId };

    // Apply filters
    if (status) query.status = status;
    if (category) query.category = category;
    if (platform) query['platforms.platform'] = platform;

    // Build sort object
    const sort = {};
    sort[sortBy] = sortOrder === 'desc' ? -1 : 1;

    const posts = await Post.find(query)
      .sort(sort)
      .skip(skip)
      .limit(parseInt(limit))
      .populate('platforms.socialAccount', 'platform username displayName profilePicture');

    const total = await Post.countDocuments(query);

    res.json({
      posts,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get posts error:', error);
    res.status(500).json({ message: 'Error fetching posts' });
  }
});

// @route   GET /api/posts/:id
// @desc    Get specific post
// @access  Private
router.get('/:id', auth, async (req, res) => {
  try {
    const post = await Post.findOne({
      _id: req.params.id,
      user: req.user._id
    }).populate('platforms.socialAccount', 'platform username displayName profilePicture');

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    res.json({ post });
  } catch (error) {
    console.error('Get post error:', error);
    res.status(500).json({ message: 'Error fetching post' });
  }
});

// @route   POST /api/posts
// @desc    Create new post
// @access  Private
router.post('/', [
  auth,
  body('title').notEmpty().trim().withMessage('Title is required'),
  body('content.text').notEmpty().withMessage('Content is required'),
  body('platforms').isArray({ min: 1 }).withMessage('At least one platform is required'),
  body('platforms.*.platform').isIn(['twitter', 'linkedin', 'instagram']).withMessage('Invalid platform'),
  body('platforms.*.socialAccount').isMongoId().withMessage('Invalid social account ID')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const {
      title,
      content,
      platforms,
      type = 'text',
      category = 'other',
      scheduledAt,
      tags = [],
      isAIGenerated = false,
      aiPrompt,
      aiModel
    } = req.body;

    // Validate social accounts belong to user
    const socialAccountIds = platforms.map(p => p.socialAccount);
    const socialAccounts = await SocialAccount.find({
      _id: { $in: socialAccountIds },
      user: req.user._id,
      isActive: true
    });

    if (socialAccounts.length !== socialAccountIds.length) {
      return res.status(400).json({ message: 'Invalid social accounts' });
    }

    // Create post
    const post = new Post({
      user: req.user._id,
      title,
      content,
      platforms: platforms.map(p => ({
        platform: p.platform,
        socialAccount: p.socialAccount,
        status: scheduledAt ? 'scheduled' : 'draft'
      })),
      type,
      category,
      scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
      status: scheduledAt ? 'scheduled' : 'draft',
      tags,
      isAIGenerated,
      aiPrompt,
      aiModel
    });

    await post.save();

    // Populate the created post
    await post.populate('platforms.socialAccount', 'platform username displayName profilePicture');

    res.status(201).json({
      message: 'Post created successfully',
      post
    });
  } catch (error) {
    console.error('Create post error:', error);
    res.status(500).json({ message: 'Error creating post' });
  }
});

// @route   PUT /api/posts/:id
// @desc    Update post
// @access  Private
router.put('/:id', [
  auth,
  body('title').optional().notEmpty().trim().withMessage('Title cannot be empty'),
  body('content.text').optional().notEmpty().withMessage('Content cannot be empty')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const post = await Post.findOne({
      _id: req.params.id,
      user: req.user._id
    });

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Don't allow editing published posts
    if (post.status === 'published') {
      return res.status(400).json({ message: 'Cannot edit published posts' });
    }

    // Update post
    const updates = {};
    if (req.body.title) updates.title = req.body.title;
    if (req.body.content) updates.content = { ...post.content, ...req.body.content };
    if (req.body.type) updates.type = req.body.type;
    if (req.body.category) updates.category = req.body.category;
    if (req.body.scheduledAt) updates.scheduledAt = new Date(req.body.scheduledAt);
    if (req.body.tags) updates.tags = req.body.tags;

    Object.assign(post, updates);
    await post.save();

    await post.populate('platforms.socialAccount', 'platform username displayName profilePicture');

    res.json({
      message: 'Post updated successfully',
      post
    });
  } catch (error) {
    console.error('Update post error:', error);
    res.status(500).json({ message: 'Error updating post' });
  }
});

// @route   DELETE /api/posts/:id
// @desc    Delete post
// @access  Private
router.delete('/:id', auth, async (req, res) => {
  try {
    const post = await Post.findOne({
      _id: req.params.id,
      user: req.user._id
    });

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    // Don't allow deleting published posts
    if (post.status === 'published') {
      return res.status(400).json({ message: 'Cannot delete published posts' });
    }

    await Post.findByIdAndDelete(req.params.id);

    res.json({ message: 'Post deleted successfully' });
  } catch (error) {
    console.error('Delete post error:', error);
    res.status(500).json({ message: 'Error deleting post' });
  }
});

// @route   POST /api/posts/:id/schedule
// @desc    Schedule post
// @access  Private
router.post('/:id/schedule', [
  auth,
  body('scheduledAt').isISO8601().withMessage('Valid scheduled date is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const post = await Post.findOne({
      _id: req.params.id,
      user: req.user._id
    });

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    if (post.status === 'published') {
      return res.status(400).json({ message: 'Cannot schedule published posts' });
    }

    const scheduledAt = new Date(req.body.scheduledAt);
    
    if (scheduledAt <= new Date()) {
      return res.status(400).json({ message: 'Scheduled date must be in the future' });
    }

    post.scheduledAt = scheduledAt;
    post.status = 'scheduled';
    post.platforms.forEach(platform => {
      if (platform.status === 'draft') {
        platform.status = 'scheduled';
        platform.scheduledAt = scheduledAt;
      }
    });

    await post.save();

    res.json({
      message: 'Post scheduled successfully',
      post
    });
  } catch (error) {
    console.error('Schedule post error:', error);
    res.status(500).json({ message: 'Error scheduling post' });
  }
});

// @route   POST /api/posts/:id/publish
// @desc    Publish post immediately
// @access  Private
router.post('/:id/publish', auth, async (req, res) => {
  try {
    const post = await Post.findOne({
      _id: req.params.id,
      user: req.user._id
    }).populate('platforms.socialAccount');

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    if (post.status === 'published') {
      return res.status(400).json({ message: 'Post is already published' });
    }

    // Import the social posting service
    const socialPostingService = require('../services/socialPosting');
    
    const results = [];
    const errors = [];

    // Publish to each platform
    for (const platformPost of post.platforms) {
      if (platformPost.status === 'scheduled' || platformPost.status === 'draft') {
        try {
          const result = await socialPostingService.publishPost(post._id, platformPost.platform);
          results.push(result);
          
          // Update platform status to published
          await post.updatePlatformStatus(platformPost.platform, 'published', {
            publishedAt: new Date(),
            platformPostId: result.postId,
            platformUrl: result.url
          });
        } catch (error) {
          console.error(`Error publishing to ${platformPost.platform}:`, error);
          errors.push({
            platform: platformPost.platform,
            error: error.message
          });
          
          // Update platform status to failed
          await post.updatePlatformStatus(platformPost.platform, 'failed', {
            error: error.message
          });
        }
      }
    }

    // Update overall post status
    if (results.length > 0) {
      post.status = 'published';
      post.publishedAt = new Date();
      await post.save();
    }

    // Return results
    res.json({
      message: results.length > 0 ? 'Post published successfully' : 'Post publishing failed',
      results,
      errors,
      post
    });
  } catch (error) {
    console.error('Publish post error:', error);
    res.status(500).json({ message: 'Error publishing post' });
  }
});

// @route   POST /api/posts/upload-media
// @desc    Upload media files
// @access  Private
router.post('/upload-media', [
  auth,
  upload.array('media', 10) // Max 10 files
], async (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ message: 'No files uploaded' });
    }

    const uploadedFiles = [];

    for (const file of req.files) {
      const filename = `${Date.now()}-${Math.round(Math.random() * 1E9)}.${file.mimetype.split('/')[1]}`;
      const filepath = path.join(__dirname, '../uploads', filename);

      // Ensure uploads directory exists
      const uploadsDir = path.dirname(filepath);
      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
      }

      // Process image files with Sharp
      if (file.mimetype.startsWith('image/')) {
        await sharp(file.buffer)
          .resize(1200, 1200, { fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 85 })
          .toFile(filepath);
      } else {
        // For videos, save as-is
        fs.writeFileSync(filepath, file.buffer);
      }

      uploadedFiles.push({
        filename,
        originalName: file.originalname,
        mimetype: file.mimetype,
        size: file.size,
        url: `/uploads/${filename}`
      });
    }

    res.json({
      message: 'Files uploaded successfully',
      files: uploadedFiles
    });
  } catch (error) {
    console.error('Upload media error:', error);
    res.status(500).json({ message: 'Error uploading files' });
  }
});

// @route   GET /api/posts/scheduled/upcoming
// @desc    Get upcoming scheduled posts
// @access  Private
router.get('/scheduled/upcoming', auth, async (req, res) => {
  try {
    const { limit = 10 } = req.query;
    const userId = req.user._id;

    const posts = await Post.find({
      user: userId,
      status: 'scheduled',
      scheduledAt: { $gte: new Date() }
    })
    .sort({ scheduledAt: 1 })
    .limit(parseInt(limit))
    .populate('platforms.socialAccount', 'platform username displayName');

    res.json({ posts });
  } catch (error) {
    console.error('Get upcoming posts error:', error);
    res.status(500).json({ message: 'Error fetching upcoming posts' });
  }
});

// @route   GET /api/posts/analytics/:id
// @desc    Get post analytics
// @access  Private
router.get('/analytics/:id', auth, async (req, res) => {
  try {
    const post = await Post.findOne({
      _id: req.params.id,
      user: req.user._id
    });

    if (!post) {
      return res.status(404).json({ message: 'Post not found' });
    }

    res.json({
      post: {
        id: post._id,
        title: post.title,
        status: post.status,
        publishedAt: post.publishedAt,
        platforms: post.platforms
      },
      engagement: post.engagement,
      analytics: post.analytics
    });
  } catch (error) {
    console.error('Get post analytics error:', error);
    res.status(500).json({ message: 'Error fetching post analytics' });
  }
});

module.exports = router;
