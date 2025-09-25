const express = require('express');
const { body, validationResult } = require('express-validator');
const Conversation = require('../models/Chatbot');
const { auth } = require('../middleware/auth');
const OpenAI = require('openai');

const router = express.Router();

// Initialize OpenAI
const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

// @route   POST /api/chatbot/session
// @desc    Create new chat session
// @access  Private
router.post('/session', auth, async (req, res) => {
  try {
    const userId = req.user._id;
    const sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

    // Create new conversation
    const conversation = new Conversation({
      user: userId,
      sessionId,
      messages: [],
      context: {
        businessInfo: req.user.businessInfo || {},
        preferences: {
          tone: 'professional',
          length: 'medium',
          style: 'engaging'
        },
        recentTopics: [],
        generatedContent: []
      }
    });

    await conversation.save();

    res.json({
      message: 'New chat session created',
      sessionId: conversation.sessionId
    });
  } catch (error) {
    console.error('Create session error:', error);
    res.status(500).json({ message: 'Error creating chat session' });
  }
});

// @route   GET /api/chatbot/sessions
// @desc    Get user's chat sessions
// @access  Private
router.get('/sessions', auth, async (req, res) => {
  try {
    const userId = req.user._id;
    const { page = 1, limit = 10 } = req.query;

    const skip = (page - 1) * limit;

    const conversations = await Conversation.find({
      user: userId,
      isActive: true
    })
    .sort({ lastActivity: -1 })
    .skip(skip)
    .limit(parseInt(limit))
    .select('sessionId messages context lastActivity createdAt');

    const total = await Conversation.countDocuments({
      user: userId,
      isActive: true
    });

    res.json({
      sessions: conversations.map(conv => ({
        sessionId: conv.sessionId,
        messageCount: conv.messages.length,
        lastActivity: conv.lastActivity,
        createdAt: conv.createdAt,
        lastMessage: conv.messages.length > 0 ? conv.messages[conv.messages.length - 1].content : null
      })),
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get sessions error:', error);
    res.status(500).json({ message: 'Error fetching chat sessions' });
  }
});

// @route   POST /api/chatbot/message
// @desc    Send message to chatbot
// @access  Private
router.post('/message', [
  auth,
  body('message').notEmpty().trim().withMessage('Message is required'),
  body('sessionId').notEmpty().withMessage('Session ID is required')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { message, sessionId } = req.body;
    const userId = req.user._id;

    // Find existing conversation
    let conversation = await Conversation.findOne({
      user: userId,
      sessionId,
      isActive: true
    });

    if (!conversation) {
      return res.status(404).json({ message: 'Chat session not found' });
    }

    // Add user message to conversation
    await conversation.addMessage('user', message);

    // Check if OpenAI API key is configured
    if (!process.env.OPENAI_API_KEY) {
      return res.status(500).json({ 
        message: 'OpenAI API key not configured',
        error: 'Please configure OPENAI_API_KEY in your environment variables'
      });
    }

    // Prepare context for AI
    const systemPrompt = buildSystemPrompt(req.user, conversation.context);
    const recentMessages = conversation.getRecentMessages(10);

    // Prepare messages for OpenAI
    const messages = [
      { role: 'system', content: systemPrompt },
      ...recentMessages.map(msg => ({
        role: msg.role,
        content: msg.content
      }))
    ];

    console.log('Sending request to OpenAI with messages:', messages.length);

    // Generate AI response
    let completion;
    try {
      completion = await openai.chat.completions.create({
        model: 'gpt-3.5-turbo',
        messages: messages,
        max_tokens: 500,
        temperature: 0.7
      });
    } catch (openaiError) {
      console.error('OpenAI API error:', openaiError);
      
      // Check if it's a quota/billing error
      if (openaiError.message?.includes('quota') || openaiError.message?.includes('billing')) {
        // Provide a fallback response
        const fallbackResponse = `I apologize, but I'm currently unable to process your request due to API limitations. 

However, I can still help you with social media content creation! Here are some general tips:

1. **Keep it engaging**: Ask questions, use emojis, and encourage interaction
2. **Be authentic**: Share real experiences and insights
3. **Use hashtags**: Research relevant hashtags for your industry
4. **Post consistently**: Maintain a regular posting schedule
5. **Engage with your audience**: Respond to comments and messages

Please check your OpenAI billing settings to restore full AI functionality.`;

        // Add fallback response to conversation
        await conversation.addMessage('assistant', fallbackResponse);

        return res.json({
          message: fallbackResponse,
          sessionId: conversation.sessionId,
          generatedContent: null,
          conversation: {
            id: conversation._id,
            messageCount: conversation.messages.length
          },
          warning: 'Using fallback response due to OpenAI API limitations'
        });
      }
      
      return res.status(500).json({ 
        message: 'Failed to generate AI response',
        error: openaiError.message || 'OpenAI API error'
      });
    }

    const aiResponse = completion.choices[0].message.content;

    // Add AI response to conversation
    await conversation.addMessage('assistant', aiResponse);

    // Check if response contains generated content
    const generatedContent = extractGeneratedContent(aiResponse);
    if (generatedContent) {
      await conversation.addGeneratedContent(
        generatedContent.type,
        generatedContent.content,
        generatedContent.platform
      );
    }

    res.json({
      message: aiResponse,
      sessionId: conversation.sessionId,
      generatedContent: generatedContent || null,
      conversation: {
        id: conversation._id,
        messageCount: conversation.messages.length
      }
    });
  } catch (error) {
    console.error('Chatbot error:', error);
    res.status(500).json({ 
      message: 'Error processing chat message',
      error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
    });
  }
});

// @route   POST /api/chatbot/generate-content
// @desc    Generate specific content (post, caption, hashtags)
// @access  Private
router.post('/generate-content', [
  auth,
  body('prompt').notEmpty().trim().withMessage('Prompt is required'),
  body('platform').optional().isIn(['twitter', 'linkedin', 'instagram']).withMessage('Invalid platform'),
  body('contentType').optional().isIn(['post', 'caption', 'hashtags', 'ideas', 'text', 'image', 'video']).withMessage('Invalid content type')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { prompt, platform, contentType } = req.body;
    const userId = req.user._id;

    // Get user's business context
    const businessInfo = req.user.businessInfo || {};
    const preferences = req.user.preferences || {};

    // Build content generation prompt
    const enhancedPrompt = buildContentPrompt(contentType || 'post', prompt, platform, 'professional', 'medium', businessInfo);

    // Generate content using OpenAI
    let generatedContent;
    try {
      const completion = await openai.chat.completions.create({
        model: 'gpt-3.5-turbo',
        messages: [
          { role: 'system', content: 'You are a professional social media content creator. Generate engaging, platform-appropriate content.' },
          { role: 'user', content: enhancedPrompt }
        ],
        max_tokens: 300,
        temperature: 0.8
      });

      generatedContent = completion.choices[0].message.content;
    } catch (openaiError) {
      console.error('OpenAI API error in content generation:', openaiError);
      
      // Check if it's a quota/billing error
      if (openaiError.message?.includes('quota') || openaiError.message?.includes('billing')) {
        // Provide fallback content based on content type
        generatedContent = generateFallbackContent(contentType || 'post', prompt, platform);
      } else {
        throw openaiError;
      }
    }

    // Save to conversation if session exists
    const sessionId = `content_${Date.now()}`;
    const conversation = await Conversation.findOrCreate(userId, sessionId);
    await conversation.addGeneratedContent(contentType || 'post', generatedContent, platform);

    res.json({
      contentType: contentType || 'post',
      content: generatedContent,
      platform,
      metadata: {
        prompt,
        businessInfo: businessInfo.name || 'Personal'
      },
      warning: generatedContent.includes('API limitations') ? 'Using fallback content due to OpenAI API limitations' : null
    });
  } catch (error) {
    console.error('Content generation error:', error);
    res.status(500).json({ 
      message: 'Error generating content',
      error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
    });
  }
});

