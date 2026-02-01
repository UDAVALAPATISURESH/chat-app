const Chat = require("../models/chatModel");
const ArchivedChat = require("../models/archivedChatModel");
const { Op } = require("sequelize");

/**
 * Archive messages older than specified days
 * @param {number} daysOld - Number of days old (default: 1)
 * @returns {Promise<{archived: number, deleted: number, error: string|null}>}
 */
async function archiveOldMessages(daysOld = 1) {
  try {
    console.log(`Starting archive process for messages older than ${daysOld} day(s)...`);
    
    // Calculate the cutoff date (messages older than this will be archived)
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysOld);
    cutoffDate.setHours(0, 0, 0, 0); // Start of the day
    
    console.log(`Cutoff date: ${cutoffDate.toISOString()}`);
    
    // Find all messages older than cutoffDate
    const oldMessages = await Chat.findAll({
      where: {
        createdAt: {
          [Op.lt]: cutoffDate, // Less than cutoff date
        },
      },
      order: [["createdAt", "ASC"]],
    });
    
    if (oldMessages.length === 0) {
      console.log("No messages to archive.");
      return {
        archived: 0,
        deleted: 0,
        error: null,
      };
    }
    
    console.log(`Found ${oldMessages.length} messages to archive.`);
    
    // Prepare archived messages data
    const archivedData = oldMessages.map((msg) => ({
      originalId: msg.id,
      name: msg.name,
      message: msg.message,
      recipientId: msg.recipientId,
      fileUrl: msg.fileUrl,
      fileType: msg.fileType,
      fileName: msg.fileName,
      userId: msg.userId,
      groupId: msg.groupId,
      originalCreatedAt: msg.createdAt,
      originalUpdatedAt: msg.updatedAt,
      archivedAt: new Date(),
    }));
    
    // Bulk insert into ArchivedChat table
    await ArchivedChat.bulkCreate(archivedData, {
      ignoreDuplicates: true, // In case of re-run, don't duplicate
    });
    
    console.log(`Archived ${archivedData.length} messages to archivedChats table.`);
    
    // Get the IDs of archived messages for deletion
    const archivedIds = oldMessages.map((msg) => msg.id);
    
    // Delete archived messages from Chat table
    const deletedCount = await Chat.destroy({
      where: {
        id: {
          [Op.in]: archivedIds,
        },
      },
    });
    
    console.log(`Deleted ${deletedCount} messages from chats table.`);
    
    return {
      archived: archivedData.length,
      deleted: deletedCount,
      error: null,
    };
  } catch (error) {
    console.error("Error archiving messages:", error);
    return {
      archived: 0,
      deleted: 0,
      error: error.message,
    };
  }
}

/**
 * Get archived messages for a group
 * @param {number} groupId - Group ID
 * @param {number} limit - Number of messages to retrieve
 * @param {number} offset - Offset for pagination
 * @returns {Promise<Array>}
 */
async function getArchivedGroupMessages(groupId, limit = 50, offset = 0) {
  try {
    const messages = await ArchivedChat.findAll({
      where: {
        groupId: groupId,
      },
      order: [["originalCreatedAt", "DESC"]],
      limit: limit,
      offset: offset,
    });
    
    return messages;
  } catch (error) {
    console.error("Error fetching archived group messages:", error);
    throw error;
  }
}

/**
 * Get archived personal messages between two users
 * @param {number} userId1 - First user ID
 * @param {number} userId2 - Second user ID
 * @param {number} limit - Number of messages to retrieve
 * @param {number} offset - Offset for pagination
 * @returns {Promise<Array>}
 */
async function getArchivedPersonalMessages(userId1, userId2, limit = 50, offset = 0) {
  try {
    const messages = await ArchivedChat.findAll({
      where: {
        groupId: null,
        [Op.or]: [
          { userId: userId1, recipientId: userId2 },
          { userId: userId2, recipientId: userId1 },
        ],
      },
      order: [["originalCreatedAt", "DESC"]],
      limit: limit,
      offset: offset,
    });
    
    return messages;
  } catch (error) {
    console.error("Error fetching archived personal messages:", error);
    throw error;
  }
}

module.exports = {
  archiveOldMessages,
  getArchivedGroupMessages,
  getArchivedPersonalMessages,
};
