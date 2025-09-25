# AI-Powered Social Media Platform - Backend

A comprehensive backend API for managing social media content creation, scheduling, and publishing across multiple platforms (Twitter, LinkedIn, Instagram) with AI-powered content generation.

## 🚀 Features

### Core Functionality
- **User Authentication & Management** - JWT-based authentication with user profiles
- **Social Media Integration** - OAuth integration with Twitter, LinkedIn, and Instagram
- **AI Content Generation** - OpenAI-powered chatbot for content creation
- **Post Management** - Create, edit, schedule, and publish posts
- **Calendar System** - Visual calendar for post scheduling and management
- **Analytics Dashboard** - Track post performance and engagement metrics
- **Automated Publishing** - Cron-based scheduler for automated post publishing

### Technical Features
- **RESTful API** - Well-structured API endpoints with proper HTTP methods
- **Database Models** - MongoDB with Mongoose ODM for data persistence
- **File Upload** - Image and video upload with Sharp image processing
- **Rate Limiting** - API rate limiting for security
- **Error Handling** - Comprehensive error handling and logging
- **Security** - Helmet.js for security headers, CORS configuration
- **Scheduling** - Node-cron for automated tasks

## 📋 Prerequisites

- Node.js (v16 or higher)
- MongoDB (v4.4 or higher)
- OpenAI API key
- Social media API credentials (Twitter, LinkedIn, Instagram)

## 🛠️ Installation

1. **Clone the repository**
   ```bash
   git clone <repository-url>
   cd ai-social-platform/backend
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Environment Configuration**
   ```bash
   cp env.example .env
   ```
   
   Update the `.env` file with your configuration:
   ```env
   # Server Configuration
   NODE_ENV=development
   PORT=5000
   FRONTEND_URL=http://localhost:5173

   # Database
   MONGODB_URI=mongodb://localhost:27017/ai-social-platform

   # JWT Secret
   JWT_SECRET=your_super_secret_jwt_key_here

   # OpenAI Configuration
   OPENAI_API_KEY=your_openai_api_key_here

   # Social Media API Keys
   TWITTER_API_KEY=your_twitter_api_key
   TWITTER_API_SECRET=your_twitter_api_secret
   LINKEDIN_CLIENT_ID=your_linkedin_client_id
   LINKEDIN_CLIENT_SECRET=your_linkedin_client_secret
   INSTAGRAM_APP_ID=your_instagram_app_id
   INSTAGRAM_APP_SECRET=your_instagram_app_secret
   ```

4. **Start MongoDB**
   ```bash
   # Using Docker
   docker run -d -p 27017:27017 --name mongodb mongo:latest

   # Or start your local MongoDB service
   mongod
   ```

5. **Run the application**
   ```bash
   # Development mode
   npm run dev

   # Production mode
   npm start
   ```

## 📚 API Documentation

### Authentication Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/auth/register` | Register a new user |
| POST | `/api/auth/login` | Login user |
| GET | `/api/auth/me` | Get current user |
| PUT | `/api/auth/profile` | Update user profile |
| PUT | `/api/auth/business-info` | Update business information |
| POST | `/api/auth/change-password` | Change password |

### Social Accounts Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/social-accounts` | Get connected accounts |
| POST | `/api/social-accounts/connect` | Connect new account |
| GET | `/api/social-accounts/oauth/:platform` | Initiate OAuth flow |
| PUT | `/api/social-accounts/:id` | Update account settings |
| DELETE | `/api/social-accounts/:id` | Disconnect account |

### Chatbot Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/chatbot/chat` | Send message to chatbot |
| POST | `/api/chatbot/generate-content` | Generate specific content |
| GET | `/api/chatbot/conversations` | Get user conversations |
| PUT | `/api/chatbot/context` | Update conversation context |

### Posts Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/posts` | Get user posts |
| POST | `/api/posts` | Create new post |
| GET | `/api/posts/:id` | Get specific post |
| PUT | `/api/posts/:id` | Update post |
| DELETE | `/api/posts/:id` | Delete post |
| POST | `/api/posts/:id/schedule` | Schedule post |
| POST | `/api/posts/:id/publish` | Publish post immediately |
| POST | `/api/posts/upload-media` | Upload media files |

