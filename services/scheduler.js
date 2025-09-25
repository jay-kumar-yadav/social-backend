const cron = require('node-cron');
const socialPostingService = require('./socialPosting');
const Analytics = require('../models/Analytics');
const Post = require('../models/Post');
const SocialAccount = require('../models/SocialAccount');

class SchedulerService {
  constructor() {
    this.jobs = new Map();
    this.isRunning = false;
  }

  start() {
    if (this.isRunning) {
      console.log('Scheduler is already running');
      return;
    }

    console.log('🚀 Starting scheduler service...');

    // Schedule posts every minute
    this.scheduleJob('publish-posts', '* * * * *', async () => {
      await this.publishScheduledPosts();
    });

    // Update analytics every hour
    this.scheduleJob('update-analytics', '0 * * * *', async () => {
      await this.updateAnalytics();
    });

    // Clean up old data daily at 2 AM
    this.scheduleJob('cleanup', '0 2 * * *', async () => {
      await this.cleanupOldData();
    });

    // Sync social account stats daily at 3 AM
    this.scheduleJob('sync-stats', '0 3 * * *', async () => {
      await this.syncSocialAccountStats();
    });

    this.isRunning = true;
    console.log('✅ Scheduler service started successfully');
  }

  stop() {
    if (!this.isRunning) {
      console.log('Scheduler is not running');
      return;
    }

    console.log('🛑 Stopping scheduler service...');

    // Stop all scheduled jobs
    for (const [name, task] of this.jobs) {
      task.stop();
      console.log(`Stopped job: ${name}`);
    }

    this.jobs.clear();
    this.isRunning = false;
    console.log('✅ Scheduler service stopped');
  }

  scheduleJob(name, cronExpression, callback) {
    try {
      const task = cron.schedule(cronExpression, callback, {
        scheduled: false,
        timezone: 'UTC'
      });

      this.jobs.set(name, task);
      task.start();
      console.log(`📅 Scheduled job: ${name} (${cronExpression})`);
    } catch (error) {
      console.error(`Error scheduling job ${name}:`, error);
    }
  }

  async publishScheduledPosts() {
    try {
      console.log('🔄 Checking for scheduled posts...');
      
      const results = await socialPostingService.publishScheduledPosts();
      
      if (results.length > 0) {
        console.log(`📤 Published ${results.length} posts:`, results);
      }
    } catch (error) {
      console.error('Error in publishScheduledPosts:', error);
    }
  }

  async updateAnalytics() {
    try {
      console.log('📊 Updating analytics...');
      
      // Get all published posts from the last 24 hours
      const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const posts = await Post.find({
        status: 'published',
        publishedAt: { $gte: yesterday }
      }).populate('platforms.socialAccount');

      for (const post of posts) {
        for (const platformPost of post.platforms) {
          if (platformPost.status === 'published' && platformPost.platformPostId) {
            await this.updatePostAnalytics(post, platformPost);
          }
        }
      }

      console.log(`📈 Updated analytics for ${posts.length} posts`);
    } catch (error) {
      console.error('Error updating analytics:', error);
    }
  }

  async updatePostAnalytics(post, platformPost) {
    try {
      const analytics = await Analytics.findOne({
        post: post._id,
        platform: platformPost.platform,
        platformPostId: platformPost.platformPostId
      });

      if (!analytics) {
        console.log(`No analytics record found for post ${post._id} on ${platformPost.platform}`);
        return;
      }

      // Fetch latest metrics from social media platform
      const metrics = await this.fetchPlatformMetrics(platformPost.platform, platformPost.platformPostId, platformPost.socialAccount);

      if (metrics) {
        await analytics.updateMetrics(metrics);
        await analytics.addTimeSeriesData(metrics);
        console.log(`Updated analytics for ${platformPost.platform} post ${platformPost.platformPostId}`);
      }
    } catch (error) {
      console.error(`Error updating analytics for post ${post._id}:`, error);
    }
  }

  async fetchPlatformMetrics(platform, postId, socialAccount) {
    try {
      switch (platform) {
        case 'twitter':
          return await this.fetchTwitterMetrics(postId, socialAccount);
        case 'linkedin':
          return await this.fetchLinkedInMetrics(postId, socialAccount);
        case 'instagram':
          return await this.fetchInstagramMetrics(postId, socialAccount);
        default:
          console.log(`Unsupported platform for metrics: ${platform}`);
          return null;
      }
    } catch (error) {
      console.error(`Error fetching ${platform} metrics:`, error);
      return null;
    }
  }

  async fetchTwitterMetrics(postId, socialAccount) {
    try {
      const { TwitterApi } = require('twitter-api-v2');
      
      const client = new TwitterApi({
        appKey: process.env.TWITTER_API_KEY,
        appSecret: process.env.TWITTER_API_SECRET,
        accessToken: socialAccount.accessToken,
        accessSecret: socialAccount.refreshToken
      });

      const tweet = await client.v2.singleTweet(postId, {
        'tweet.fields': ['public_metrics', 'non_public_metrics']
      });

      const metrics = tweet.data.public_metrics;
      return {
        likes: metrics.like_count || 0,
        shares: metrics.retweet_count || 0,
        comments: metrics.reply_count || 0,
        impressions: metrics.impression_count || 0
      };
    } catch (error) {
      console.error('Error fetching Twitter metrics:', error);
      return null;
    }
  }

