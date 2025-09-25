const express = require('express');
const { body, validationResult } = require('express-validator');
const CalendarEvent = require('../models/Calendar');
const Post = require('../models/Post');
const SocialAccount = require('../models/SocialAccount');
const { auth } = require('../middleware/auth');

const router = express.Router();

// @route   GET /api/calendar/events
// @desc    Get calendar events for date range
// @access  Private
router.get('/events', auth, async (req, res) => {
  try {
    const userId = req.user._id;
    const { 
      startDate, 
      endDate, 
      platform, 
      status,
      type 
    } = req.query;

    if (!startDate || !endDate) {
      return res.status(400).json({ message: 'Start date and end date are required' });
    }

    const start = new Date(startDate);
    const end = new Date(endDate);

    const query = {
      user: userId,
      startDate: { $lte: end },
      endDate: { $gte: start }
    };

    if (platform) query['platforms.platform'] = platform;
    if (status) query.status = status;
    if (type) query.type = type;

    const events = await CalendarEvent.find(query)
      .populate('post', 'title content type category')
      .populate('platforms.socialAccount', 'platform username displayName profilePicture')
      .sort({ startDate: 1 });

    res.json({ events });
  } catch (error) {
    console.error('Get calendar events error:', error);
    res.status(500).json({ message: 'Error fetching calendar events' });
  }
});

// @route   GET /api/calendar/events/upcoming
// @desc    Get upcoming events
// @access  Private
router.get('/events/upcoming', auth, async (req, res) => {
  try {
    const userId = req.user._id;
    const { limit = 10 } = req.query;

    const events = await CalendarEvent.getUpcomingEvents(userId, parseInt(limit));

    res.json({ events });
  } catch (error) {
    console.error('Get upcoming events error:', error);
    res.status(500).json({ message: 'Error fetching upcoming events' });
  }
});

// @route   POST /api/calendar/events
// @desc    Create calendar event
// @access  Private
router.post('/events', [
  auth,
  body('title').notEmpty().trim().withMessage('Title is required'),
  body('startDate').isISO8601().withMessage('Valid start date is required'),
  body('endDate').isISO8601().withMessage('Valid end date is required'),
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
      description,
      startDate,
      endDate,
      platforms,
      type = 'post',
      category = 'other',
      color = '#3B82F6',
      post,
      tags = [],
      notes
    } = req.body;

    const userId = req.user._id;

    // Validate social accounts belong to user
    const socialAccountIds = platforms.map(p => p.socialAccount);
    const socialAccounts = await SocialAccount.find({
      _id: { $in: socialAccountIds },
      user: userId,
      isActive: true
    });

    if (socialAccounts.length !== socialAccountIds.length) {
      return res.status(400).json({ message: 'Invalid social accounts' });
    }

    // Validate post belongs to user if provided
    if (post) {
      const postExists = await Post.findOne({
        _id: post,
        user: userId
      });

      if (!postExists) {
        return res.status(400).json({ message: 'Invalid post' });
      }
    }

    // Create calendar event
    const event = new CalendarEvent({
      user: userId,
      post,
      title,
      description,
      startDate: new Date(startDate),
      endDate: new Date(endDate),
      platforms: platforms.map(p => ({
        platform: p.platform,
        socialAccount: p.socialAccount,
        scheduledAt: new Date(startDate)
      })),
      type,
      category,
      color,
      tags,
      notes,
      status: 'draft'
    });

    await event.save();

    // Populate the created event
    await event.populate('post platforms.socialAccount');

    res.status(201).json({
      message: 'Calendar event created successfully',
      event
    });
  } catch (error) {
    console.error('Create calendar event error:', error);
    res.status(500).json({ message: 'Error creating calendar event' });
  }
});

