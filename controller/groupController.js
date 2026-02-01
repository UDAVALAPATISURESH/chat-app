const path = require("path");
const User = require("../models/userModel");
const Group = require("../models/groupModel");
const UserGroup = require("../models/userGroup");
const { Op } = require("sequelize");

exports.createGroup = async (req, res, next) => {
  try {
    const groupName = req.body.groupName?.trim();
    if (!groupName) {
      return res.status(400).json({ message: "Group name is required" });
    }

    // Check if group already exists
    const existingGroup = await Group.findOne({ where: { name: groupName } });
    if (existingGroup) {
      return res.status(400).json({ message: "Group name already exists" });
    }

    const admin = req.user.name;
    const members = req.body.members || [];

    const group = await Group.create({ name: groupName, admin: admin });

    if (members.length > 0) {
      const invitedMembers = await User.findAll({
        where: {
          email: {
            [Op.in]: members,
          },
        },
      });

      await Promise.all(
        invitedMembers.map(async (user) => {
          // Check if user is already in group
          const existing = await UserGroup.findOne({
            where: {
              userId: user.dataValues.id,
              groupId: group.dataValues.id,
            },
          });
          if (!existing) {
            await UserGroup.create({
              isadmin: false,
              userId: user.dataValues.id,
              groupId: group.dataValues.id,
            });
          }
        })
      );
    }

    // Add admin to group
    await UserGroup.create({
      isadmin: true,
      userId: req.user.id,
      groupId: group.dataValues.id,
    });

    res.status(201).json({ 
      message: "Group created successfully",
      group: group.dataValues.name, 
      members: members 
    });
  } catch (error) {
    console.log("Error creating group:", error);
    res.status(500).json({ message: "Error creating group" });
  }
};

exports.addToGroup = async (req, res, next) => {
  try {
    const groupName = req.body.groupName?.trim();
    const members = req.body.members || [];

    if (!groupName) {
      return res.status(400).json({ message: "Group name is required" });
    }

    if (members.length === 0) {
      return res.status(400).json({ message: "Please provide at least one member email" });
    }

    const group = await Group.findOne({ where: { name: groupName } });
    if (!group) {
      return res.status(404).json({ message: "Group doesn't exist!" });
    }

    const admin = await UserGroup.findOne({
      where: {
        [Op.and]: [{ isadmin: true }, { groupId: group.id }],
      },
    });

    if (!admin || admin.userId != req.user.id) {
      return res.status(403).json({ message: "Only Admins Can Add New Members" });
    }

    const invitedMembers = await User.findAll({
      where: {
        email: {
          [Op.in]: members,
        },
      },
    });

    if (invitedMembers.length === 0) {
      return res.status(404).json({ message: "No valid users found with provided emails" });
    }

    const addedMembers = [];
    await Promise.all(
      invitedMembers.map(async (user) => {
        // Check if user is already in group
        const existing = await UserGroup.findOne({
          where: {
            userId: user.dataValues.id,
            groupId: group.dataValues.id,
          },
        });
        if (!existing) {
          await UserGroup.create({
            isadmin: false,
            userId: user.dataValues.id,
            groupId: group.dataValues.id,
          });
          addedMembers.push(user.email);
        }
      })
    );

    if (addedMembers.length === 0) {
      return res.status(200).json({ message: "All provided users are already members of this group" });
    }

    res.status(201).json({ 
      message: `${addedMembers.length} member(s) added successfully!`,
      addedMembers: addedMembers
    });
  } catch (error) {
    console.log("Error adding to group:", error);
    res.status(500).json({ message: "Error adding members to group" });
  }
};

exports.getGroups = async (req, res, next) => {
  try {
    const Chat = require("../models/chatModel");
    const currentUserId = req.user.id;
    
    const groups = await Group.findAll({
      attributes: ["id", "name", "admin"],
      include: [
        {
          model: UserGroup,
          where: { userId: req.user.id },
        },
      ],
    });
    
    // Get unread message counts for each group
    const groupsWithCounts = await Promise.all(
      groups.map(async (group) => {
        // Count unread messages in this group (messages after user last viewed)
        // For now, count all messages in group as potential unread
        const unreadCount = await Chat.count({
          where: {
            groupId: group.id,
            userId: { [Op.ne]: currentUserId }, // Messages from others
          },
        });

        return {
          id: group.id,
          name: group.name,
          admin: group.admin,
          unreadCount: unreadCount || 0,
        };
      })
    );
    
    res.status(200).json({ groups: groupsWithCounts });
  } catch (error) {
    console.log(error);
  }
};

exports.deleteFromGroup = async (req, res, next) => {
  try {
    const groupName = req.body.groupName?.trim();
    const members = req.body.members || [];

    if (!groupName) {
      return res.status(400).json({ message: "Group name is required" });
    }

    if (members.length === 0) {
      return res.status(400).json({ message: "Please provide at least one member email" });
    }

    const group = await Group.findOne({ where: { name: groupName } });
    if (!group) {
      return res.status(404).json({ message: "Group doesn't exist!" });
    }

    const admin = await UserGroup.findOne({
      where: {
        [Op.and]: [{ isadmin: true }, { groupId: group.id }],
      },
    });

    if (!admin || admin.userId != req.user.id) {
      return res.status(403).json({ message: "Only Admins Can Delete Members" });
    }

    const invitedMembers = await User.findAll({
      where: {
        email: {
          [Op.in]: members,
        },
      },
    });

    if (invitedMembers.length === 0) {
      return res.status(404).json({ message: "No valid users found with provided emails" });
    }

    const deletedMembers = [];
    await Promise.all(
      invitedMembers.map(async (user) => {
        // Don't allow deleting admin
        if (user.dataValues.id === admin.userId) {
          return;
        }
        
        const deleted = await UserGroup.destroy({
          where: {
            [Op.and]: [
              {
                isadmin: false,
                userId: user.dataValues.id,
                groupId: group.dataValues.id,
              },
            ],
          },
        });
        if (deleted) {
          deletedMembers.push(user.email);
        }
      })
    );

    if (deletedMembers.length === 0) {
      return res.status(200).json({ message: "No members were removed (they may not be in the group or are admins)" });
    }

    res.status(200).json({ 
      message: `${deletedMembers.length} member(s) removed successfully!`,
      deletedMembers: deletedMembers
    });
  } catch (error) {
    console.log("Error deleting from group:", error);
    res.status(500).json({ message: "Error deleting members from group" });
  }
};

exports.groupMembers = async (req, res, next) => {
  try {
    const groupName = req.params.groupName;
    if (!groupName) {
      return res.status(400).json({ message: "Group name is required" });
    }

    const group = await Group.findOne({ where: { name: groupName } });
    if (!group) {
      return res.status(404).json({ message: "Group not found" });
    }

    const userGroup = await UserGroup.findAll({
      where: { groupId: group.dataValues.id },
    });

    const users = [];

    await Promise.all(
      userGroup.map(async (userGroupItem) => {
        const user = await User.findOne({
          where: { id: userGroupItem.dataValues.userId },
          attributes: ["id", "name", "email"],
        });
        if (user) {
          users.push({
            ...user.dataValues,
            isAdmin: userGroupItem.dataValues.isadmin,
          });
        }
      })
    );
    
    res.status(200).json({ users: users });
  } catch (error) {
    console.log("Error getting group members:", error);
    res.status(500).json({ message: "Error fetching group members" });
  }
};