// Wait for DOM to be ready before accessing elements
let groupMembersBtn, createGroupBtn, addToGroupBtn, deleteFromGroupBtn, logoutBtn, groups;
let groupsTab, usersTab, usersList;

// Initialize when DOM is ready
document.addEventListener("DOMContentLoaded", () => {
  groupMembersBtn = document.getElementById("groupMembers");
  createGroupBtn = document.getElementById("createGroup");
  addToGroupBtn = document.getElementById("addToGroup");
  deleteFromGroupBtn = document.getElementById("deleteFromGroup");
  logoutBtn = document.getElementById("logout");
  groups = document.getElementById("groups");
  groupsTab = document.getElementById("groupsTab");
  usersTab = document.getElementById("usersTab");
  usersList = document.getElementById("usersList");

  // Set up event listeners
  if (groupMembersBtn) {
    groupMembersBtn.addEventListener("click", groupMembers);
  }
  if (createGroupBtn) {
    createGroupBtn.addEventListener("click", createGroup);
  }
  if (addToGroupBtn) {
    addToGroupBtn.addEventListener("click", addToGroup);
  }
  if (deleteFromGroupBtn) {
    deleteFromGroupBtn.addEventListener("click", deleteFromGroup);
  }
  if (logoutBtn) {
    logoutBtn.addEventListener("click", logout);
  }
  
  // Tab switching
  if (groupsTab) {
    groupsTab.addEventListener("click", () => switchTab('groups'));
  }
  if (usersTab) {
    usersTab.addEventListener("click", () => switchTab('users'));
  }
  
  // Load groups on page load
  getGroups();
  
  // Auto-resize textarea
  const messageTextArea = document.getElementById("messageTextArea");
  if (messageTextArea) {
    messageTextArea.addEventListener('input', function() {
      this.style.height = 'auto';
      this.style.height = (this.scrollHeight) + 'px';
    });
  }
});

// Update unread badge for a user
function updateUnreadBadge(userId, increment = true) {
  const userListItem = document.querySelector(`li[data-user-id="${userId}"]`);
  if (!userListItem) return;
  
  const userInfo = userListItem.querySelector(".user_info");
  if (!userInfo) return;
  
  let unreadBadge = userListItem.querySelector(".unread-badge");
  
  if (increment) {
    if (unreadBadge) {
      const currentCount = parseInt(unreadBadge.textContent) || 0;
      unreadBadge.textContent = currentCount + 1;
    } else {
      unreadBadge = document.createElement("span");
      unreadBadge.classList.add("unread-badge");
      unreadBadge.textContent = "1";
      userInfo.appendChild(unreadBadge);
    }
  } else {
    // Decrement or remove
    if (unreadBadge) {
      const currentCount = parseInt(unreadBadge.textContent) || 0;
      if (currentCount > 1) {
        unreadBadge.textContent = currentCount - 1;
      } else {
        unreadBadge.remove();
      }
    }
  }
}

// Make updateUnreadBadge globally accessible
window.updateUnreadBadge = updateUnreadBadge;

// Load personal chat messages
async function loadPersonalMessages(recipientId) {
  try {
    const token = localStorage.getItem("token");
    if (!token) {
      console.error("No token found");
      return;
    }

    // Use relative URL for deployment compatibility
    const apiUrl = window.location.origin;
    const res = await axios.get(
      `${apiUrl}/chat/getPersonalMessages/${recipientId}`,
      { headers: { Authorization: token } }
    );

    const chatBoxBody = document.getElementById("chatBoxBody");
    if (!chatBoxBody) return;

    chatBoxBody.innerHTML = "";
    
    if (res.data && res.data.messages && res.data.messages.length > 0) {
      // Get current user ID
      const decodedToken = JSON.parse(atob(token.split('.')[1]));
      const currentUserId = decodedToken.userId;
      
      // Display messages using the existing displayMessage function from chat.js
      if (window.displayPersonalMessages) {
        window.displayPersonalMessages(res.data.messages, currentUserId);
      } else {
        // Fallback: display messages directly
        res.data.messages.forEach((message) => {
          // This will be handled by chat.js displayMessage function
          if (window.displayMessage) {
            window.displayMessage(message, currentUserId);
          }
        });
      }
    }
  } catch (error) {
    console.error("Error loading personal messages:", error);
    if (error.response) {
      console.error("Response error:", error.response.data);
    }
  }
}

