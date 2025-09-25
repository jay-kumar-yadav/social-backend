const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 5000;

// Security middleware
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:5173',
  credentials: true
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100 // limit each IP to 100 requests per windowMs
});
app.use(limiter);

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// MongoDB connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/ai-social-platform', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
})
.then(() => console.log('✅ MongoDB connected successfully'))
.catch(err => console.error('❌ MongoDB connection error:', err));

// Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/social-accounts', require('./routes/socialAccounts'));
app.use('/api/chatbot', require('./routes/chatbot'));
app.use('/api/posts', require('./routes/posts'));
app.use('/api/calendar', require('./routes/calendar'));
app.use('/api/analytics', require('./routes/analytics'));

// Test routes (only in development)
if (process.env.NODE_ENV === 'development') {
  app.use('/api/test', require('./routes/test'));
}

// Serve uploaded files
app.use('/uploads', express.static('uploads'));

// OAuth callback routes (mounted at root level)
const SocialAccount = require('./models/SocialAccount');
const axios = require('axios');

// LinkedIn OAuth callback handler
app.get('/api/auth/linkedin/callback', async (req, res) => {
  try {
    const { code, state, error, error_description } = req.query;
    
    console.log('LinkedIn callback received:', { code: !!code, state, error, error_description });
    
    // Check for OAuth errors
    if (error) {
      console.error('LinkedIn OAuth error:', error, error_description);
      return res.redirect(`${process.env.FRONTEND_URL}/dashboard?error=linkedin_oauth_error&details=${encodeURIComponent(error_description || error)}`);
    }
    
    if (!code) {
      console.error('No authorization code received from LinkedIn');
      return res.redirect(`${process.env.FRONTEND_URL}/dashboard?error=no_code`);
    }

    // Extract user ID from state
    const userId = state ? state.split('_')[0] : null;
    
    if (!userId) {
      console.error('Invalid or missing state parameter:', state);
      return res.redirect(`${process.env.FRONTEND_URL}/dashboard?error=invalid_state`);
    }

    // Exchange code for access token - LinkedIn requires form data
    console.log('Exchanging code for access token...');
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

    console.log('Token response received:', { status: tokenResponse.status, hasAccessToken: !!tokenResponse.data.access_token });
    const { access_token, expires_in } = tokenResponse.data;

    if (!access_token) {
      console.error('No access token received from LinkedIn');
      return res.redirect(`${process.env.FRONTEND_URL}/dashboard?error=no_access_token`);
    }

    // Get user profile using new LinkedIn API
    console.log('Fetching user profile...');
    const profileResponse = await axios.get('https://api.linkedin.com/v2/userinfo', {
      headers: {
        'Authorization': `Bearer ${access_token}`
      }
    });

    console.log('Profile response received:', { status: profileResponse.status, hasProfile: !!profileResponse.data });
    const profile = profileResponse.data;

    // Check if LinkedIn account already exists for this user
    let socialAccount = await SocialAccount.findOne({
      user: userId,
      platform: 'linkedin'
    });

    if (socialAccount) {
      // Update existing account
      socialAccount.accountId = profile.sub || profile.id;
      socialAccount.username = profile.preferred_username || profile.sub || profile.id;
      socialAccount.displayName = profile.name || `${profile.given_name || ''} ${profile.family_name || ''}`.trim();
      socialAccount.profilePicture = profile.picture || null;
      socialAccount.accessToken = access_token;
      socialAccount.refreshToken = null;
      socialAccount.tokenExpiresAt = new Date(Date.now() + expires_in * 1000);
      socialAccount.isActive = true;
      socialAccount.connectedAt = new Date();
      
      await socialAccount.save();
      console.log('Updated existing LinkedIn account');
    } else {
      // Create new social account
      socialAccount = new SocialAccount({
        user: userId,
        platform: 'linkedin',
        accountId: profile.sub || profile.id,
        username: profile.preferred_username || profile.sub || profile.id,
        displayName: profile.name || `${profile.given_name || ''} ${profile.family_name || ''}`.trim(),
        profilePicture: profile.picture || null,
        accessToken: access_token,
        refreshToken: null,
        tokenExpiresAt: new Date(Date.now() + expires_in * 1000),
        isActive: true,
        connectedAt: new Date()
      });

      await socialAccount.save();
      console.log('Created new LinkedIn account');
    }

    // Redirect to frontend with success
    res.redirect(`${process.env.FRONTEND_URL}/dashboard?success=linkedin_connected`);
  } catch (error) {
    console.error('LinkedIn callback error:', error);
    console.error('Error details:', {
      message: error.message,
      response: error.response?.data,
      status: error.response?.status
    });
    
    let errorMessage = 'linkedin_failed';
    if (error.response?.data?.error) {
      errorMessage = `linkedin_${error.response.data.error}`;
    }
    
    res.redirect(`${process.env.FRONTEND_URL}/dashboard?error=${errorMessage}&details=${encodeURIComponent(error.message)}`);
  }
});