// @route   PUT /api/calendar/events/:id
// @desc    Update calendar event
// @access  Private
router.put('/events/:id', [
  auth,
  body('title').optional().notEmpty().trim().withMessage('Title cannot be empty'),
  body('startDate').optional().isISO8601().withMessage('Valid start date is required'),
  body('endDate').optional().isISO8601().withMessage('Valid end date is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const event = await CalendarEvent.findOne({
      _id: req.params.id,
      user: req.user._id
    });

    if (!event) {
      return res.status(404).json({ message: 'Calendar event not found' });
    }

    // Don't allow editing completed events
    if (event.status === 'completed') {
      return res.status(400).json({ message: 'Cannot edit completed events' });
    }

    // Update event
    const updates = {};
    if (req.body.title) updates.title = req.body.title;
    if (req.body.description !== undefined) updates.description = req.body.description;
    if (req.body.startDate) updates.startDate = new Date(req.body.startDate);
    if (req.body.endDate) updates.endDate = new Date(req.body.endDate);
    if (req.body.type) updates.type = req.body.type;
    if (req.body.category) updates.category = req.body.category;
    if (req.body.color) updates.color = req.body.color;
    if (req.body.tags) updates.tags = req.body.tags;
    if (req.body.notes !== undefined) updates.notes = req.body.notes;
    if (req.body.status) updates.status = req.body.status;

    Object.assign(event, updates);
    await event.save();

    await event.populate('post platforms.socialAccount');

    res.json({
      message: 'Calendar event updated successfully',
      event
    });
  } catch (error) {
    console.error('Update calendar event error:', error);
    res.status(500).json({ message: 'Error updating calendar event' });
  }
});

// @route   DELETE /api/calendar/events/:id
// @desc    Delete calendar event
// @access  Private
router.delete('/events/:id', auth, async (req, res) => {
  try {
    const event = await CalendarEvent.findOne({
      _id: req.params.id,
      user: req.user._id
    });

    if (!event) {
      return res.status(404).json({ message: 'Calendar event not found' });
    }

    // Don't allow deleting completed events
    if (event.status === 'completed') {
      return res.status(400).json({ message: 'Cannot delete completed events' });
    }

    await CalendarEvent.findByIdAndDelete(req.params.id);

    res.json({ message: 'Calendar event deleted successfully' });
  } catch (error) {
    console.error('Delete calendar event error:', error);
    res.status(500).json({ message: 'Error deleting calendar event' });
  }
});

// @route   POST /api/calendar/events/:id/schedule
// @desc    Schedule calendar event
// @access  Private
router.post('/events/:id/schedule', [
  auth,
  body('startDate').isISO8601().withMessage('Valid start date is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const event = await CalendarEvent.findOne({
      _id: req.params.id,
      user: req.user._id
    });

    if (!event) {
      return res.status(404).json({ message: 'Calendar event not found' });
    }

    const startDate = new Date(req.body.startDate);
    
    if (startDate <= new Date()) {
      return res.status(400).json({ message: 'Scheduled date must be in the future' });
    }

    event.startDate = startDate;
    event.endDate = new Date(startDate.getTime() + 60 * 60 * 1000); // 1 hour duration
    event.status = 'scheduled';
    event.platforms.forEach(platform => {
      if (platform.status === 'draft') {
        platform.status = 'scheduled';
        platform.scheduledAt = startDate;
      }
    });

    await event.save();

    res.json({
      message: 'Calendar event scheduled successfully',
      event
    });
  } catch (error) {
    console.error('Schedule calendar event error:', error);
    res.status(500).json({ message: 'Error scheduling calendar event' });
  }
});

// @route   GET /api/calendar/events/ready-to-publish
// @desc    Get events ready for publishing
// @access  Private
router.get('/events/ready-to-publish', auth, async (req, res) => {
  try {
    const events = await CalendarEvent.getEventsToPublish();

    res.json({ events });
  } catch (error) {
    console.error('Get ready to publish events error:', error);
    res.status(500).json({ message: 'Error fetching ready to publish events' });
  }
});