// @route   GET /api/chatbot/conversations
// @desc    Get user's conversations
// @access  Private
router.get('/conversations', auth, async (req, res) => {
  try {
    const userId = req.user._id;
    const { page = 1, limit = 10 } = req.query;

    const skip = (page - 1) * limit;

    const conversations = await Conversation.find({
      user: userId,
      isActive: true
    })
    .sort({ lastActivity: -1 })
    .skip(skip)
    .limit(parseInt(limit))
    .select('sessionId messages context lastActivity createdAt');

    const total = await Conversation.countDocuments({
      user: userId,
      isActive: true
    });

    res.json({
      conversations,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        pages: Math.ceil(total / limit)
      }
    });
  } catch (error) {
    console.error('Get conversations error:', error);
    res.status(500).json({ message: 'Error fetching conversations' });
  }
});

// @route   GET /api/chatbot/session/:sessionId
// @desc    Get specific conversation session
// @access  Private
router.get('/session/:sessionId', auth, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const userId = req.user._id;

    const conversation = await Conversation.findOne({
      user: userId,
      sessionId,
      isActive: true
    });

    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found' });
    }

    res.json({ session: conversation });
  } catch (error) {
    console.error('Get conversation error:', error);
    res.status(500).json({ message: 'Error fetching conversation' });
  }
});

