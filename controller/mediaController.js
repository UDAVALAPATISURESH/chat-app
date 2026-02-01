const multer = require("multer");
const multerS3 = require("multer-s3");
const path = require("path");
const fs = require("fs");
const { PutObjectCommand } = require("@aws-sdk/client-s3");
const { s3Client, S3_BUCKET_NAME, getS3FileUrl } = require("../util/s3Config");
const User = require("../models/userModel");
const Chat = require("../models/chatModel");
const Group = require("../models/groupModel");

// Check if S3 is configured
const USE_S3 = process.env.AWS_ACCESS_KEY_ID && 
               process.env.AWS_SECRET_ACCESS_KEY && 
               process.env.AWS_S3_BUCKET_NAME;

// Create uploads directory if it doesn't exist (fallback for local storage)
const uploadsDir = path.join(__dirname, "../uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Configure storage - S3 if configured, otherwise local
let storage;
if (USE_S3) {
  console.log("Using AWS S3 for file storage");
  storage = multerS3({
    s3: s3Client,
    bucket: S3_BUCKET_NAME,
    acl: 'public-read', // Make files publicly accessible
    key: (req, file, cb) => {
      // Generate unique filename: chat-media/timestamp-random-originalname
      const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
      const ext = path.extname(file.originalname);
      const name = path.basename(file.originalname, ext).replace(/[^a-zA-Z0-9]/g, '_');
      const key = `chat-media/${name}-${uniqueSuffix}${ext}`;
      cb(null, key);
    },
    contentType: multerS3.AUTO_CONTENT_TYPE, // Auto-detect content type
  });
} else {
  console.log("Using local file storage (S3 not configured)");
  storage = multer.diskStorage({
    destination: (req, file, cb) => {
      cb(null, uploadsDir);
    },
    filename: (req, file, cb) => {
      // Generate unique filename: timestamp-random-originalname
      const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
      const ext = path.extname(file.originalname);
      const name = path.basename(file.originalname, ext);
      cb(null, `${name}-${uniqueSuffix}${ext}`);
    },
  });
}

// File filter - accept images, videos, and documents
const fileFilter = (req, file, cb) => {
  const allowedTypes = /jpeg|jpg|png|gif|webp|mp4|mov|avi|pdf|doc|docx|txt|zip|rar/;
  const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
  const mimetype = allowedTypes.test(file.mimetype) || 
                   file.mimetype.startsWith('image/') || 
                   file.mimetype.startsWith('video/') ||
                   file.mimetype === 'application/pdf' ||
                   file.mimetype.includes('document') ||
                   file.mimetype.includes('zip') ||
                   file.mimetype.includes('rar');

  if (mimetype && extname) {
    return cb(null, true);
  } else {
    cb(new Error("Only images, videos, and documents are allowed!"));
  }
};

// Initialize multer
const upload = multer({
  storage: storage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB max file size
  },
  fileFilter: fileFilter,
});

// Determine file type
function getFileType(mimetype, filename) {
  if (mimetype.startsWith("image/")) return "image";
  if (mimetype.startsWith("video/")) return "video";
  if (mimetype.includes("pdf") || mimetype.includes("document") || 
      mimetype.includes("text") || filename.match(/\.(doc|docx|txt|zip|rar)$/i)) {
    return "document";
  }
  return "file";
}

// Get file URL (S3 or local)
function getFileUrl(file) {
  if (!file) return null;
  
  if (USE_S3 && file.location) {
    // S3 file - use the location from multer-s3
    return file.location;
  } else if (USE_S3 && file.key) {
    // S3 file - generate URL from key
    return getS3FileUrl(file.key);
  } else if (file.path) {
    // Local file
    return `/uploads/${path.basename(file.path)}`;
  } else if (file.filename) {
    // Local file (fallback)
    return `/uploads/${file.filename}`;
  }
  
  return null;
}

// Multer error handler middleware
const handleMulterError = (err, req, res, next) => {
  if (err) {
    console.error("Multer error:", err);
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({ message: "File size exceeds 50MB limit" });
    }
    return res.status(400).json({ message: err.message || "File upload failed" });
  }
  next();
};

