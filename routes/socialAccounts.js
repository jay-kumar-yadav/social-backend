const express = require('express');
const { body, validationResult } = require('express-validator');
const SocialAccount = require('../models/SocialAccount');
const { auth } = require('../middleware/auth');
const axios = require('axios');

const router = express.Router();

// @route   GET /api/social-accounts
// @desc    Get user's connected social accounts
// @access  Private
router.get('/', auth, async (req, res) => {
  try {
    const accounts = await SocialAccount.find({
      user: req.user._id,
      isActive: true
    }).select('-accessToken -refreshToken');

    res.json({ accounts });
  } catch (error) {
    console.error('Get social accounts error:', error);
    res.status(500).json({ message: 'Error fetching social accounts' });
  }
});

// @route   POST /api/social-accounts/connect
// @desc    Connect a new social media account
// @access  Private
router.post('/connect', [
  auth,
  body('platform').isIn(['twitter', 'linkedin', 'instagram']).withMessage('Invalid platform'),
  body('accountId').notEmpty().withMessage('Account ID is required'),
  body('username').notEmpty().withMessage('Username is required'),
  body('accessToken').notEmpty().withMessage('Access token is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const {
      platform,
      accountId,
      username,
      displayName,
      profilePicture,
      accessToken,
      refreshToken,
      tokenExpiresAt
    } = req.body;

    // Check if account already exists
    const existingAccount = await SocialAccount.findOne({
      user: req.user._id,
      platform
    });

    if (existingAccount) {
      return res.status(400).json({ message: `${platform} account already connected` });
    }

    // Create new social account
    const socialAccount = new SocialAccount({
      user: req.user._id,
      platform,
      accountId,
      username,
      displayName,
      profilePicture,
      accessToken,
      refreshToken,
      tokenExpiresAt,
      lastSync: new Date()
    });

    await socialAccount.save();

    res.status(201).json({
      message: `${platform} account connected successfully`,
      account: {
        id: socialAccount._id,
        platform: socialAccount.platform,
        username: socialAccount.username,
        displayName: socialAccount.displayName,
        profilePicture: socialAccount.profilePicture,
        isActive: socialAccount.isActive
      }
    });
  } catch (error) {
    console.error('Connect social account error:', error);
    res.status(500).json({ message: 'Error connecting social account' });
  }
});

// @route   PUT /api/social-accounts/:id
// @desc    Update social account settings
// @access  Private
router.put('/:id', [
  auth,
  body('settings.autoPost').optional().isBoolean().withMessage('Auto post must be boolean'),
  body('settings.postingHours.start').optional().isString().withMessage('Start time must be string'),
  body('settings.postingHours.end').optional().isString().withMessage('End time must be string'),
  body('settings.maxPostsPerDay').optional().isInt({ min: 1, max: 10 }).withMessage('Max posts per day must be 1-10')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const account = await SocialAccount.findOne({
      _id: req.params.id,
      user: req.user._id
    });

    if (!account) {
      return res.status(404).json({ message: 'Social account not found' });
    }

    // Update settings
    if (req.body.settings) {
      account.settings = { ...account.settings, ...req.body.settings };
    }

    await account.save();

    res.json({
      message: 'Account settings updated successfully',
      account: {
        id: account._id,
        platform: account.platform,
        username: account.username,
        settings: account.settings
      }
    });
  } catch (error) {
    console.error('Update social account error:', error);
    res.status(500).json({ message: 'Error updating social account' });
  }
});

// @route   DELETE /api/social-accounts/:id
// @desc    Disconnect social account
// @access  Private
router.delete('/:id', auth, async (req, res) => {
  try {
    const account = await SocialAccount.findOne({
      _id: req.params.id,
      user: req.user._id
    });

    if (!account) {
      return res.status(404).json({ message: 'Social account not found' });
    }

    // Deactivate account instead of deleting
    account.isActive = false;
    await account.save();

    res.json({ message: `${account.platform} account disconnected successfully` });
  } catch (error) {
    console.error('Disconnect social account error:', error);
    res.status(500).json({ message: 'Error disconnecting social account' });
  }
});

// @route   GET /api/social-accounts/:id/stats
// @desc    Get social account statistics
// @access  Private
router.get('/:id/stats', auth, async (req, res) => {
  try {
    const account = await SocialAccount.findOne({
      _id: req.params.id,
      user: req.user._id
    }).select('-accessToken -refreshToken');

    if (!account) {
      return res.status(404).json({ message: 'Social account not found' });
    }

    res.json({
      stats: account.stats,
      platform: account.platform,
      username: account.username
    });
  } catch (error) {
    console.error('Get social account stats error:', error);
    res.status(500).json({ message: 'Error fetching account statistics' });
  }
});

// @route   POST /api/social-accounts/:id/sync
// @desc    Sync social account data
// @access  Private
router.post('/:id/sync', auth, async (req, res) => {
  try {
    const account = await SocialAccount.findOne({
      _id: req.params.id,
      user: req.user._id
    });

    if (!account) {
      return res.status(404).json({ message: 'Social account not found' });
    }

    // Update last sync time
    account.lastSync = new Date();
    await account.save();

    // Here you would implement actual API calls to sync data
    // For now, we'll just return success
    res.json({
      message: 'Account synced successfully',
      lastSync: account.lastSync
    });
  } catch (error) {
    console.error('Sync social account error:', error);
    res.status(500).json({ message: 'Error syncing social account' });
  }
});

