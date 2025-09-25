# Social Media Posting Guide

## 🚀 Getting Started with Post Publishing

This guide will help you set up and test the social media posting functionality.

## 📋 Prerequisites

### 1. Social Media API Setup

#### Twitter API Setup
1. Go to [Twitter Developer Portal](https://developer.twitter.com/)
2. Create a new app
3. Enable OAuth 2.0
4. Add your redirect URI: `http://localhost:5000/auth/callback/twitter`
5. Get your API Key and Secret

#### LinkedIn API Setup
1. Go to [LinkedIn Developer Portal](https://www.linkedin.com/developers/)
2. Create a new app
3. Add OAuth 2.0 redirect URL: `http://localhost:5000/api/auth/linkedin/callback`
4. Get your Client ID and Secret

#### Instagram API Setup
1. Go to [Facebook Developers](https://developers.facebook.com/)
2. Create a new app
3. Add Instagram Basic Display product
4. Add redirect URI: `http://localhost:5000/api/auth/instagram/callback`
5. Get your App ID and Secret

### 2. Environment Configuration

Update your `.env` file with the API credentials:

```env
# Twitter API Configuration
TWITTER_API_KEY=your_twitter_api_key
TWITTER_API_SECRET=your_twitter_api_secret
TWITTER_REDIRECT_URI=http://localhost:5000/auth/callback/twitter

# LinkedIn API Configuration
LINKEDIN_CLIENT_ID=your_linkedin_client_id
LINKEDIN_CLIENT_SECRET=your_linkedin_client_secret
LINKEDIN_REDIRECT_URI=http://localhost:5000/api/auth/linkedin/callback

# Instagram API Configuration
INSTAGRAM_APP_ID=your_instagram_app_id
INSTAGRAM_APP_SECRET=your_instagram_app_secret
INSTAGRAM_REDIRECT_URI=http://localhost:5000/api/auth/instagram/callback
```

## 🔧 Testing the Posting Functionality

### Step 1: Connect Social Media Accounts

1. **Start the backend server:**
   ```bash
   npm start
   ```

2. **Connect your social media accounts:**
   - Go to your frontend dashboard
   - Navigate to Social Accounts section
   - Click "Connect" for each platform you want to use
   - Complete the OAuth flow

### Step 2: Test with API Endpoints

#### Check Connected Accounts
```bash
GET http://localhost:5000/api/test/accounts
Authorization: Bearer YOUR_JWT_TOKEN
```

#### Create a Test Post
```bash
POST http://localhost:5000/api/test/create-post
Authorization: Bearer YOUR_JWT_TOKEN
```

#### Get Available Posts
```bash
GET http://localhost:5000/api/test/posts
Authorization: Bearer YOUR_JWT_TOKEN
```

#### Test Publishing
```bash
POST http://localhost:5000/api/test/publish
Authorization: Bearer YOUR_JWT_TOKEN
Content-Type: application/json

{
  "postId": "POST_ID_FROM_ABOVE",
  "platform": "twitter"
}
```

### Step 3: Test via Frontend

1. **Create a Post:**
   - Go to Posts section in your frontend
   - Click "Create Post"
   - Add content and select platforms
   - Save as draft

2. **Publish the Post:**
   - Find your draft post
   - Click "Publish" button
   - Check the results

## 🐛 Troubleshooting

### Common Issues

#### 1. "No active account connected"
**Solution:** Make sure you've connected your social media accounts through the OAuth flow.

#### 2. "Token expired" errors
**Solution:** The system will automatically refresh tokens when possible. For Instagram, you may need to re-authenticate.

#### 3. "API rate limit exceeded"
**Solution:** Wait a few minutes and try again. The system respects platform rate limits.

#### 4. "Invalid credentials"
**Solution:** Check your API keys in the `.env` file and ensure they're correct.

### Debug Mode

Enable debug logging by setting:
```env
NODE_ENV=development
LOG_LEVEL=debug
```

## 📊 Monitoring Post Status

### Check Post Status
```bash
GET http://localhost:5000/api/posts/POST_ID
Authorization: Bearer YOUR_JWT_TOKEN
```

### View Analytics
```bash
GET http://localhost:5000/api/analytics/posts/POST_ID
Authorization: Bearer YOUR_JWT_TOKEN
```

## 🔄 Automated Posting

The system includes automated posting via cron jobs:

- **Scheduled Posts:** Posts with `scheduledAt` date will be automatically published
- **Analytics Updates:** Post performance metrics are updated hourly
- **Token Refresh:** Expired tokens are automatically refreshed when possible

## 📝 Platform-Specific Notes

### Twitter
- Character limit: 280 characters
- Supports text and images
- Uses OAuth 2.0 Bearer token

### LinkedIn
- Supports longer text posts
- Professional tone recommended
- Uses OAuth 2.0 with user profile access

### Instagram
- Requires business account for posting
- Image-focused content
- Uses Instagram Basic Display API

## 🚨 Important Security Notes

1. **Never commit API keys** to version control
2. **Use environment variables** for all sensitive data
3. **Rotate API keys** regularly
4. **Monitor API usage** to avoid rate limits
5. **Use HTTPS** in production

## 📞 Support

If you encounter issues:

1. Check the server logs for detailed error messages
2. Verify your API credentials
3. Test with the provided API endpoints
4. Check platform-specific documentation

## 🔗 Useful Links

- [Twitter API Documentation](https://developer.twitter.com/en/docs)
- [LinkedIn API Documentation](https://docs.microsoft.com/en-us/linkedin/)
- [Instagram API Documentation](https://developers.facebook.com/docs/instagram-api/)
