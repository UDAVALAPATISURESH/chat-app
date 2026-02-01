require("dotenv").config();
const express = require("express");


const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: allowedOrigins,
    methods: ["GET", "POST"],
    credentials: true,
  },
});

const bodyParser = require("body-parser");
const path = require("path");
const fs = require("fs");

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, "uploads");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

// Make io available globally
app.set("io", io);

// CORS configuration - update with your production domain
const allowedOrigins = process.env.ALLOWED_ORIGINS 
  ? process.env.ALLOWED_ORIGINS.split(',')
  : ["http://localhost:5000", "http://127.0.0.1:5000", "http://127.0.0.1:5500"];

app.use(
  cors({
    origin: allowedOrigins,
    methods: ["GET", "POST", "PUT", "DELETE"],
    credentials: true,
  })
);


const dotenv = require("dotenv");
dotenv.config();

// Import cron for scheduled tasks
const cron = require("node-cron");
const archiveController = require("./controller/archiveController");

const sequelize = require("./util/database");
const Sequelize = require("sequelize");
const { Op } = require("sequelize");

app.use(express.static("public"));
// Serve uploaded files
app.use("/uploads", express.static(path.join(__dirname, "uploads")));
app.use(bodyParser.urlencoded({ extended: false }));
app.use(bodyParser.json());

//Router
const userRouter = require("./router/userRouter");
const homePageRouter = require("./router/homePageRouter");
const chatRouter = require("./router/chatRouter");
const groupRouter = require("./router/groupRouter");

//Models
const User = require("./models/userModel");
const Chat = require("./models/chatModel");
const Group = require("./models/groupModel");
const UserGroup = require("./models/userGroup");
const ArchivedChat = require("./models/archivedChatModel");

//Relationships between Tables
User.hasMany(Chat, { onDelete: "CASCADE", hooks: true });
User.hasMany(Chat, { as: "Recipient", foreignKey: "recipientId", onDelete: "CASCADE", hooks: true });

Chat.belongsTo(User);
Chat.belongsTo(Group);
Chat.belongsTo(User, { as: "Recipient", foreignKey: "recipientId" });

User.hasMany(UserGroup);

Group.hasMany(Chat);
Group.hasMany(UserGroup);

UserGroup.belongsTo(User);
UserGroup.belongsTo(Group);

//Middleware
app.use("/", userRouter);
app.use("/user", userRouter);

app.use("/homePage", homePageRouter);

app.use("/chat", chatRouter);

app.use("/group", groupRouter);