// @route   PUT /api/chatbot/context
// @desc    Update conversation context
// @access  Private
router.put('/context', [
  auth,
  body('businessInfo').optional().isObject().withMessage('Business info must be object'),
  body('preferences').optional().isObject().withMessage('Preferences must be object')
], async (req, res) => {
  try {
    const errors = validationResult(req);
    if (!errors.isEmpty()) {
      return res.status(400).json({ errors: errors.array() });
    }

    const { businessInfo, preferences, sessionId } = req.body;
    const userId = req.user._id;

    // Update user's business info if provided
    if (businessInfo) {
      await req.user.updateOne({
        businessInfo: { ...req.user.businessInfo, ...businessInfo }
      });
    }

    // Update conversation context if sessionId provided
    if (sessionId) {
      const conversation = await Conversation.findOne({
        user: userId,
        sessionId,
        isActive: true
      });

      if (conversation) {
        await conversation.updateContext({ businessInfo, preferences });
      }
    }

    res.json({ message: 'Context updated successfully' });
  } catch (error) {
    console.error('Update context error:', error);
    res.status(500).json({ message: 'Error updating context' });
  }
});

// @route   DELETE /api/chatbot/session/:sessionId
// @desc    Delete conversation session
// @access  Private
router.delete('/session/:sessionId', auth, async (req, res) => {
  try {
    const { sessionId } = req.params;
    const userId = req.user._id;

    const conversation = await Conversation.findOneAndUpdate(
      { user: userId, sessionId },
      { isActive: false },
      { new: true }
    );

    if (!conversation) {
      return res.status(404).json({ message: 'Conversation not found' });
    }

    res.json({ message: 'Conversation deleted successfully' });
  } catch (error) {
    console.error('Delete conversation error:', error);
    res.status(500).json({ message: 'Error deleting conversation' });
  }
});

// Helper functions
function buildSystemPrompt(user, context) {
  const businessInfo = user.businessInfo || {};
  const preferences = context.preferences || {};

  return `You are an AI social media assistant helping ${user.fullName} with their social media content creation.

Business Information:
- Name: ${businessInfo.name || 'Not specified'}
- Industry: ${businessInfo.industry || 'Not specified'}
- Description: ${businessInfo.description || 'Not specified'}
- Target Audience: ${businessInfo.targetAudience || 'Not specified'}
- Brand Voice: ${businessInfo.brandVoice || 'Not specified'}

Content Preferences:
- Tone: ${preferences.tone || 'professional'}
- Length: ${preferences.length || 'medium'}
- Style: ${preferences.style || 'engaging'}

Your role is to:
1. Help create engaging social media content
2. Suggest relevant hashtags and mentions
3. Provide content ideas and strategies
4. Adapt content for different platforms (Twitter, LinkedIn, Instagram)
5. Maintain consistency with the brand voice

When generating content, consider:
- Platform-specific best practices
- Character limits (Twitter: 280, LinkedIn: 1300, Instagram: 2200)
- Engagement optimization
- Brand consistency

Always be helpful, creative, and professional.`;
}

function buildContentPrompt(type, topic, platform, tone, length, businessInfo) {
  const businessName = businessInfo.name || 'the business';
  const industry = businessInfo.industry || 'the industry';
  const targetAudience = businessInfo.targetAudience || 'the target audience';

  let prompt = `Create ${type} content for ${businessName} in the ${industry} industry. `;
  prompt += `Topic: ${topic}. `;
  prompt += `Target audience: ${targetAudience}. `;
  
  if (platform) {
    prompt += `Platform: ${platform}. `;
    switch (platform) {
      case 'twitter':
        prompt += 'Keep it under 280 characters, use relevant hashtags, and make it engaging. ';
        break;
      case 'linkedin':
        prompt += 'Professional tone, longer form content, industry insights. ';
        break;
      case 'instagram':
        prompt += 'Visual-focused, use emojis, include relevant hashtags. ';
        break;
    }
  }

  if (tone) {
    prompt += `Tone: ${tone}. `;
  }

  if (length) {
    prompt += `Length: ${length}. `;
  }

  switch (type) {
    case 'post':
      prompt += 'Create a complete social media post with engaging copy.';
      break;
    case 'caption':
      prompt += 'Create an engaging caption for a social media post.';
      break;
    case 'hashtags':
      prompt += 'Generate 5-10 relevant hashtags for this topic.';
      break;
    case 'ideas':
      prompt += 'Generate 3-5 content ideas for this topic.';
      break;
  }

  return prompt;
}

function extractGeneratedContent(response) {
  // Simple pattern matching to extract generated content
  const patterns = {
    post: /(?:post|content):\s*(.+)/i,
    caption: /(?:caption):\s*(.+)/i,
    hashtags: /(?:hashtags?):\s*(.+)/i,
    ideas: /(?:ideas?):\s*(.+)/i
  };

  for (const [type, pattern] of Object.entries(patterns)) {
    const match = response.match(pattern);
    if (match) {
      return {
        type,
        content: match[1].trim()
      };
    }
  }

  return null;
}