async function createGroup() {
  try {
    const groupName = prompt("Enter Group Name:");
    if (!groupName || groupName.trim() === "") {
      if (window.showNotification) {
        showNotification("Group name cannot be empty", "warning", 2000);
      }
      return;
    }

    const members = [];
    let userInput;
    while (userInput !== "done" && userInput !== null) {
      userInput = prompt(
        `Enter the email of users to add (or type "done" when finished):\n\nAlready added: ${members.length > 0 ? members.join(", ") : "None"}`
      );
      if (userInput && userInput !== "done" && userInput.trim() !== "") {
        // Basic email validation
        if (userInput.includes("@") && userInput.includes(".")) {
          members.push(userInput.trim());
        } else {
          if (window.showNotification) {
            showNotification("Please enter a valid email address", "warning", 2000);
          }
        }
      }
    }

    const token = localStorage.getItem("token");
    if (!token) {
      if (window.showNotification) {
        showNotification("Please login again", "error", 3000);
      }
      return;
    }

    // Use relative URL for deployment compatibility
    const apiUrl = window.location.origin;
    const res = await axios.post(
      `${apiUrl}/group/createGroup`,
      {
        groupName: groupName.trim(),
        members: members,
      },
      { headers: { Authorization: token } }
    );
    
    if (res.status === 201) {
      if (window.showNotification) {
        showNotification(res.data.message || `${groupName} Created Successfully!`, "success", 3000);
      }
      // Refresh groups list without page reload
      getGroups();
    }
  } catch (error) {
    console.error("Error creating group:", error);
    if (error.response) {
      if (window.showNotification) {
        showNotification(error.response.data.message || "Failed to create group", "error", 3000);
      }
    } else {
      if (window.showNotification) {
        showNotification("Something went wrong. Please try again.", "error", 3000);
      }
    }
  }
}

async function getGroups() {
  try {
    if (!groups) {
      groups = document.getElementById("groups");
      if (!groups) {
        console.error("Groups element not found");
        return;
      }
    }

    const token = localStorage.getItem("token");
    if (!token) {
      console.error("No token found");
      return;
    }

    // Use relative URL for deployment compatibility
    const apiUrl = window.location.origin;
    const res = await axios.get(`${apiUrl}/group/getGroups`, {
      headers: { Authorization: token },
    });
    
    if (!res.data || !res.data.groups) {
      console.error("Invalid response from server");
      return;
    }

    groups.innerHTML = "";
    
    if (res.data.groups.length === 0) {
      const li = document.createElement("li");
      li.innerHTML = '<div class="d-flex bd-highlight"><div class="user_info"><span>No groups found</span></div></div>';
      groups.appendChild(li);
      return;
    }
    
    res.data.groups.forEach((group) => {
      const li = document.createElement("li");
      const div1 = document.createElement("div");
      const div2 = document.createElement("div");
      const span = document.createElement("span");
      const p = document.createElement("p");

      div1.classList.add("d-flex", "bd-highlight");
      div2.className = "user_info";
      
      // Store group name in data attribute FIRST (before adding any other elements)
      li.setAttribute("data-group-name", group.name);
      
      // Create group name span with a specific class for easy identification
      span.classList.add("group-name");
      span.appendChild(document.createTextNode(group.name));
      p.appendChild(document.createTextNode(`${group.admin} is Admin`));

      div2.appendChild(span);
      div2.appendChild(p);
      
      // Add unread message badge AFTER the group name (so it doesn't interfere)
      if (group.unreadCount && group.unreadCount > 0) {
        const unreadBadge = document.createElement("span");
        unreadBadge.classList.add("unread-badge");
        unreadBadge.textContent = group.unreadCount > 99 ? "99+" : group.unreadCount;
        unreadBadge.title = `${group.unreadCount} unread message${group.unreadCount > 1 ? 's' : ''}`;
        div2.appendChild(unreadBadge);
      }

      div1.appendChild(div2);
      li.appendChild(div1);
      li.addEventListener("click", (e) => {
        // Prevent event bubbling
        e.stopPropagation();
        // Get group name from data attribute (most reliable)
        const groupName = li.getAttribute("data-group-name") || group.name;
        console.log("Group clicked, name from data attribute:", groupName);
        
        // Trigger group selection with proper event
        if (window.activeGroup) {
          // Create event object with the list item as target
          const clickEvent = {
            target: li,
            currentTarget: li,
            stopPropagation: () => {}
          };
          window.activeGroup(clickEvent);
        } else {
          // Fallback: manually set group and load messages
          localStorage.setItem("groupName", groupName);
          localStorage.setItem("chatType", "group");
          localStorage.removeItem("chatUserId");
          if (window.getMessages) {
            window.getMessages();
          }
        }
      });
      groups.appendChild(li);
    });
  } catch (error) {
    console.error("Error getting groups:", error);
    if (window.showNotification) {
      showNotification("Failed to load groups. Please try again.", "error", 3000);
    }
    console.error("Error getting groups:", error);
    if (error.response) {
      console.error("Response error:", error.response.data);
    }
  }
}

