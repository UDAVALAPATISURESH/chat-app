const jwt = require("jsonwebtoken");
const User = require("../models/userModel");

const authenticate = (req, res, next) => {
  try {
    const token = req.header("Authorization");
    
    // Check if token is provided
    if (!token || token.trim() === "") {
      // Only log if it's not a common preflight/health check request
      const isHealthCheck = req.path.includes('health') || req.method === 'OPTIONS';
      if (!isHealthCheck) {
        console.log(`JWT token not provided for ${req.method} ${req.path}`);
      }
      return res.status(401).json({ 
        success: false, 
        message: "Authentication token required. Please login again." 
      });
    }
    
    // Verify the token
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    
    // Find user by ID from token
    User.findByPk(decoded.userId)
      .then((user) => {
        if (!user) {
          console.log("User not found for token");
          return res.status(401).json({ 
            success: false, 
            message: "User not found. Please login again." 
          });
        }
        req.user = user;
        next();
      })
      .catch((error) => {
        console.error("Error finding user:", error);
        return res.status(401).json({ 
          success: false, 
          message: "Authentication failed. Please login again." 
        });
      });
  } catch (err) {
    // Handle JWT verification errors
    if (err.name === "JsonWebTokenError") {
      console.log("Invalid JWT token:", err.message);
      return res.status(401).json({ 
        success: false, 
        message: "Invalid authentication token. Please login again." 
      });
    } else if (err.name === "TokenExpiredError") {
      console.log("JWT token expired:", err.message);
      return res.status(401).json({ 
        success: false, 
        message: "Authentication token expired. Please login again." 
      });
    } else {
      console.error("Authentication error:", err);
      return res.status(401).json({ 
        success: false, 
        message: "Authentication failed. Please login again." 
      });
    }
  }
};

module.exports = authenticate;