// @route   POST /api/chatbot/test
// @desc    Test chatbot functionality
// @access  Private
router.post('/test', auth, async (req, res) => {
  try {
    // Check if OpenAI API key is configured
    if (!process.env.OPENAI_API_KEY) {
      return res.status(500).json({ 
        message: 'OpenAI API key not configured',
        error: 'Please configure OPENAI_API_KEY in your environment variables'
      });
    }

    // Simple test message
    const testMessage = "Hello! This is a test message. Please respond with a simple greeting.";

    // Generate AI response
    let aiResponse;
    try {
      const completion = await openai.chat.completions.create({
        model: 'gpt-3.5-turbo',
        messages: [
          { role: 'system', content: 'You are a helpful AI assistant. Respond briefly and friendly.' },
          { role: 'user', content: testMessage }
        ],
        max_tokens: 100,
        temperature: 0.7
      });

      aiResponse = completion.choices[0].message.content;
    } catch (openaiError) {
      console.error('OpenAI API error in test:', openaiError);
      
      if (openaiError.message?.includes('quota') || openaiError.message?.includes('billing')) {
        aiResponse = "Hello! I'm working, but my AI features are currently limited due to API quota restrictions. Please check your OpenAI billing settings to restore full functionality.";
      } else {
        throw openaiError;
      }
    }

    res.json({
      message: 'Chatbot test successful',
      testMessage,
      aiResponse,
      user: {
        id: req.user._id,
        email: req.user.email,
        businessInfo: req.user.businessInfo
      }
    });
  } catch (error) {
    console.error('Chatbot test error:', error);
    res.status(500).json({ 
      message: 'Chatbot test failed',
      error: error.message,
      details: process.env.NODE_ENV === 'development' ? error.stack : undefined
    });
  }
});

// Helper function to generate fallback content
function generateFallbackContent(contentType, prompt, platform) {
  const platformInfo = {
    twitter: { limit: 280, style: 'concise and engaging' },
    linkedin: { limit: 1300, style: 'professional and informative' },
    instagram: { limit: 2200, style: 'visual and creative' }
  };

  const platformData = platformInfo[platform] || platformInfo.twitter;

  switch (contentType) {
    case 'post':
    case 'text':
      return `🚀 ${prompt}

Here's a ${platformData.style} social media post for ${platform}:

"Exciting news! ${prompt} 

This is a great opportunity to connect with our audience and share valuable insights. 

#${prompt.toLowerCase().replace(/\s+/g, '')} #socialmedia #engagement

💡 Tip: Customize this post with your specific details and add relevant hashtags for better reach!";

Note: This is a template due to API limitations. Please check your OpenAI billing settings for full AI functionality.`;

    case 'caption':
    case 'image':
      return `📸 Caption for your image:

"${prompt} 

This moment captures the essence of what we do best. 

#${prompt.toLowerCase().replace(/\s+/g, '')} #visualstory #authentic

💡 Tip: Add your specific details and relevant hashtags to make this caption unique!";

Note: This is a template due to API limitations. Please check your OpenAI billing settings for full AI functionality.`;

    case 'video':
      return `🎥 Description for your video:

"${prompt} 

Watch this video to see the full story behind our latest project. 

#${prompt.toLowerCase().replace(/\s+/g, '')} #video #behindthescenes #storytelling

💡 Tip: Add your specific details and relevant hashtags to make this description unique!";

Note: This is a template due to API limitations. Please check your OpenAI billing settings for full AI functionality.`;

    case 'hashtags':
      return `#${prompt.toLowerCase().replace(/\s+/g, '')}
#socialmedia
#content
#engagement
#marketing
#digital
#business
#growth
#community
#authentic

💡 Tip: Research trending hashtags in your industry and add location-specific tags for better reach!`;

    case 'ideas':
      return `💡 Content Ideas for "${prompt}":

1. **Behind-the-scenes**: Share the process of ${prompt}
2. **User-generated content**: Ask your audience to share their experiences
3. **Educational post**: Explain the benefits of ${prompt}
4. **Success story**: Share a case study or testimonial
5. **Interactive content**: Create a poll or quiz about ${prompt}

💡 Tip: Mix different content types to keep your audience engaged!`;

    default:
      return `📝 Content for "${prompt}":

${prompt} is an important topic that deserves attention. Here's a ${platformData.style} approach:

• Start with a compelling hook
• Share valuable insights
• Include a call-to-action
• Use relevant hashtags
• Engage with your audience

💡 Tip: Customize this template with your specific details and brand voice!`;
  }
}

module.exports = router;