// Socket.io connection handling
io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  // Handle joining a group room
  socket.on("joinGroup", async (groupName) => {
    try {
      if (!groupName) {
        return socket.emit("error", { message: "Group name is required" });
      }

      // Trim group name to handle any whitespace issues
      const trimmedGroupName = typeof groupName === 'string' ? groupName.trim() : String(groupName).trim();
      console.log(`Looking for group: "${trimmedGroupName}"`);
      
      const group = await Group.findOne({ where: { name: trimmedGroupName } });
      if (!group) {
        console.log(`Group not found: "${trimmedGroupName}"`);
        // Try case-insensitive search as fallback
        const allGroups = await Group.findAll();
        const foundGroup = allGroups.find(g => g.name.toLowerCase() === trimmedGroupName.toLowerCase());
        if (foundGroup) {
          console.log(`Found group with case-insensitive match: "${foundGroup.name}"`);
          // Use the actual group name from database
          const actualGroupName = foundGroup.name;
          socket.join(actualGroupName);
          console.log(`User ${socket.id} joined group: ${actualGroupName}`);
          
          // Get and send messages
          const messages = await Chat.findAll({
            where: { groupId: foundGroup.id },
            include: [{ model: User, attributes: ["id", "name", "email"] }],
            order: [["createdAt", "ASC"]],
          });

          const formattedMessages = messages.map((msg) => ({
            id: msg.id,
            name: msg.name || msg.User?.name,
            message: msg.message,
            userId: msg.userId,
            groupId: msg.groupId,
            fileUrl: msg.fileUrl,
            fileType: msg.fileType,
            fileName: msg.fileName,
            isSeen: msg.isSeen || false,
            seenAt: msg.seenAt,
            createdAt: msg.createdAt,
            User: msg.User ? {
              id: msg.User.id,
              name: msg.User.name,
              email: msg.User.email
            } : null
          }));

          socket.emit("messages", formattedMessages);
          return;
        }
        return socket.emit("error", { message: "Group not found" });
      }

      // Leave all other rooms first (user can only be in one group at a time)
      const rooms = Array.from(socket.rooms);
      rooms.forEach((room) => {
        if (room !== socket.id) {
          socket.leave(room);
        }
      });

      // Join the group room (using group name as room identifier)
      socket.join(groupName);
      console.log(`User ${socket.id} joined group: ${groupName}`);

      // Get and send messages for this group
      const messages = await Chat.findAll({
        where: { groupId: group.dataValues.id },
        include: [{ model: User, attributes: ["id", "name", "email"] }],
        order: [["createdAt", "ASC"]],
      });

      // Format messages for client
      const formattedMessages = messages.map((msg) => ({
        id: msg.id,
        name: msg.name || msg.User?.name,
        message: msg.message,
        userId: msg.userId,
        groupId: msg.groupId,
        createdAt: msg.createdAt,
        User: msg.User ? {
          id: msg.User.id,
          name: msg.User.name,
          email: msg.User.email
        } : null
      }));

      socket.emit("messages", formattedMessages);
    } catch (error) {
      console.log("Error joining group:", error);
      socket.emit("error", { message: "Failed to join group" });
    }
  });

  // Handle leaving a group room
  socket.on("leaveGroup", (groupName) => {
    if (groupName) {
      socket.leave(groupName);
      console.log(`User ${socket.id} left group: ${groupName}`);
    }
  });

  // Handle joining personal chat room
  socket.on("joinPersonalChat", async (data) => {
    try {
      const recipientId = typeof data === 'object' ? data.recipientId : data;
      const userId = typeof data === 'object' ? data.userId : null;
      
      if (!recipientId) {
        return socket.emit("error", { message: "Recipient ID is required" });
      }

      if (!userId || userId === 0) {
        console.log("Warning: userId not provided in joinPersonalChat");
        // Still allow joining room, but can't fetch messages without userId
        const roomId = `personal_0_${parseInt(recipientId)}`;
        socket.join(roomId);
        console.log(`User ${socket.id} joined personal chat room: ${roomId} (without userId)`);
        return;
      }

      // Generate room ID (sorted user IDs for consistency)
      const ids = [parseInt(userId), parseInt(recipientId)].sort((a, b) => a - b);
      const roomId = `personal_${ids[0]}_${ids[1]}`;
      
      // Leave all other personal chat rooms
      const rooms = Array.from(socket.rooms);
      rooms.forEach((room) => {
        if (room.startsWith("personal_") && room !== socket.id) {
          socket.leave(room);
        }
      });

      socket.join(roomId);
      console.log(`User ${socket.id} joined personal chat room: ${roomId}`);
      
      // Get and send personal messages
      try {
        const messages = await Chat.findAll({
          where: {
            [Op.and]: [
              { groupId: null }, // Only personal chats
              {
                [Op.or]: [
                  { userId: parseInt(userId), recipientId: parseInt(recipientId) },
                  { userId: parseInt(recipientId), recipientId: parseInt(userId) }
                ]
              }
            ]
          },
          include: [{ model: User, attributes: ["id", "name", "email"] }],
          order: [["createdAt", "ASC"]],
        });

        const formattedMessages = messages.map((msg) => ({
          id: msg.id,
          name: msg.name || msg.User?.name,
          message: msg.message,
          userId: msg.userId,
          recipientId: msg.recipientId,
          groupId: null,
          fileUrl: msg.fileUrl,
          fileType: msg.fileType,
          fileName: msg.fileName,
          isSeen: msg.isSeen || false,
          seenAt: msg.seenAt,
          createdAt: msg.createdAt,
          User: msg.User ? {
            id: msg.User.id,
            name: msg.User.name,
            email: msg.User.email
          } : null
        }));

        socket.emit("personalMessages", formattedMessages);
      } catch (queryError) {
        console.error("Error fetching personal messages in socket:", queryError);
        // Don't fail the join, just log the error
      }
    } catch (error) {
      console.log("Error joining personal chat:", error);
      console.error("Error details:", error.message, error.stack);
      socket.emit("error", { message: "Failed to join personal chat" });
    }
  });

  // Legacy support for getMessages (for backward compatibility)
  socket.on("getMessages", async (groupName) => {
    try {
      if (!groupName) {
        return socket.emit("error", { message: "Group name is required" });
      }

      const group = await Group.findOne({ where: { name: groupName } });
      if (!group) {
        return socket.emit("error", { message: "Group not found" });
      }

      const messages = await Chat.findAll({
        where: { groupId: group.dataValues.id },
        include: [{ model: User, attributes: ["id", "name", "email"] }],
        order: [["createdAt", "ASC"]],
      });

      // Format messages for client
      const formattedMessages = messages.map((msg) => ({
        id: msg.id,
        name: msg.name || msg.User?.name,
        message: msg.message,
        userId: msg.userId,
        groupId: msg.groupId,
        createdAt: msg.createdAt,
        User: msg.User ? {
          id: msg.User.id,
          name: msg.User.name,
          email: msg.User.email
        } : null
      }));

      socket.emit("messages", formattedMessages);
    } catch (error) {
      console.log("Error getting messages:", error);
      socket.emit("error", { message: "Failed to get messages" });
    }
  });

  socket.on("disconnect", () => {
    console.log("User disconnected:", socket.id);
  });
});

sequelize
  .sync()
  .then((result) => {
    const PORT = process.env.PORT || 5000;
    server.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
      console.log(`Socket.io server ready`);
      
      // Set up cron job to archive old messages every night at 2 AM
      // Cron format: minute hour day month dayOfWeek
      // '0 2 * * *' means: at 2:00 AM every day
      cron.schedule('0 2 * * *', async () => {
        console.log('='.repeat(50));
        console.log('Starting scheduled message archiving at', new Date().toISOString());
        console.log('='.repeat(50));
        
        try {
          const result = await archiveController.archiveOldMessages(1); // Archive messages older than 1 day
          
          if (result.error) {
            console.error('Archive process failed:', result.error);
          } else {
            console.log(`Archive process completed successfully:`);
            console.log(`  - Archived: ${result.archived} messages`);
            console.log(`  - Deleted: ${result.deleted} messages`);
          }
        } catch (error) {
          console.error('Error in scheduled archiving:', error);
        }
        
        console.log('='.repeat(50));
      }, {
        scheduled: true,
        timezone: "Asia/Kolkata" // Adjust to your timezone
      });
      
      console.log('Cron job scheduled: Message archiving will run daily at 2:00 AM');
    });
  })
  .catch((err) => console.log(err));