async function addToGroup() {
  try {
    const groupName = prompt("Enter Group Name:");
    if (!groupName || groupName.trim() === "") {
      if (window.showNotification) {
        showNotification("Group name cannot be empty", "warning", 2000);
      }
      return;
    }

    const members = [];
    let userInput;
    while (userInput !== "done" && userInput !== null) {
      userInput = prompt(
        `Enter the email of users to add (or type "done" when finished):\n\nAlready added: ${members.length > 0 ? members.join(", ") : "None"}`
      );
      if (userInput && userInput !== "done" && userInput.trim() !== "") {
        // Basic email validation
        if (userInput.includes("@") && userInput.includes(".")) {
          members.push(userInput.trim());
        } else {
          if (window.showNotification) {
            showNotification("Please enter a valid email address", "warning", 2000);
          }
        }
      }
    }

    if (members.length === 0) {
      if (window.showNotification) {
        showNotification("Please add at least one member", "warning", 2000);
      }
      return;
    }

    const token = localStorage.getItem("token");
    if (!token) {
      if (window.showNotification) {
        showNotification("Please login again", "error", 3000);
      }
      return;
    }

    // Use relative URL for deployment compatibility
    const apiUrl = window.location.origin;
    const res = await axios.post(
      `${apiUrl}/group/addToGroup`,
      {
        groupName: groupName.trim(),
        members: members,
      },
      {
        headers: { Authorization: token },
      }
    );
    
    if (window.showNotification) {
      showNotification(res.data.message, "success", 3000);
    }
    // Refresh groups list without page reload
    getGroups();
  } catch (error) {
    console.error("Error adding to group:", error);
    if (error.response) {
      alert(error.response.data.message || "Failed to add members");
    } else {
      alert("Something went wrong. Please try again.");
    }
  }
}
async function deleteFromGroup() {
  try {
    const groupName = prompt("Enter Group Name:");
    if (!groupName || groupName.trim() === "") {
      if (window.showNotification) {
        showNotification("Group name cannot be empty", "warning", 2000);
      }
      return;
    }

    const members = [];
    let userInput;
    while (userInput !== "done" && userInput !== null) {
      userInput = prompt(
        `Enter the email of users to remove (or type "done" when finished):\n\nAlready added: ${members.length > 0 ? members.join(", ") : "None"}`
      );
      if (userInput && userInput !== "done" && userInput.trim() !== "") {
        // Basic email validation
        if (userInput.includes("@") && userInput.includes(".")) {
          members.push(userInput.trim());
        } else {
          if (window.showNotification) {
            showNotification("Please enter a valid email address", "warning", 2000);
          }
        }
      }
    }

    if (members.length === 0) {
      if (window.showNotification) {
        showNotification("Please specify at least one member to remove", "warning", 2000);
      }
      return;
    }

    const token = localStorage.getItem("token");
    if (!token) {
      if (window.showNotification) {
        showNotification("Please login again", "error", 3000);
      }
      return;
    }

    const confirmed = confirm(`Are you sure you want to remove ${members.length} member(s) from ${groupName}?`);
    if (!confirmed) {
      return;
    }

    // Use relative URL for deployment compatibility
    const apiUrl = window.location.origin;
    const res = await axios.post(
      `${apiUrl}/group/deleteFromGroup`,
      {
        groupName: groupName.trim(),
        members: members,
      },
      {
        headers: { Authorization: token },
      }
    );
    
    if (window.showNotification) {
      showNotification(res.data.message, "success", 3000);
    }
    // Refresh groups list without page reload
    getGroups();
  } catch (error) {
    console.error("Error deleting from group:", error);
    if (error.response) {
      alert(error.response.data.message || "Failed to remove members");
    } else {
      alert("Something went wrong. Please try again.");
    }
  }
}

