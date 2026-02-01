const sequelize = require("../util/database");
const Sequelize = require("sequelize");

const ArchivedChat = sequelize.define("archivedChats", {
  id: {
    type: Sequelize.INTEGER,
    allowNull: false,
    autoIncrement: true,
    primaryKey: true,
  },
  originalId: {
    type: Sequelize.INTEGER,
    allowNull: false,
    comment: "Original chat ID before archiving",
  },
  name: {
    type: Sequelize.STRING,
  },
  message: {
    type: Sequelize.STRING,
  },
  recipientId: {
    type: Sequelize.INTEGER,
    allowNull: true, // null for group chats, userId for personal chats
  },
  fileUrl: {
    type: Sequelize.STRING,
    allowNull: true, // URL to uploaded file (image, video, document)
  },
  fileType: {
    type: Sequelize.STRING,
    allowNull: true, // 'image', 'video', 'document', etc.
  },
  fileName: {
    type: Sequelize.STRING,
    allowNull: true, // Original file name
  },
  userId: {
    type: Sequelize.INTEGER,
    allowNull: false,
  },
  groupId: {
    type: Sequelize.INTEGER,
    allowNull: true, // null for personal chats
  },
  archivedAt: {
    type: Sequelize.DATE,
    allowNull: false,
    defaultValue: Sequelize.NOW,
    comment: "When this message was archived",
  },
  // Preserve original timestamps
  originalCreatedAt: {
    type: Sequelize.DATE,
    allowNull: false,
    comment: "Original createdAt from chats table",
  },
  originalUpdatedAt: {
    type: Sequelize.DATE,
    allowNull: true,
    comment: "Original updatedAt from chats table",
  },
});

module.exports = ArchivedChat;
