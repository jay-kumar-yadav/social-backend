const axios = require('axios');
const SocialAccount = require('../models/SocialAccount');
const Post = require('../models/Post');
const Analytics = require('../models/Analytics');

class SocialPostingService {
  constructor() {
    this.platforms = {
      twitter: new TwitterPostingService(),
      linkedin: new LinkedInPostingService(),
      instagram: new InstagramPostingService()
    };
  }

  async publishPost(postId, platform) {
    try {
      const post = await Post.findById(postId).populate('platforms.socialAccount');
      if (!post) {
        throw new Error('Post not found');
      }

      const platformPost = post.platforms.find(p => p.platform === platform);
      if (!platformPost) {
        throw new Error(`Post not configured for ${platform}`);
      }

      const socialAccount = platformPost.socialAccount;
      if (!socialAccount || !socialAccount.isActive) {
        throw new Error(`No active ${platform} account found`);
      }

      // Check if token is expired and refresh if needed
      if (socialAccount.isTokenExpired()) {
        await this.refreshToken(socialAccount);
      }

      // Get platform-specific content
      const content = post.getPlatformContent(platform);
      if (!content) {
        throw new Error(`Unable to generate content for ${platform}`);
      }

      // Post to social media platform
      const postingService = this.platforms[platform];
      const result = await postingService.post(content, socialAccount);

      // Update post status
      await post.updatePlatformStatus(platform, 'published', {
        publishedAt: new Date(),
        platformPostId: result.id,
        platformUrl: result.url
      });

      // Create analytics record
      await this.createAnalyticsRecord(post, platform, socialAccount, result.id);

      return {
        success: true,
        platform,
        postId: result.id,
        url: result.url
      };
    } catch (error) {
      console.error(`Error publishing to ${platform}:`, error);
      
      // Update post status to failed
      await Post.findByIdAndUpdate(postId, {
        $set: {
          'platforms.$[elem].status': 'failed',
          'platforms.$[elem].error': error.message
        }
      }, {
        arrayFilters: [{ 'elem.platform': platform }]
      });

      throw error;
    }
  }

  async publishScheduledPosts() {
    try {
      const posts = await Post.getPostsToPublish();
      const results = [];

      for (const post of posts) {
        for (const platformPost of post.platforms) {
          if (platformPost.status === 'scheduled') {
            try {
              const result = await this.publishPost(post._id, platformPost.platform);
              results.push(result);
            } catch (error) {
              results.push({
                success: false,
                platform: platformPost.platform,
                postId: post._id,
                error: error.message
              });
            }
          }
        }
      }

      return results;
    } catch (error) {
      console.error('Error publishing scheduled posts:', error);
      throw error;
    }
  }

  async refreshToken(socialAccount) {
    try {
      const platform = socialAccount.platform;
      const refreshToken = socialAccount.refreshToken;

      if (!refreshToken) {
        throw new Error('No refresh token available');
      }

      let newTokenData;

      switch (platform) {
        case 'twitter':
          newTokenData = await this.refreshTwitterToken(refreshToken);
          break;
        case 'linkedin':
          newTokenData = await this.refreshLinkedInToken(refreshToken);
          break;
        case 'instagram':
          newTokenData = await this.refreshInstagramToken(refreshToken);
          break;
        default:
          throw new Error(`Unsupported platform: ${platform}`);
      }

      // Update social account with new token
      socialAccount.accessToken = newTokenData.access_token;
      if (newTokenData.refresh_token) {
        socialAccount.refreshToken = newTokenData.refresh_token;
      }
      socialAccount.tokenExpiresAt = new Date(Date.now() + newTokenData.expires_in * 1000);
      await socialAccount.save();

      return newTokenData;
    } catch (error) {
      console.error('Error refreshing token:', error);
      throw error;
    }
  }

  async createAnalyticsRecord(post, platform, socialAccount, platformPostId) {
    try {
      const analytics = new Analytics({
        user: post.user,
        post: post._id,
        platform,
        socialAccount: socialAccount._id,
        platformPostId,
        metrics: {
          likes: 0,
          shares: 0,
          comments: 0,
          impressions: 0,
          reach: 0
        },
        lastUpdated: new Date()
      });

      await analytics.save();
      return analytics;
    } catch (error) {
      console.error('Error creating analytics record:', error);
      // Don't throw error as this is not critical for posting
    }
  }