// Instagram OAuth callback handler
app.get('/api/auth/instagram/callback', async (req, res) => {
  try {
    const { code, state } = req.query;
    
    if (!code) {
      return res.redirect(`${process.env.FRONTEND_URL}/dashboard?error=no_code`);
    }

    // Extract user ID from state
    const userId = state.split('_')[0];
    
    if (!userId) {
      return res.redirect(`${process.env.FRONTEND_URL}/dashboard?error=invalid_state`);
    }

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

    // Check if Instagram account already exists for this user
    let socialAccount = await SocialAccount.findOne({
      user: userId,
      platform: 'instagram'
    });

    if (socialAccount) {
      // Update existing account
      socialAccount.accountId = user.id;
      socialAccount.username = user.username;
      socialAccount.displayName = user.username;
      socialAccount.profilePicture = null;
      socialAccount.accessToken = access_token;
      socialAccount.refreshToken = null;
      socialAccount.tokenExpiresAt = new Date(Date.now() + 60 * 24 * 60 * 60 * 1000); // 60 days
      socialAccount.isActive = true;
      socialAccount.connectedAt = new Date();
      
      await socialAccount.save();
      console.log('Updated existing Instagram account');
    } else {
      // Create new social account
      socialAccount = new SocialAccount({
        user: userId,
        platform: 'instagram',
        accountId: user.id,
        username: user.username,
        displayName: user.username,
        profilePicture: null,
        accessToken: access_token,
        refreshToken: null,
        tokenExpiresAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000), // 60 days
        isActive: true,
        connectedAt: new Date()
      });

      await socialAccount.save();
      console.log('Created new Instagram account');
    }

    // Redirect to frontend with success
    res.redirect(`${process.env.FRONTEND_URL}/dashboard?success=instagram_connected`);
  } catch (error) {
    console.error('Instagram callback error:', error);
    res.redirect(`${process.env.FRONTEND_URL}/dashboard?error=instagram_failed`);
  }
});