async function groupMembers() {
  try {
    const chatBoxBody = document.getElementById("chatBoxBody");
    if (!chatBoxBody) {
      console.error("chatBoxBody not found");
      return;
    }

    if (chatBoxBody.querySelector(".groupMembersDiv")) {
      const members = chatBoxBody.querySelectorAll(".groupMembersDiv");
      members.forEach((member) => {
        member.remove();
      });
    }
    const groupName = localStorage.getItem("groupName");
    if (!groupName || groupName == "") {
      if (window.showNotification) {
        showNotification("Select the Group whose Members you want to see!", "warning", 2000);
      }
      return;
    }
    const token = localStorage.getItem("token");
    if (!token) {
      if (window.showNotification) {
        showNotification("Please login again", "error", 3000);
      }
      return;
    }
    
    // Use relative URL for deployment compatibility
    const apiUrl = window.location.origin;
    const res = await axios.get(
      `${apiUrl}/group/groupMembers/${encodeURIComponent(groupName)}`,
      { headers: { Authorization: token } }
    );
    
    if (res.data.users && res.data.users.length > 0) {
      res.data.users.forEach((user) => {
        const div = document.createElement("div");
        div.classList.add(
          "d-flex",
          "justify-content-center",
          "groupMembersDiv",
          "text-white",
          "mb-2"
        );
        const p = document.createElement("p");
        const roleText = user.isAdmin ? "Admin" : "Member";
        p.appendChild(document.createTextNode(`${user.name} (${roleText})`));
        div.appendChild(p);
        chatBoxBody.appendChild(div);
      });
    } else {
      const div = document.createElement("div");
      div.classList.add(
        "d-flex",
        "justify-content-center",
        "groupMembersDiv",
        "text-white"
      );
      const p = document.createElement("p");
      p.appendChild(document.createTextNode("No members found"));
      div.appendChild(p);
      chatBoxBody.appendChild(div);
    }
  } catch (error) {
    console.error("Error getting group members:", error);
    if (error.response) {
      if (window.showNotification) {
        showNotification(error.response.data.message || "Failed to get group members", "error", 3000);
      }
    } else {
      if (window.showNotification) {
        showNotification("Something went wrong. Please try again.", "error", 3000);
      }
    }
  }
}

// Tab switching function
function switchTab(tab) {
  if (tab === 'groups') {
    if (groupsTab) groupsTab.classList.add('active');
    if (usersTab) usersTab.classList.remove('active');
    if (groups) groups.style.display = 'block';
    if (usersList) usersList.style.display = 'none';
  } else if (tab === 'users') {
    if (groupsTab) groupsTab.classList.remove('active');
    if (usersTab) usersTab.classList.add('active');
    if (groups) groups.style.display = 'none';
    if (usersList) usersList.style.display = 'block';
    // Load users when switching to users tab
    getAllUsers();
  }
}

