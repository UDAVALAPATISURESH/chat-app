const { GoogleGenerativeAI } = require("@google/generative-ai");

// Initialize Gemini AI
const apiKey = process.env.GEMINI_API_KEY || "";
if (!apiKey || apiKey.trim() === "") {
  console.warn("⚠️  WARNING: GEMINI_API_KEY is not set in environment variables!");
  console.warn("⚠️  AI features (predictive suggestions & smart replies) will not work.");
  console.warn("⚠️  Please add GEMINI_API_KEY to your .env file.");
}

const genAI = new GoogleGenerativeAI(apiKey);

// Quota tracking - prevent repeated API calls when quota is exceeded
let quotaExceeded = false;
let quotaResetTime = null;
let quotaErrorLogged = false; // Track if we've already logged the quota error
const QUOTA_COOLDOWN_MS = 1 * 60 * 1000; // 1 minute cooldown after quota error (reduced from 5 minutes)

// Check if we should skip API calls due to quota
function shouldSkipAPICall() {
  if (!quotaExceeded) return false;
  
  // If cooldown period has passed, reset the flag
  if (quotaResetTime && Date.now() > quotaResetTime) {
    quotaExceeded = false;
    quotaResetTime = null;
    quotaErrorLogged = false;
    console.log("✅ Quota cooldown expired. Re-enabling AI features.");
    return false;
  }
  
  // Log remaining cooldown time (only once per request to avoid spam)
  const remainingTime = quotaResetTime ? Math.ceil((quotaResetTime - Date.now()) / 1000) : 0;
  if (remainingTime > 0 && remainingTime % 10 === 0) { // Log every 10 seconds
    console.log(`⏳ Quota cooldown active. ${remainingTime} seconds remaining...`);
  }
  
  return true; // Skip API call
}

// Function to manually reset quota (for testing/admin use)
function resetQuota() {
  quotaExceeded = false;
  quotaResetTime = null;
  quotaErrorLogged = false;
  console.log("🔄 Quota manually reset. AI features re-enabled.");
}

// Export function to reset quota
exports.resetQuota = (req, res) => {
  resetQuota();
  return res.status(200).json({ 
    success: true, 
    message: "Quota cooldown manually reset. AI features re-enabled." 
  });
};

// Mark quota as exceeded
function markQuotaExceeded() {
  if (!quotaExceeded) {
    quotaExceeded = true;
    quotaResetTime = Date.now() + QUOTA_COOLDOWN_MS;
    quotaErrorLogged = false; // Reset log flag when quota is newly exceeded
    console.log(`Quota exceeded. AI features disabled for ${QUOTA_COOLDOWN_MS / 1000 / 60} minutes.`);
  }
}

// Check if we should log quota errors (only log once)
function shouldLogQuotaError() {
  if (!quotaErrorLogged) {
    quotaErrorLogged = true;
    return true;
  }
  return false; // Don't log repeated errors
}

// Get recent messages for context (last 5 messages)
async function getRecentMessages(groupName, limit = 5, userId = null, recipientId = null) {
  const Chat = require("../models/chatModel");
  const Group = require("../models/groupModel");
  const { Op } = require("sequelize");
  
  try {
    // Check if it's a personal chat
    if (groupName === "personal" && userId && recipientId) {
      const messages = await Chat.findAll({
        where: {
          groupId: null,
          [Op.or]: [
            { userId: userId, recipientId: recipientId },
            { userId: recipientId, recipientId: userId }
          ]
        },
        order: [["createdAt", "DESC"]],
        limit: limit,
        attributes: ["message", "name"],
      });

      return messages.reverse().map(msg => ({
        sender: msg.name,
        text: msg.message
      }));
    }
    
    // Group chat
    const group = await Group.findOne({ where: { name: groupName } });
    if (!group) return [];

    const messages = await Chat.findAll({
      where: { groupId: group.id },
      order: [["createdAt", "DESC"]],
      limit: limit,
      attributes: ["message", "name"],
    });

    return messages.reverse().map(msg => ({
      sender: msg.name,
      text: msg.message
    }));
  } catch (error) {
    console.error("Error fetching recent messages:", error);
    return [];
  }
}