// Upload media for group chat
exports.uploadGroupMedia = [
  upload.single("file"),
  handleMulterError,
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      const { groupName, message } = req.body;
      
      if (!groupName) {
        // Note: For S3, we can't easily delete here, but the file will be orphaned
        // In production, you might want to implement cleanup for failed uploads
        return res.status(400).json({ message: "Group name is required" });
      }
      
      const group = await Group.findOne({ where: { name: groupName } });

      if (!group) {
        return res.status(404).json({ message: "Group not found" });
      }

      // Get file URL (S3 or local)
      const fileUrl = getFileUrl(req.file);
      const fileType = getFileType(req.file.mimetype || req.file.contentType, req.file.originalname);

      // Create chat message with media
      const chat = await Chat.create({
        name: req.user.name,
        message: message || "", // Optional text message with media
        userId: req.user.id,
        groupId: group.id,
        fileUrl: fileUrl,
        fileType: fileType,
        fileName: req.file.originalname,
      });

      // Get the created message with user details
      const messageWithUser = await Chat.findOne({
        where: { id: chat.id },
        include: [{ model: User, attributes: ["id", "name", "email"] }],
      });

      // Emit the new message to the group room
      const io = req.app.get("io");
      if (io) {
        const formattedMessage = {
          id: messageWithUser.id,
          name: messageWithUser.name || messageWithUser.User?.name,
          message: messageWithUser.message,
          userId: messageWithUser.userId,
          groupId: messageWithUser.groupId,
          fileUrl: messageWithUser.fileUrl,
          fileType: messageWithUser.fileType,
          fileName: messageWithUser.fileName,
          createdAt: messageWithUser.createdAt,
          User: messageWithUser.User ? {
            id: messageWithUser.User.id,
            name: messageWithUser.User.name,
            email: messageWithUser.User.email
          } : null
        };

        console.log(`Emitting media message to room: ${groupName}`);
        io.to(groupName).emit("newMessage", formattedMessage);
      }

      return res.status(200).json({ 
        message: "Media uploaded successfully!", 
        chat: messageWithUser 
      });
    } catch (error) {
      console.error("Error uploading group media:", error);
      return res.status(500).json({ message: "Error uploading media", error: error.message });
    }
  }
];

// Upload media for personal chat
exports.uploadPersonalMedia = [
  upload.single("file"),
  handleMulterError,
  async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      const { recipientId, message } = req.body;
      const senderId = req.user.id;

      if (!recipientId) {
        return res.status(400).json({ message: "Recipient ID is required" });
      }

      // Verify recipient exists
      const recipient = await User.findByPk(recipientId);
      if (!recipient) {
        return res.status(404).json({ message: "Recipient not found" });
      }

      // Get file URL (S3 or local)
      const fileUrl = getFileUrl(req.file);
      const fileType = getFileType(req.file.mimetype || req.file.contentType, req.file.originalname);

      // Create personal chat message with media
      const chat = await Chat.create({
        name: req.user.name,
        message: message || "",
        userId: senderId,
        recipientId: parseInt(recipientId),
        groupId: null,
        fileUrl: fileUrl,
        fileType: fileType,
        fileName: req.file.originalname,
      });

      // Get the created message with user details
      const messageWithUser = await Chat.findOne({
        where: { id: chat.id },
        include: [
          { model: User, attributes: ["id", "name", "email"] },
          { model: User, as: "Recipient", attributes: ["id", "name", "email"] }
        ],
      });

      // Emit to personal chat room
      const io = req.app.get("io");
      if (io) {
        const { getPersonalRoomId } = require("./personalChatController");
        const roomId = getPersonalRoomId(senderId, recipientId);
        
        const formattedMessage = {
          id: messageWithUser.id,
          name: messageWithUser.name || messageWithUser.User?.name,
          message: messageWithUser.message,
          userId: messageWithUser.userId,
          recipientId: messageWithUser.recipientId,
          groupId: null,
          fileUrl: messageWithUser.fileUrl,
          fileType: messageWithUser.fileType,
          fileName: messageWithUser.fileName,
          createdAt: messageWithUser.createdAt,
          User: messageWithUser.User ? {
            id: messageWithUser.User.id,
            name: messageWithUser.User.name,
            email: messageWithUser.User.email
          } : null
        };

        console.log(`Emitting personal media message to room: ${roomId}`);
        io.to(roomId).emit("newPersonalMessage", formattedMessage);
      }

      return res.status(200).json({ 
        message: "Media uploaded successfully!", 
        chat: messageWithUser 
      });
    } catch (error) {
      console.error("Error uploading personal media:", error);
      return res.status(500).json({ message: "Error uploading media", error: error.message });
    }
  }
];

// Export multer upload for use in routes
exports.upload = upload;