// @route   GET /api/social-accounts/oauth/:platform
// @desc    Initiate OAuth flow for social media platform
// @access  Private
router.get('/oauth/:platform', auth, async (req, res) => {
  try {
    const { platform } = req.params;
    const userId = req.user._id;

    let authUrl;
    let state = `${userId}_${Date.now()}`;

    switch (platform) {
      case 'twitter':
        if (!process.env.TWITTER_API_KEY || !process.env.TWITTER_API_SECRET) {
          return res.status(400).json({ 
            message: 'Twitter API keys not configured. Please add TWITTER_API_KEY and TWITTER_API_SECRET to your .env file.',
            error: 'MISSING_API_KEYS'
          });
        }
        // Use Twitter OAuth 2.0 with PKCE flow
        const redirectUri = process.env.TWITTER_REDIRECT_URI || 'http://localhost:5000/auth/callback/twitter';
        console.log('Twitter OAuth redirect URI:', redirectUri);
        authUrl = `https://twitter.com/i/oauth2/authorize?` +
          `response_type=code&` +
          `client_id=${process.env.TWITTER_API_KEY}&` +
          `redirect_uri=${encodeURIComponent(redirectUri)}&` +
          `scope=tweet.read%20tweet.write%20users.read%20offline.access&` +
          `state=${state}&` +
          `code_challenge=challenge&` +
          `code_challenge_method=plain`;
        break;

      case 'linkedin':
        if (!process.env.LINKEDIN_CLIENT_ID || !process.env.LINKEDIN_CLIENT_SECRET) {
          return res.status(400).json({ 
            message: 'LinkedIn API keys not configured. Please add LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET to your .env file.',
            error: 'MISSING_API_KEYS'
          });
        }
        // LinkedIn OAuth 2.0 flow - use the redirect URI from your .env
        authUrl = `https://www.linkedin.com/oauth/v2/authorization?` +
          `response_type=code&` +
          `client_id=${process.env.LINKEDIN_CLIENT_ID}&` +
          `redirect_uri=${encodeURIComponent(process.env.LINKEDIN_REDIRECT_URI || 'http://localhost:5000/api/auth/linkedin/callback')}&` +
          `scope=openid%20profile%20email&` +
          `state=${state}`;
        break;

      case 'instagram':
        if (!process.env.INSTAGRAM_APP_ID || !process.env.INSTAGRAM_APP_SECRET) {
          return res.status(400).json({ 
            message: 'Instagram API keys not configured. Please add INSTAGRAM_APP_ID and INSTAGRAM_APP_SECRET to your .env file.',
            error: 'MISSING_API_KEYS'
          });
        }
        
        // Instagram Basic Display API OAuth flow - use the redirect URI from your .env
        authUrl = `https://api.instagram.com/oauth/authorize?` +
          `client_id=${process.env.INSTAGRAM_APP_ID}&` +
          `redirect_uri=${encodeURIComponent(process.env.INSTAGRAM_REDIRECT_URI || 'http://localhost:5000/api/auth/instagram/callback')}&` +
          `scope=user_profile,user_media&` +
          `response_type=code&` +
          `state=${state}`;
        break;

      default:
        return res.status(400).json({ message: 'Unsupported platform' });
    }

    // Check if account already exists for this user and platform
    const existingAccount = await SocialAccount.findOne({
      user: userId,
      platform: platform,
      isActive: true
    });

    if (existingAccount) {
      return res.status(400).json({ 
        message: `${platform} account is already connected. Please disconnect it first if you want to reconnect.`,
        error: 'ACCOUNT_EXISTS'
      });
    }

    res.json({ authUrl, state });
  } catch (error) {
    console.error('OAuth initiation error:', error);
    res.status(500).json({ message: 'Error initiating OAuth flow' });
  }
});

// @route   POST /api/social-accounts/oauth/:platform/callback
// @desc    Handle OAuth callback and save account
// @access  Private
router.post('/oauth/:platform/callback', auth, async (req, res) => {
  try {
    const { platform } = req.params;
    const { code, state } = req.body;
    const userId = req.user._id;

    if (!code) {
      return res.status(400).json({ message: 'Authorization code is required' });
    }

    let accountData;

    switch (platform) {
      case 'twitter':
        accountData = await handleTwitterCallback(code);
        break;
      case 'linkedin':
        accountData = await handleLinkedInCallback(code);
        break;
      case 'instagram':
        accountData = await handleInstagramCallback(code);
        break;
      default:
        return res.status(400).json({ message: 'Unsupported platform' });
    }

    // Check if account already exists
    const existingAccount = await SocialAccount.findOne({
      user: userId,
      platform,
      accountId: accountData.accountId
    });

    if (existingAccount) {
      // Update existing account
      existingAccount.accessToken = accountData.accessToken;
      existingAccount.refreshToken = accountData.refreshToken;
      existingAccount.tokenExpiresAt = accountData.tokenExpiresAt;
      existingAccount.isActive = true;
      await existingAccount.save();
    } else {
      // Create new account
      const socialAccount = new SocialAccount({
        user: userId,
        platform,
        accountId: accountData.accountId,
        username: accountData.username,
        displayName: accountData.displayName,
        profilePicture: accountData.profilePicture,
        accessToken: accountData.accessToken,
        refreshToken: accountData.refreshToken,
        tokenExpiresAt: accountData.tokenExpiresAt,
        lastSync: new Date()
      });

      await socialAccount.save();
    }

    res.json({
      message: `${platform} account connected successfully`,
      platform,
      username: accountData.username
    });
  } catch (error) {
    console.error('OAuth callback error:', error);
    res.status(500).json({ message: 'Error processing OAuth callback' });
  }
});