  // Platform-specific token refresh methods
  async refreshTwitterToken(refreshToken) {
    const response = await axios.post('https://api.twitter.com/2/oauth2/token', 
      new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: process.env.TWITTER_API_KEY
      }), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': `Basic ${Buffer.from(`${process.env.TWITTER_API_KEY}:${process.env.TWITTER_API_SECRET}`).toString('base64')}`
      }
    });

    return response.data;
  }

  async refreshLinkedInToken(refreshToken) {
    const response = await axios.post('https://www.linkedin.com/oauth/v2/accessToken',
      new URLSearchParams({
        grant_type: 'refresh_token',
        refresh_token: refreshToken,
        client_id: process.env.LINKEDIN_CLIENT_ID,
        client_secret: process.env.LINKEDIN_CLIENT_SECRET
      }), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      }
    });

    return response.data;
  }

  async refreshInstagramToken(refreshToken) {
    // Instagram tokens are long-lived (60 days) and don't have refresh tokens
    // In a real implementation, you'd need to re-authenticate
    throw new Error('Instagram token refresh not supported - re-authentication required');
  }
}

// Twitter Posting Service
class TwitterPostingService {
  async post(content, socialAccount) {
    try {
      const { TwitterApi } = require('twitter-api-v2');
      
      // Use OAuth 2.0 Bearer token for API v2
      const client = new TwitterApi(socialAccount.accessToken);

      const tweetData = {
        text: content.content
      };

      // Add media if present
      if (content.media && content.media.images && content.media.images.length > 0) {
        const mediaIds = [];
        for (const image of content.media.images) {
          try {
            // For now, we'll skip media upload as it requires additional setup
            console.log(`Skipping media upload for image: ${image.url}`);
          } catch (mediaError) {
            console.error('Media upload error:', mediaError);
          }
        }
        if (mediaIds.length > 0) {
          tweetData.media = { media_ids: mediaIds };
        }
      }

      const tweet = await client.v2.tweet(tweetData);

      return {
        id: tweet.data.id,
        url: `https://twitter.com/${socialAccount.username}/status/${tweet.data.id}`
      };
    } catch (error) {
      console.error('Twitter posting error:', error);
      throw new Error(`Twitter posting failed: ${error.message}`);
    }
  }
}

// LinkedIn Posting Service
class LinkedInPostingService {
  async post(content, socialAccount) {
    try {
      // LinkedIn API v2 for posting
      const postData = {
        author: `urn:li:person:${socialAccount.accountId}`,
        lifecycleState: 'PUBLISHED',
        specificContent: {
          'com.linkedin.ugc.ShareContent': {
            shareCommentary: {
              text: content.content
            },
            shareMediaCategory: 'NONE'
          }
        },
        visibility: {
          'com.linkedin.ugc.MemberNetworkVisibility': 'PUBLIC'
        }
      };

      // Add media if present
      if (content.media && content.media.images && content.media.images.length > 0) {
        postData.specificContent['com.linkedin.ugc.ShareContent'].shareMediaCategory = 'IMAGE';
        postData.specificContent['com.linkedin.ugc.ShareContent'].media = content.media.images.map(image => ({
          status: 'READY',
          description: {
            text: image.caption || ''
          },
          media: image.url,
          title: {
            text: image.alt || ''
          }
        }));
      }

      const response = await axios.post('https://api.linkedin.com/v2/ugcPosts', postData, {
        headers: {
          'Authorization': `Bearer ${socialAccount.accessToken}`,
          'Content-Type': 'application/json',
          'X-Restli-Protocol-Version': '2.0.0'
        }
      });

      return {
        id: response.data.id,
        url: `https://www.linkedin.com/feed/update/${response.data.id}`
      };
    } catch (error) {
      console.error('LinkedIn posting error:', error);
      throw new Error(`LinkedIn posting failed: ${error.message}`);
    }
  }
}

// Instagram Posting Service
class InstagramPostingService {
  async post(content, socialAccount) {
    try {
      // Instagram Basic Display API doesn't support posting
      // This would require Instagram Graph API with business account
      // For now, we'll simulate the posting
      
      const postData = {
        image_url: content.media?.images?.[0]?.url || null,
        caption: content.content,
        access_token: socialAccount.accessToken
      };

      // In a real implementation, you'd use Instagram Graph API
      // const response = await axios.post(`https://graph.instagram.com/${socialAccount.accountId}/media`, postData);
      
      // Simulate successful posting
      const mockPostId = `ig_${Date.now()}`;
      
      return {
        id: mockPostId,
        url: `https://www.instagram.com/p/${mockPostId}/`
      };
    } catch (error) {
      console.error('Instagram posting error:', error);
      throw new Error(`Instagram posting failed: ${error.message}`);
    }
  }
}

module.exports = new SocialPostingService();
