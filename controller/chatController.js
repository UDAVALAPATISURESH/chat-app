const path = require("path");
const User = require("../models/userModel");
const Chat = require("../models/chatModel");
const Group = require("../models/groupModel");
const sequelize = require("../util/database");
const { Op } = require("sequelize");

exports.sendMessage = async (req, res, next) => {
  try {
    const group = await Group.findOne({
      where: { name: req.body.groupName },
    });

    if (!group) {
      return res.status(404).json({ message: "Group not found" });
    }

    const chat = await Chat.create({
      name: req.user.name,
      message: req.body.message,
      userId: req.user.id,
      groupId: group.dataValues.id,
    });

    // Get the created message with user details
    const messageWithUser = await Chat.findOne({
      where: { id: chat.id },
      include: [{ model: User, attributes: ["id", "name", "email"] }],
    });

    // Emit the new message only to clients in this specific group room
    const io = req.app.get("io");
    if (io) {
      // Format the message for the client
      const formattedMessage = {
        id: messageWithUser.id,
        name: messageWithUser.name || messageWithUser.User?.name,
        message: messageWithUser.message,
        userId: messageWithUser.userId,
        groupId: messageWithUser.groupId,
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

      // Emit to the specific group room only (not all clients)
      console.log(`Emitting newMessage to room: ${req.body.groupName}`);
      io.to(req.body.groupName).emit("newMessage", formattedMessage);
      console.log(`Message emitted successfully to group: ${req.body.groupName}`);
    } else {
      console.log("Socket.io instance not found - message not broadcasted");
    }

    return res.status(200).json({ message: "Success!", chat: messageWithUser });
  } catch (error) {
    console.log("Error sending message:", error);
    return res.status(400).json({ message: "Error sending message" });
  }
};