// Predictive Typing - Suggest next word/phrase
exports.getPredictiveSuggestions = async (req, res) => {
  try {
    const { partialText, groupName, recipientId } = req.body;
    const userId = req.user?.id;

    // Log only in development (reduce production noise)
    if (process.env.NODE_ENV !== 'production') {
      console.log("🔍 Predictive suggestions requested:", { partialText: partialText.substring(0, 30), groupName, recipientId, userId });
    }

    if (!partialText || partialText.trim().length === 0) {
      return res.status(200).json({ suggestions: [] });
    }

    // Check if quota is exceeded - skip API call
    if (shouldSkipAPICall()) {
      console.log("⏸️  Skipping API call - quota exceeded (cooldown active)");
      return res.status(200).json({ suggestions: [], quotaExceeded: true });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim() === "") {
      console.warn("⚠️ GEMINI_API_KEY not found in environment variables");
      console.warn("⚠️ Please add GEMINI_API_KEY to your .env file");
      return res.status(200).json({ 
        suggestions: [], 
        error: "GEMINI_API_KEY not configured",
        message: "AI features require GEMINI_API_KEY in .env file"
      });
    }
    console.log("✅ API key found, proceeding with API call...");

    // Use gemini-2.5-flash (fast and available model)
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

    // Get recent messages for context (support both group and personal chats)
    const recentMessages = await getRecentMessages(groupName, 3, userId, recipientId);
    const context = recentMessages.length > 0
      ? `Recent conversation context:\n${recentMessages.map(m => `${m.sender}: ${m.text}`).join('\n')}\n\n`
      : '';

    const prompt = `${context}User is typing: "${partialText}"

Based on the conversation context and the partial text, suggest 3 short, relevant word or phrase completions (max 3-4 words each). 
Return only the suggestions, one per line, no explanations, no numbering, just the text suggestions.
Keep suggestions concise, natural, and contextually appropriate.`;

    // Log only in development
    if (process.env.NODE_ENV !== 'production') {
      console.log("📤 Sending request to Gemini API for predictive suggestions...");
    }
    const result = await model.generateContent(prompt);
    const response = await result.response;
    const text = response.text();
    if (process.env.NODE_ENV !== 'production') {
      console.log("📥 Received response from Gemini API:", text.substring(0, 100) + "...");
    }

    // Parse suggestions (split by newlines, filter empty, take first 3)
    const suggestions = text
      .split('\n')
      .map(s => s.trim())
      .filter(s => s.length > 0 && !s.match(/^\d+[\.\)]/)) // Remove numbered items
      .slice(0, 3)
      .map(s => s.replace(/^[-•*]\s*/, '').trim()) // Remove bullet points
      .filter(s => s.length > 0 && s.length < 30); // Filter reasonable length

    // Always log success (important for monitoring)
    console.log("✅ Predictive suggestions generated:", suggestions.length, "suggestions");
    return res.status(200).json({ suggestions });
  } catch (error) {
    // Handle quota exceeded gracefully - check this FIRST
    if (error.status === 429 || (error.message && (error.message.includes("429") || error.message.includes("quota") || error.message.includes("Quota exceeded")))) {
      markQuotaExceeded(); // Mark quota as exceeded to prevent further calls
      
      // Only log once to reduce log noise
      if (shouldLogQuotaError()) {
        console.warn("Gemini API quota exceeded. AI suggestions temporarily disabled.");
      }
      
      // Return empty suggestions without error - graceful degradation
      return res.status(200).json({ 
        suggestions: [],
        quotaExceeded: true,
        message: "AI suggestions temporarily unavailable due to quota limits"
      });
    }
    
    // Log other errors normally
    console.error("Error generating predictive suggestions:", error);
    console.error("Error details:", {
      message: error.message,
      status: error.status,
      statusCode: error.statusCode,
      code: error.code
    });
    
    // Check for model name errors
    if (error.message && (error.message.includes("model") || error.message.includes("Model") || error.message.includes("404"))) {
      console.error("Invalid Gemini model name. Please check the model name in geminiController.js");
    }
    
    if (error.message && (error.message.includes("API_KEY") || error.message.includes("401"))) {
      console.error("Invalid or missing Gemini API key. Please check your .env file.");
    }
    
    // Return empty suggestions on any error - don't break the app
    return res.status(200).json({ suggestions: [] });
  }
};