// @route   GET /api/calendar/overview
// @desc    Get calendar overview data
// @access  Private
router.get('/overview', auth, async (req, res) => {
  try {
    const userId = req.user._id;
    const { month, year } = req.query;

    const currentDate = new Date();
    const targetMonth = month ? parseInt(month) - 1 : currentDate.getMonth();
    const targetYear = year ? parseInt(year) : currentDate.getFullYear();

    const startOfMonth = new Date(targetYear, targetMonth, 1);
    const endOfMonth = new Date(targetYear, targetMonth + 1, 0, 23, 59, 59);

    // Get events for the month
    const events = await CalendarEvent.find({
      user: userId,
      startDate: { $gte: startOfMonth, $lte: endOfMonth }
    }).populate('post platforms.socialAccount');

    // Get statistics
    const stats = {
      totalEvents: events.length,
      scheduledEvents: events.filter(e => e.status === 'scheduled').length,
      publishedEvents: events.filter(e => e.status === 'published').length,
      draftEvents: events.filter(e => e.status === 'draft').length,
      platformBreakdown: {
        twitter: 0,
        linkedin: 0,
        instagram: 0
      },
      categoryBreakdown: {}
    };

    // Calculate breakdowns
    events.forEach(event => {
      event.platforms.forEach(platform => {
        stats.platformBreakdown[platform.platform]++;
      });

      if (stats.categoryBreakdown[event.category]) {
        stats.categoryBreakdown[event.category]++;
      } else {
        stats.categoryBreakdown[event.category] = 1;
      }
    });

    // Get upcoming events (next 7 days)
    const upcomingStart = new Date();
    const upcomingEnd = new Date(upcomingStart.getTime() + 7 * 24 * 60 * 60 * 1000);

    const upcomingEvents = await CalendarEvent.find({
      user: userId,
      startDate: { $gte: upcomingStart, $lte: upcomingEnd },
      status: { $in: ['draft', 'scheduled'] }
    })
    .sort({ startDate: 1 })
    .limit(5)
    .populate('post platforms.socialAccount');

    res.json({
      events,
      stats,
      upcomingEvents,
      month: targetMonth + 1,
      year: targetYear
    });
  } catch (error) {
    console.error('Get calendar overview error:', error);
    res.status(500).json({ message: 'Error fetching calendar overview' });
  }
});

// @route   POST /api/calendar/events/:id/duplicate
// @desc    Duplicate calendar event
// @access  Private
router.post('/events/:id/duplicate', auth, async (req, res) => {
  try {
    const originalEvent = await CalendarEvent.findOne({
      _id: req.params.id,
      user: req.user._id
    });

    if (!originalEvent) {
      return res.status(404).json({ message: 'Calendar event not found' });
    }

    // Create duplicate
    const duplicatedEvent = new CalendarEvent({
      user: req.user._id,
      post: originalEvent.post,
      title: `${originalEvent.title} (Copy)`,
      description: originalEvent.description,
      startDate: new Date(originalEvent.startDate.getTime() + 24 * 60 * 60 * 1000), // Next day
      endDate: new Date(originalEvent.endDate.getTime() + 24 * 60 * 60 * 1000),
      platforms: originalEvent.platforms.map(p => ({
        platform: p.platform,
        socialAccount: p.socialAccount,
        scheduledAt: new Date(originalEvent.startDate.getTime() + 24 * 60 * 60 * 1000)
      })),
      type: originalEvent.type,
      category: originalEvent.category,
      color: originalEvent.color,
      tags: originalEvent.tags,
      notes: originalEvent.notes,
      status: 'draft'
    });

    await duplicatedEvent.save();
    await duplicatedEvent.populate('post platforms.socialAccount');

    res.status(201).json({
      message: 'Calendar event duplicated successfully',
      event: duplicatedEvent
    });
  } catch (error) {
    console.error('Duplicate calendar event error:', error);
    res.status(500).json({ message: 'Error duplicating calendar event' });
  }
});

module.exports = router;