// Twitter OAuth callback handler
app.get('/auth/callback/twitter', async (req, res) => {
  try {
    const { code, state, error, error_description } = req.query;
    
    console.log('Twitter callback received:', { code: !!code, state, error, error_description });
    
    // Check for OAuth errors
    if (error) {
      console.error('Twitter OAuth error:', error, error_description);
      return res.redirect(`${process.env.FRONTEND_URL}/dashboard?error=twitter_oauth_error&details=${encodeURIComponent(error_description || error)}`);
    }
    
    if (!code) {
      console.error('No authorization code received from Twitter');
      return res.redirect(`${process.env.FRONTEND_URL}/dashboard?error=no_code`);
    }

    // Extract user ID from state
    const userId = state ? state.split('_')[0] : null;
    
    if (!userId) {
      console.error('Invalid or missing state parameter:', state);
      return res.redirect(`${process.env.FRONTEND_URL}/dashboard?error=invalid_state`);
    }

    // Exchange code for access token using Twitter OAuth 2.0
    console.log('Exchanging code for access token...');
    const redirectUri = process.env.TWITTER_REDIRECT_URI || 'http://localhost:5000/auth/callback/twitter';
    console.log('Using redirect URI:', redirectUri);
    
    const tokenResponse = await axios.post('https://api.twitter.com/2/oauth2/token', 
      new URLSearchParams({
        code,
        grant_type: 'authorization_code',
        client_id: process.env.TWITTER_API_KEY,
        redirect_uri: redirectUri,
        code_verifier: 'challenge'
      }), {
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Authorization': `Basic ${Buffer.from(`${process.env.TWITTER_API_KEY}:${process.env.TWITTER_API_SECRET}`).toString('base64')}`
      }
    });

    console.log('Token response received:', { status: tokenResponse.status, hasAccessToken: !!tokenResponse.data.access_token });
    const { access_token, refresh_token, expires_in } = tokenResponse.data;

    // Get user info
    const userResponse = await axios.get('https://api.twitter.com/2/users/me', {
      headers: {
        'Authorization': `Bearer ${access_token}`
      }
    });

    const user = userResponse.data.data;

    // Check if Twitter account already exists for this user
    let socialAccount = await SocialAccount.findOne({
      user: userId,
      platform: 'twitter'
    });

    if (socialAccount) {
      // Update existing account
      socialAccount.accountId = user.id;
      socialAccount.username = user.username;
      socialAccount.displayName = user.name;
      socialAccount.profilePicture = user.profile_image_url;
      socialAccount.accessToken = access_token;
      socialAccount.refreshToken = refresh_token;
      socialAccount.tokenExpiresAt = new Date(Date.now() + expires_in * 1000);
      socialAccount.isActive = true;
      socialAccount.connectedAt = new Date();
      
      await socialAccount.save();
      console.log('Updated existing Twitter account');
    } else {
      // Create new social account
      socialAccount = new SocialAccount({
        user: userId,
        platform: 'twitter',
        accountId: user.id,
        username: user.username,
        displayName: user.name,
        profilePicture: user.profile_image_url,
        accessToken: access_token,
        refreshToken: refresh_token,
        tokenExpiresAt: new Date(Date.now() + expires_in * 1000),
        isActive: true,
        connectedAt: new Date()
      });

      await socialAccount.save();
      console.log('Created new Twitter account');
    }

    // Redirect to frontend with success
    res.redirect(`${process.env.FRONTEND_URL}/dashboard?success=twitter_connected`);
  } catch (error) {
    console.error('Twitter callback error:', error);
    res.redirect(`${process.env.FRONTEND_URL}/dashboard?error=twitter_failed`);
  }
});

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    message: 'AI Social Media Platform API is running',
    timestamp: new Date().toISOString()
  });
});

// LinkedIn OAuth test endpoint
app.get('/api/test/linkedin', (req, res) => {
  res.json({
    message: 'LinkedIn OAuth test endpoint',
    clientId: process.env.LINKEDIN_CLIENT_ID ? 'Set' : 'Not set',
    redirectUri: process.env.LINKEDIN_REDIRECT_URI || 'Not set',
    timestamp: new Date().toISOString()
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Error:', err.stack);
  res.status(500).json({ 
    message: 'Something went wrong!',
    error: process.env.NODE_ENV === 'development' ? err.message : 'Internal server error'
  });
});

// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({ message: 'Route not found' });
});

// Initialize scheduler service
const schedulerService = require('./services/scheduler');

// Start server
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📱 Frontend URL: ${process.env.FRONTEND_URL || 'http://localhost:5173'}`);
  console.log(`🔗 API URL: http://localhost:${PORT}/api`);
  
  // Start scheduler service
  schedulerService.start();
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM received, shutting down gracefully');
  schedulerService.stop();
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('SIGINT received, shutting down gracefully');
  schedulerService.stop();
  process.exit(0);
});

module.exports = app;
