const Sequelize = require("sequelize")
const sequelize = new Sequelize(
    process.env.DB_SCHEMA || "app",
    process.env.DB_USER || "root",
    process.env.DB_PASSWORD || "",
    {
        dialect:"mysql",
        host: process.env.DB_HOST || "localhost",
        database: process.env.DB_NAME || "chat_app",
    }
);

module.exports = sequelize;