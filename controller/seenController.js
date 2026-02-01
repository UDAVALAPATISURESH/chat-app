const Chat = require("../models/chatModel");
const Group = require("../models/groupModel");
const { Op } = require("sequelize");

// Mark messages as seen
exports.markAsSeen = async (req, res) => {
  try {
    const userId = req.user.id;
    const { messageIds, groupName, recipientId } = req.body;

    if (messageIds && Array.isArray(messageIds) && messageIds.length > 0) {
      // Mark specific messages as seen
      await Chat.update(
        {
          isSeen: true,
          seenAt: new Date(),
        },
        {
          where: {
            id: { [Op.in]: messageIds },
            userId: { [Op.ne]: userId }, // Only mark messages not sent by current user
          },
        }
      );
    } else if (groupName) {
      // Find group by name first
      const group = await Group.findOne({ where: { name: groupName } });
      if (group) {
        // Mark all unread messages in group as seen
        await Chat.update(
          {
            isSeen: true,
            seenAt: new Date(),
          },
          {
            where: {
              groupId: group.id,
              userId: { [Op.ne]: userId },
              isSeen: false,
            },
          }
        );
      }
    } else if (recipientId) {
      // Mark all unread personal messages as seen
      await Chat.update(
        {
          isSeen: true,
          seenAt: new Date(),
        },
        {
          where: {
            [Op.or]: [
              { userId: parseInt(recipientId), recipientId: userId },
              { userId: userId, recipientId: parseInt(recipientId) },
            ],
            groupId: null,
            userId: { [Op.ne]: userId },
            isSeen: false,
          },
        }
      );
    }

    return res.status(200).json({ message: "Messages marked as seen" });
  } catch (error) {
    console.error("Error marking messages as seen:", error);
    return res.status(500).json({ message: "Error marking messages as seen" });
  }
};
