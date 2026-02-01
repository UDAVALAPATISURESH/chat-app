const Sequelize = require("sequelize");
const sequelize = require("../util/database");

const User = sequelize.define("users", {
  id: {
    type: Sequelize.INTEGER,
    autoIncrement: true,
    allowNull: false,
    primaryKey: true,
  },
  name: Sequelize.STRING,
  email: {
    type: Sequelize.STRING,
    unique: true, // Make email unique
    allowNull: false,
  },
  number: {
    type: Sequelize.STRING,
    unique: true, // Make phone number unique too
    allowNull: false,
  },
  password: Sequelize.STRING,
});

module.exports = User;