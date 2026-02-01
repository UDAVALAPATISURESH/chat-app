const User = require("../models/userModel");
const Chat = require("../models/chatModel");
const { Op } = require("sequelize");

// Generate unique room ID for personal chat (sorted user IDs)
function getPersonalRoomId(userId1, userId2) {
  const ids = [parseInt(userId1), parseInt(userId2)].sort((a, b) => a - b);
  return `personal_${ids[0]}_${ids[1]}`;
}

// Send personal message
exports.sendPersonalMessage = async (req, res, next) => {
  try {
    const { message, recipientId } = req.body;
    const senderId = req.user.id;

    if (!message || !message.trim()) {
      return res.status(400).json({ message: "Message cannot be empty" });
    }

    if (!recipientId) {
      return res.status(400).json({ message: "Recipient ID is required" });
    }

    if (parseInt(recipientId) === senderId) {
      return res.status(400).json({ message: "Cannot send message to yourself" });
    }

    // Verify recipient exists
    const recipient = await User.findByPk(recipientId);
    if (!recipient) {
      return res.status(404).json({ message: "Recipient not found" });
    }

    // Create personal chat message (groupId is null for personal chats)
    const chat = await Chat.create({
      name: req.user.name,
      message: message.trim(),
      userId: senderId,
      recipientId: parseInt(recipientId),
      groupId: null, // null for personal chats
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
        isSeen: messageWithUser.isSeen || false,
        seenAt: messageWithUser.seenAt,
        createdAt: messageWithUser.createdAt,
        User: messageWithUser.User ? {
          id: messageWithUser.User.id,
          name: messageWithUser.User.name,
          email: messageWithUser.User.email
        } : null
      };

      console.log(`Emitting personal message to room: ${roomId}`);
      io.to(roomId).emit("newPersonalMessage", formattedMessage);
      console.log(`Personal message emitted successfully to room: ${roomId}`);
    } else {
      console.log("Socket.io instance not found - personal message not broadcasted");
    }

    return res.status(200).json({ message: "Message sent!", chat: messageWithUser });
  } catch (error) {
    console.log("Error sending personal message:", error);
    console.error("Error details:", error.message, error.stack);
    return res.status(500).json({ message: "Error sending message", error: error.message });
  }
};

// Get personal chat messages
exports.getPersonalMessages = async (req, res, next) => {
  try {
    const { recipientId } = req.params;
    const currentUserId = req.user.id;

    if (!recipientId) {
      return res.status(400).json({ message: "Recipient ID is required" });
    }

    // Get messages where current user is sender and recipient is target, or vice versa
    const messages = await Chat.findAll({
      where: {
        [Op.and]: [
          { groupId: null }, // Only personal chats (groupId is null)
          {
            [Op.or]: [
              { userId: currentUserId, recipientId: parseInt(recipientId) },
              { userId: parseInt(recipientId), recipientId: currentUserId }
            ]
          }
        ]
      },
      include: [{ model: User, attributes: ["id", "name", "email"] }],
      order: [["createdAt", "ASC"]],
    });

    // Format messages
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

    return res.status(200).json({ messages: formattedMessages });
  } catch (error) {
    console.log("Error getting personal messages:", error);
    console.error("Error details:", error.message, error.stack);
    return res.status(500).json({ message: "Error fetching messages", error: error.message });
  }
};