// Helper functions for OAuth callbacks
async function handleTwitterCallback(code) {
  try {
    // Exchange code for access token using Twitter OAuth 2.0
    const tokenResponse = await axios.post('https://api.twitter.com/2/oauth2/token', 
      new URLSearchParams({
        code,
        grant_type: 'authorization_code',
        client_id: process.env.TWITTER_API_KEY,
        redirect_uri: process.env.TWITTER_REDIRECT_URI || 'http://localhost:5000/auth/callback/twitter',
        code_verifier: 'challenge'
      }), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': `Basic ${Buffer.from(`${process.env.TWITTER_API_KEY}:${process.env.TWITTER_API_SECRET}`).toString('base64')}`
      }
    });

    const { access_token, refresh_token, expires_in } = tokenResponse.data;

    // Get user info
    const userResponse = await axios.get('https://api.twitter.com/2/users/me', {
      headers: {
        'Authorization': `Bearer ${access_token}`
      }
    });

    const user = userResponse.data.data;

    return {
      accountId: user.id,
      username: user.username,
      displayName: user.name,
      profilePicture: user.profile_image_url,
      accessToken: access_token,
      refreshToken: refresh_token,
      tokenExpiresAt: new Date(Date.now() + expires_in * 1000)
    };
  } catch (error) {
    console.error('Twitter OAuth error:', error.response?.data || error.message);
    throw new Error(`Twitter OAuth failed: ${error.response?.data?.detail || error.message}`);
  }
}

async function handleLinkedInCallback(code) {
  try {
    // Exchange code for access token - LinkedIn requires form data
    const tokenResponse = await axios.post('https://www.linkedin.com/oauth/v2/accessToken', 
      new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        client_id: process.env.LINKEDIN_CLIENT_ID,
        client_secret: process.env.LINKEDIN_CLIENT_SECRET,
        redirect_uri: process.env.LINKEDIN_REDIRECT_URI || 'http://localhost:5000/api/auth/linkedin/callback'
      }), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      }
    });

    const { access_token, expires_in } = tokenResponse.data;

    // Get user profile using new LinkedIn API
    const profileResponse = await axios.get('https://api.linkedin.com/v2/userinfo', {
      headers: {
        'Authorization': `Bearer ${access_token}`
      }
    });

    const profile = profileResponse.data;

    return {
      accountId: profile.sub || profile.id,
      username: profile.preferred_username || profile.sub || profile.id,
      displayName: profile.name || `${profile.given_name || ''} ${profile.family_name || ''}`.trim(),
      profilePicture: profile.picture || null,
      accessToken: access_token,
      refreshToken: null,
      tokenExpiresAt: new Date(Date.now() + expires_in * 1000)
    };
  } catch (error) {
    console.error('LinkedIn OAuth error:', error.response?.data || error.message);
    throw new Error(`LinkedIn OAuth failed: ${error.response?.data?.error_description || error.message}`);
  }
}

async function handleInstagramCallback(code) {
  try {
    // Exchange code for access token - Instagram requires form data
    const tokenResponse = await axios.post('https://api.instagram.com/oauth/access_token', 
      new URLSearchParams({
        client_id: process.env.INSTAGRAM_APP_ID,
        client_secret: process.env.INSTAGRAM_APP_SECRET,
        grant_type: 'authorization_code',
        redirect_uri: process.env.INSTAGRAM_REDIRECT_URI || 'http://localhost:5000/api/auth/instagram/callback',
        code
      }), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      }
    });

    const { access_token, user_id } = tokenResponse.data;

    // Get user info using Instagram Basic Display API
    const userResponse = await axios.get(`https://graph.instagram.com/${user_id}`, {
      params: {
        fields: 'id,username,account_type,media_count',
        access_token
      }
    });

    const user = userResponse.data;

    return {
      accountId: user.id,
      username: user.username,
      displayName: user.username,
      profilePicture: null,
      accessToken: access_token,
      refreshToken: null,
      tokenExpiresAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000) // 60 days
    };
  } catch (error) {
    console.error('Instagram OAuth error:', error.response?.data || error.message);
    throw new Error(`Instagram OAuth failed: ${error.response?.data?.error_message || error.message}`);
  }
}

module.exports = router;