// Get all users for personal chat
async function getAllUsers() {
  try {
    if (!usersList) {
      usersList = document.getElementById("usersList");
      if (!usersList) {
        console.error("Users list element not found");
        return;
      }
    }

    const token = localStorage.getItem("token");
    if (!token) {
      console.error("No token found");
      return;
    }

    // Use relative URL for deployment compatibility
    const apiUrl = window.location.origin;
    const res = await axios.get(`${apiUrl}/user/getAllUsers`, {
      headers: { Authorization: token },
    });
    
    if (!res.data || !res.data.users) {
      console.error("Invalid response from server");
      return;
    }

    usersList.innerHTML = "";
    
    if (res.data.users.length === 0) {
      const li = document.createElement("li");
      li.innerHTML = '<div class="d-flex bd-highlight"><div class="user_info"><span>No users found</span></div></div>';
      usersList.appendChild(li);
      return;
    }

    res.data.users.forEach((user) => {
      const li = document.createElement("li");
      li.setAttribute("data-user-id", user.id);
      const div1 = document.createElement("div");
      const div2 = document.createElement("div");
      const span = document.createElement("span");
      const p = document.createElement("p");
      const chatBtn = document.createElement("button");

      div1.classList.add("d-flex", "bd-highlight", "align-items-center");
      div2.className = "user_info";
      div2.style.flex = "1";
      
      span.appendChild(document.createTextNode(user.name));
      
      // Show email or phone
      const contactInfo = user.email || user.number || "No contact";
      p.appendChild(document.createTextNode(contactInfo));
      
      // Add unread message badge if there are unread messages
      if (user.unreadCount && user.unreadCount > 0) {
        const unreadBadge = document.createElement("span");
        unreadBadge.classList.add("unread-badge");
        unreadBadge.textContent = user.unreadCount > 99 ? "99+" : user.unreadCount;
        unreadBadge.title = `${user.unreadCount} unread message${user.unreadCount > 1 ? 's' : ''}`;
        div2.appendChild(unreadBadge);
      }
      
      chatBtn.classList.add("chat-user-btn");
      chatBtn.innerHTML = '<i class="fas fa-comment"></i> Chat';
      chatBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        startPersonalChat(user);
      });

      div2.appendChild(span);
      div2.appendChild(p);
      div1.appendChild(div2);
      div1.appendChild(chatBtn);
      li.appendChild(div1);
      usersList.appendChild(li);
    });
  } catch (error) {
    console.error("Error getting users:", error);
    if (error.response) {
      console.error("Response error:", error.response.data);
    }
  }
}

// Start personal chat with a user
function startPersonalChat(user) {
  // Store the chat type and user info
  localStorage.setItem("chatType", "personal");
  localStorage.setItem("chatUserId", user.id);
  localStorage.setItem("chatUserName", user.name);
  localStorage.setItem("chatUserEmail", user.email);
  localStorage.setItem("groupName", ""); // Clear group name
  
  // Mark messages as read by removing unread badge
  const userListItem = document.querySelector(`li[data-user-id="${user.id}"]`);
  if (userListItem) {
    const unreadBadge = userListItem.querySelector(".unread-badge");
    if (unreadBadge) {
      unreadBadge.remove();
    }
  }
  
  // Update the header to show user name
  const groupNameHeading = document.getElementById("groupNameHeading");
  if (groupNameHeading) {
    groupNameHeading.innerHTML = "";
    const span = document.createElement("span");
    span.appendChild(document.createTextNode(user.name));
    groupNameHeading.appendChild(span);
  }
  
  // Clear chat body
  const chatBoxBody = document.getElementById("chatBoxBody");
  if (chatBoxBody) {
    chatBoxBody.innerHTML = "";
  }
  
  // Get current user ID from token
  const token = localStorage.getItem("token");
  if (!token) {
    if (window.showNotification) {
      showNotification("Please login again", "error", 3000);
    }
    return;
  }
  
  try {
    const decodedToken = JSON.parse(atob(token.split('.')[1]));
    const currentUserId = decodedToken.userId;
    
    // Join personal chat room and load messages
    if (window.socket) {
      window.socket.emit("joinPersonalChat", {
        userId: currentUserId,
        recipientId: user.id
      });
    }
    
    // Load personal chat messages
    loadPersonalMessages(user.id);
  } catch (error) {
    console.error("Error starting personal chat:", error);
    if (window.showNotification) {
      showNotification("Error starting chat. Please try again.", "error", 3000);
    }
  }
}

function logout() {
  try {
    // Clear all local storage
    localStorage.clear();
    
    // Disconnect socket if it exists (from chat.js)
    if (window.socket && typeof window.socket.disconnect === 'function') {
      window.socket.disconnect();
    }
    
    // Redirect to login page
    window.location.href = "../views/login.html";
  } catch (error) {
    console.error("Error during logout:", error);
    // Still try to redirect even if there's an error
    window.location.href = "/views/login.html";
  }
}