  async fetchLinkedInMetrics(postId, socialAccount) {
    try {
      // LinkedIn API doesn't provide detailed metrics for individual posts
      // This would require LinkedIn Marketing API access
      console.log('LinkedIn metrics not available with current API access');
      return null;
    } catch (error) {
      console.error('Error fetching LinkedIn metrics:', error);
      return null;
    }
  }

  async fetchInstagramMetrics(postId, socialAccount) {
    try {
      // Instagram Basic Display API doesn't provide metrics
      // This would require Instagram Graph API with business account
      console.log('Instagram metrics not available with current API access');
      return null;
    } catch (error) {
      console.error('Error fetching Instagram metrics:', error);
      return null;
    }
  }

  async syncSocialAccountStats() {
    try {
      console.log('🔄 Syncing social account stats...');
      
      const socialAccounts = await SocialAccount.find({ isActive: true });

      for (const account of socialAccounts) {
        try {
          await this.updateSocialAccountStats(account);
        } catch (error) {
          console.error(`Error updating stats for ${account.platform} account ${account.username}:`, error);
        }
      }

      console.log(`📊 Synced stats for ${socialAccounts.length} social accounts`);
    } catch (error) {
      console.error('Error syncing social account stats:', error);
    }
  }

  async updateSocialAccountStats(socialAccount) {
    try {
      let stats = {};

      switch (socialAccount.platform) {
        case 'twitter':
          stats = await this.fetchTwitterAccountStats(socialAccount);
          break;
        case 'linkedin':
          stats = await this.fetchLinkedInAccountStats(socialAccount);
          break;
        case 'instagram':
          stats = await this.fetchInstagramAccountStats(socialAccount);
          break;
      }

      if (Object.keys(stats).length > 0) {
        socialAccount.stats = { ...socialAccount.stats, ...stats, lastUpdated: new Date() };
        await socialAccount.save();
        console.log(`Updated stats for ${socialAccount.platform} account ${socialAccount.username}`);
      }
    } catch (error) {
      console.error(`Error updating account stats for ${socialAccount.platform}:`, error);
    }
  }

  async fetchTwitterAccountStats(socialAccount) {
    try {
      const { TwitterApi } = require('twitter-api-v2');
      
      const client = new TwitterApi({
        appKey: process.env.TWITTER_API_KEY,
        appSecret: process.env.TWITTER_API_SECRET,
        accessToken: socialAccount.accessToken,
        accessSecret: socialAccount.refreshToken
      });

      const user = await client.v2.me({
        'user.fields': ['public_metrics']
      });

      const metrics = user.data.public_metrics;
      return {
        followers: metrics.followers_count || 0,
        following: metrics.following_count || 0,
        posts: metrics.tweet_count || 0
      };
    } catch (error) {
      console.error('Error fetching Twitter account stats:', error);
      return {};
    }
  }

  async fetchLinkedInAccountStats(socialAccount) {
    try {
      // LinkedIn API doesn't provide follower count in basic access
      console.log('LinkedIn account stats not available with current API access');
      return {};
    } catch (error) {
      console.error('Error fetching LinkedIn account stats:', error);
      return {};
    }
  }

  async fetchInstagramAccountStats(socialAccount) {
    try {
      // Instagram Basic Display API doesn't provide follower count
      console.log('Instagram account stats not available with current API access');
      return {};
    } catch (error) {
      console.error('Error fetching Instagram account stats:', error);
      return {};
    }
  }

  async cleanupOldData() {
    try {
      console.log('🧹 Cleaning up old data...');
      
      // Delete analytics data older than 1 year
      const oneYearAgo = new Date(Date.now() - 365 * 24 * 60 * 60 * 1000);
      const deletedAnalytics = await Analytics.deleteMany({
        createdAt: { $lt: oneYearAgo }
      });

      // Delete archived posts older than 6 months
      const sixMonthsAgo = new Date(Date.now() - 180 * 24 * 60 * 60 * 1000);
      const deletedPosts = await Post.deleteMany({
        status: 'archived',
        updatedAt: { $lt: sixMonthsAgo }
      });

      console.log(`🗑️ Cleaned up ${deletedAnalytics.deletedCount} analytics records and ${deletedPosts.deletedCount} archived posts`);
    } catch (error) {
      console.error('Error cleaning up old data:', error);
    }
  }

  getStatus() {
    return {
      isRunning: this.isRunning,
      jobs: Array.from(this.jobs.keys()),
      jobCount: this.jobs.size
    };
  }
}

module.exports = new SchedulerService();