// Smart Replies - Generate 2-3 short responses for incoming message
exports.getSmartReplies = async (req, res) => {
  try {
    const { message, groupName, senderName, recipientId } = req.body;
    const userId = req.user?.id;

    // Log only in development (reduce production noise)
    if (process.env.NODE_ENV !== 'production') {
      console.log("💬 Smart replies requested:", { message: message?.substring(0, 30), groupName, senderName, recipientId, userId });
    }

    if (!message || message.trim().length === 0) {
      return res.status(200).json({ replies: [] });
    }

    // Check if quota is exceeded - skip API call (silently return empty)
    if (shouldSkipAPICall()) {
      console.log("⏸️  Skipping API call - quota exceeded (cooldown active)");
      return res.status(200).json({ replies: [], quotaExceeded: true });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey || apiKey.trim() === "") {
      console.warn("⚠️ GEMINI_API_KEY not found in environment variables");
      console.warn("⚠️ Please add GEMINI_API_KEY to your .env file");
      return res.status(200).json({ 
        replies: [], 
        error: "GEMINI_API_KEY not configured",
        message: "AI features require GEMINI_API_KEY in .env file"
      });
    }
    console.log("✅ API key found, proceeding with API call...");

    // Use gemini-2.5-flash (fast and available model)
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });

    // Get recent messages for context (support both group and personal chats)
    const contextGroupName = (groupName === "personal" || !groupName) ? "personal" : groupName;
    const recentMessages = await getRecentMessages(contextGroupName, 5, userId, recipientId);
    const context = recentMessages.length > 0
      ? `Recent conversation:\n${recentMessages.map(m => `${m.sender}: ${m.text}`).join('\n')}\n\n`
      : '';

    const prompt = `${context}${senderName || 'Someone'} just sent: "${message}"

Generate 3 short, natural, and contextually appropriate reply suggestions (max 8-10 words each).
Make them conversational, relevant, and helpful.
Return only the replies, one per line, no explanations, no numbering.
Examples of good replies: "Yes, I'll be there", "Running late, will join soon", "Can we reschedule?"`;

    // Log only in development
    if (process.env.NODE_ENV !== 'production') {
      console.log("📤 Sending request to Gemini API for smart replies...");
    }
    const result = await model.generateContent(prompt);
    const response = await result.response;
    const text = response.text();
    if (process.env.NODE_ENV !== 'production') {
      console.log("📥 Received response from Gemini API:", text.substring(0, 100) + "...");
    }

    // Parse replies
    const replies = text
      .split('\n')
      .map(r => r.trim())
      .filter(r => r.length > 0 && !r.match(/^\d+[\.\)]/))
      .slice(0, 3)
      .map(r => r.replace(/^[-•*]\s*/, '').trim())
      .filter(r => r.length > 0 && r.length < 50);

    // Always log success (important for monitoring)
    console.log("✅ Smart replies generated:", replies.length, "replies");
    return res.status(200).json({ replies });
  } catch (error) {
    // Handle quota exceeded gracefully - check this FIRST
    if (error.status === 429 || (error.message && (error.message.includes("429") || error.message.includes("quota") || error.message.includes("Quota exceeded")))) {
      markQuotaExceeded(); // Mark quota as exceeded to prevent further calls
      
      // Only log once to reduce log noise
      if (shouldLogQuotaError()) {
        console.warn("Gemini API quota exceeded. Smart replies temporarily disabled.");
      }
      
      // Return empty replies without error - graceful degradation
      return res.status(200).json({ 
        replies: [],
        quotaExceeded: true,
        message: "Smart replies temporarily unavailable due to quota limits"
      });
    }
    
    // Log other errors normally
    console.error("Error generating smart replies:", error);
    console.error("Error details:", {
      message: error.message,
      status: error.status,
      statusCode: error.statusCode,
      code: error.code
    });
    
    // Check for model name errors
    if (error.message && (error.message.includes("model") || error.message.includes("Model") || error.message.includes("404"))) {
      console.error("Invalid Gemini model name. Please check the model name in geminiController.js");
    }
    
    if (error.message && (error.message.includes("API_KEY") || error.message.includes("401"))) {
      console.error("Invalid or missing Gemini API key. Please check your .env file.");
    }
    
    // Return empty replies on any error - don't break the app
    return res.status(200).json({ replies: [] });
  }
};

// Test Gemini API connection
exports.testGeminiConnection = async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    
    if (!apiKey || apiKey.trim() === "") {
      return res.status(200).json({ 
        success: false, 
        message: "GEMINI_API_KEY not found in environment variables. Please add it to your .env file." 
      });
    }

    // Use gemini-2.5-flash (fast and available model)
    const model = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
    const result = await model.generateContent("Say 'Hello' if you can read this.");
    const response = await result.response;
    const text = response.text();

    return res.status(200).json({ 
      success: true, 
      message: "Gemini API is working correctly!",
      response: text.trim()
    });
  } catch (error) {
    console.error("Gemini API test error:", error);
    console.error("Error details:", {
      message: error.message,
      status: error.status,
      statusCode: error.statusCode,
      code: error.code
    });
    
    // Check for model name errors
    if (error.message && (error.message.includes("model") || error.message.includes("Model") || error.message.includes("404"))) {
      return res.status(200).json({ 
        success: false, 
        message: "Invalid Gemini model name. Please check the model name in geminiController.js",
        error: error.message 
      });
    }
    
    // Check for quota exceeded error
    if (error.message && (error.message.includes("429") || error.message.includes("quota"))) {
      return res.status(200).json({ 
        success: false, 
        message: "Gemini API quota exceeded. Please check your API plan and billing details, or wait for quota to reset.",
        error: "Quota exceeded - Free tier limit reached. Please upgrade your plan or wait for quota reset."
      });
    }
    
    // Check for invalid API key
    if (error.message && (error.message.includes("API_KEY") || error.message.includes("401"))) {
      return res.status(200).json({ 
        success: false, 
        message: "Invalid or missing Gemini API key. Please check your .env file.",
        error: error.message 
      });
    }
    
    return res.status(200).json({ 
      success: false, 
      message: "Gemini API connection failed",
      error: error.message 
    });
  }
};