### Calendar Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/calendar/events` | Get calendar events |
| POST | `/api/calendar/events` | Create calendar event |
| PUT | `/api/calendar/events/:id` | Update calendar event |
| DELETE | `/api/calendar/events/:id` | Delete calendar event |
| GET | `/api/calendar/overview` | Get calendar overview |

### Analytics Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/analytics/overview` | Get analytics overview |
| GET | `/api/analytics/posts` | Get post analytics |
| GET | `/api/analytics/platforms` | Get platform comparison |
| GET | `/api/analytics/engagement` | Get engagement analytics |

## 🗄️ Database Models

### User Model
- User authentication and profile information
- Business information and preferences
- Subscription management

### SocialAccount Model
- Connected social media accounts
- OAuth tokens and settings
- Platform-specific data

### Post Model
- Post content and metadata
- Platform-specific configurations
- Engagement metrics

### Conversation Model
- Chatbot conversation history
- AI context and generated content
- User preferences

### CalendarEvent Model
- Scheduled posts and events
- Recurring patterns
- Platform assignments

### Analytics Model
- Post performance metrics
- Engagement data
- Time series data

## 🔧 Services

### SocialPostingService
- Handles posting to social media platforms
- Token management and refresh
- Error handling and retry logic

### SchedulerService
- Automated post publishing
- Analytics data updates
- System maintenance tasks

## 🚦 OAuth Flow

### Twitter OAuth 2.0
1. User initiates connection via `/api/social-accounts/oauth/twitter`
2. Redirected to Twitter authorization
3. Callback handled at `/auth/callback/twitter`
4. Account stored in database

### LinkedIn OAuth 2.0
1. User initiates connection via `/api/social-accounts/oauth/linkedin`
2. Redirected to LinkedIn authorization
3. Callback handled at `/api/auth/linkedin/callback`
4. Account stored in database

### Instagram OAuth
1. User initiates connection via `/api/social-accounts/oauth/instagram`
2. Redirected to Instagram authorization
3. Callback handled at `/api/auth/instagram/callback`
4. Account stored in database

## 📊 Scheduled Tasks

The scheduler service runs the following automated tasks:

- **Post Publishing** (Every minute) - Publishes scheduled posts
- **Analytics Updates** (Every hour) - Updates post performance metrics
- **Data Cleanup** (Daily at 2 AM) - Removes old data
- **Stats Sync** (Daily at 3 AM) - Syncs social account statistics

## 🔒 Security Features

- JWT-based authentication
- Password hashing with bcrypt
- Rate limiting
- CORS configuration
- Security headers with Helmet.js
- Input validation with express-validator
- File upload restrictions

## 📁 Project Structure

```
backend/
├── models/           # Database models
├── routes/           # API route handlers
├── middleware/       # Custom middleware
├── services/         # Business logic services
├── uploads/          # File upload directory
├── server.js         # Main application file
├── package.json      # Dependencies and scripts
└── README.md         # This file
```

## 🧪 Testing

```bash
# Run tests
npm test

# Run tests with coverage
npm run test:coverage
```

## 🚀 Deployment

### Environment Variables for Production
- Set `NODE_ENV=production`
- Use strong JWT secret
- Configure production database URL
- Set up proper CORS origins
- Configure file upload limits

### Docker Deployment
```bash
# Build Docker image
docker build -t ai-social-platform-backend .

# Run container
docker run -p 5000:5000 --env-file .env ai-social-platform-backend
```

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License.

## 🆘 Support

For support and questions:
- Create an issue in the repository
- Check the API documentation
- Review the environment configuration

## 🔄 API Versioning

The API uses URL-based versioning. Current version is v1 (default).

Example: `/api/v1/auth/login`

## 📈 Performance Considerations

- Database indexing for optimal query performance
- File upload size limits
- Rate limiting to prevent abuse
- Efficient pagination for large datasets
- Caching strategies for frequently accessed data

## 🔧 Configuration Options

### Rate Limiting
- Default: 100 requests per 15 minutes
- Configurable via environment variables

### File Upload
- Maximum file size: 10MB
- Supported formats: Images and videos
- Automatic image optimization with Sharp

### Database
- Connection pooling enabled
- Automatic reconnection
- Index optimization for queries
