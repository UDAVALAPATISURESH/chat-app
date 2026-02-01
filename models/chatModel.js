const sequelize = require("../util/database");
const Sequelize = require("sequelize");

const Chat = sequelize.define("chats", {
  id: {
    type: Sequelize.INTEGER,
    allowNull: false,
    autoIncrement: true,
    primaryKey: true,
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
  isSeen: {
    type: Sequelize.BOOLEAN,
    defaultValue: false,
    allowNull: false,
  },
  seenAt: {
    type: Sequelize.DATE,
    allowNull: true,
  },
});

module.exports = Chat;