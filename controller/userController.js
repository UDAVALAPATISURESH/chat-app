const User = require("../models/userModel");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { Op } = require("sequelize");

/* ================= SIGN UP ================= */
const postUserSignUp = async (req, res) => {
  try {
    const { name, email, number, password } = req.body;

    if (!name || !email || !number || !password) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const existingUser = await User.findOne({
      where: {
        [Op.or]: [{ email }, { number }],
      },
    });

    if (existingUser) {
      // Provide specific error message
      if (existingUser.email === email) {
        return res.status(409).json({
          message: "Email already exists. Please use a different email.",
        });
      }
      if (existingUser.number === number) {
        return res.status(409).json({
          message: "Phone number already exists. Please use a different number.",
        });
      }
      return res.status(409).json({
        message: "Email or phone number already exists",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await User.create({
      name,
      email,
      number,
      password: hashedPassword,
    });

    return res.status(201).json({
      message: "User created successfully",
    });
  } catch (error) {
    console.log(error);
    return res.status(500).json({ message: "Server error" });
  }
};

/* ================= LOGIN ================= */
const postUserLogin = async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({
      where: {
        [Op.or]: [{ email }, { number: email }],
      },
    });

    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      return res.status(401).json({ message: "Incorrect password" });
    }

    const token = generateAccessToken(user.id, user.email);

    return res.status(200).json({
      message: "Login successful",
      token,
    });
  } catch (error) {
    console.log(error);
    return res.status(500).json({ message: "Server error" });
  }
};

/* ================= JWT ================= */
function generateAccessToken(id, email) {
  return jwt.sign(
    { userId: id, email },
    process.env.JWT_SECRET,
    { expiresIn: "1h" }
  );
}

/* ================= GET ALL USERS ================= */
const getAllUsers = async (req, res) => {
  try {
    const Chat = require("../models/chatModel");
    const currentUserId = req.user.id;
    
    // Get all users except the current user
    const users = await User.findAll({
      attributes: ["id", "name", "email", "number"],
      where: {
        id: {
          [Op.ne]: currentUserId, // Exclude current user
        },
      },
      order: [["name", "ASC"]],
    });

    // Get unread message counts for each user
    const usersWithCounts = await Promise.all(
      users.map(async (user) => {
        // Count unread messages (messages from this user to current user)
        // These are messages the current user received but may not have read
        const unreadCount = await Chat.count({
          where: {
            userId: user.id, // Messages sent by this user
            recipientId: currentUserId, // To current user
            groupId: null, // Personal messages only
          },
        });

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          number: user.number,
          unreadCount: unreadCount || 0,
        };
      })
    );

    return res.status(200).json({
      message: "Users fetched successfully",
      users: usersWithCounts,
    });
  } catch (error) {
    console.log(error);
    return res.status(500).json({ message: "Server error" });
  }
};

module.exports = {
  postUserSignUp,
  postUserLogin,
  getAllUsers,
};
