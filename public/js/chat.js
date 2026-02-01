// Wait for DOM to be ready before accessing elements
let messageTextArea, messageSendBtn, chatBoxBody, uiGroup, groupNameHeading;
// Make socket globally accessible for logout function
window.socket = null;
let socket;

// Initialize socket and DOM elements when DOM is ready
document.addEventListener("DOMContentLoaded", () => {
  messageTextArea = document.getElementById("messageTextArea");
  messageSendBtn = document.getElementById("messageSendBtn");
  chatBoxBody = document.getElementById("chatBoxBody");
  uiGroup = document.getElementById("groups");
  groupNameHeading = document.getElementById("groupNameHeading");

  // Initialize socket connection
  // Use the same origin as the current page for deployment compatibility
  const socketUrl = window.location.origin;
  
  console.log("Connecting to Socket.IO server at:", socketUrl);
  
  socket = io(socketUrl, {
    reconnection: true,
    reconnectionDelay: 1000,
    reconnectionAttempts: Infinity,
    timeout: 20000,
    transports: ['websocket', 'polling']
  });
  // Make socket globally accessible
  window.socket = socket;

  // Set up socket event listeners
  setupSocketListeners();
  
  // Set up UI event listeners
  setupUIListeners();
  
  // Initialize localStorage
  localStorage.setItem("groupName", "");
  localStorage.setItem("chats", JSON.stringify([]));
  
  // Auto-focus message textarea when page loads
  if (messageTextArea) {
    messageTextArea.focus();
  }
  
  // Initialize AI features
  initializeAIFeatures();
});

function setupSocketListeners() {
  if (!socket) return;

  // Set up newMessage listener as soon as socket object is available
  // It will work once the socket connects
  setupNewMessageListener();
  setupPersonalMessageListener();

  socket.on("connect", () => {
    console.log("Connected to server");
    // Show connection status if needed
    if (groupNameHeading) {
      const statusIndicator = document.getElementById("connectionStatus");
      if (statusIndicator) {
        statusIndicator.textContent = "● Connected";
        statusIndicator.style.color = "green";
      }
    }
    // Ensure listeners are set up after connection
    setupNewMessageListener();
    setupPersonalMessageListener();
    
    // Set up messages listener once on connect (for group messages)
    socket.on("messages", (messages) => {
      if (!chatBoxBody) {
        console.error("chatBoxBody not found when receiving messages");
        return;
      }
      const token = localStorage.getItem("token");
      if (!token) {
        console.error("No token found when processing messages");
        return;
      }
      
      try {
        const decodedToken = decodeToken(token);
        const userId = decodedToken.userId;
        const currentGroup = localStorage.getItem("groupName");
        const chatType = localStorage.getItem("chatType");
        
        // Only process if we're in a group chat
        if (chatType !== "group") {
          console.log("Ignoring messages - not in group chat");
          return;
        }
        
        console.log("Received messages from server for group:", currentGroup, "Count:", messages?.length || 0);
        chatBoxBody.innerHTML = "";
        lastDisplayedDate = null;
        if (messages && messages.length > 0) {
          messages.forEach((message) => {
            displayMessage(message, userId);
          });
          setTimeout(() => {
            chatBoxBody.scrollTop = chatBoxBody.scrollHeight;
          }, 100);
        } else {
          const noMessagesDiv = document.createElement("div");
          noMessagesDiv.style.textAlign = "center";
          noMessagesDiv.style.padding = "20px";
          noMessagesDiv.style.color = "rgba(255, 255, 255, 0.6)";
          noMessagesDiv.textContent = "No messages yet. Start the conversation!";
          chatBoxBody.appendChild(noMessagesDiv);
        }
      } catch (error) {
        console.error("Error processing messages:", error);
      }
    });
    
    // If user is already in a group, rejoin it
    const currentGroup = localStorage.getItem("groupName");
    const chatType = localStorage.getItem("chatType");
    if (currentGroup && chatType === "group") {
      console.log("Rejoining group after connect:", currentGroup);
      socket.emit("joinGroup", currentGroup);
    }
    
    // If user is in personal chat, rejoin it
    const recipientId = localStorage.getItem("chatUserId");
    if (chatType === "personal" && recipientId) {
      const token = localStorage.getItem("token");
      if (token) {
        try {
          const decodedToken = decodeToken(token);
          const userId = decodedToken.userId;
          console.log("Rejoining personal chat after connect:", recipientId);
          socket.emit("joinPersonalChat", {
            userId: userId,
            recipientId: recipientId
          });
        } catch (error) {
          console.error("Error rejoining personal chat:", error);
        }
      }
    }
  });


  socket.on("reconnect", (attemptNumber) => {
    console.log("Reconnected after", attemptNumber, "attempts");
    // Rejoin the current group room if one is selected
    const currentGroup = localStorage.getItem("groupName");
    if (currentGroup) {
      socket.emit("joinGroup", currentGroup);
    }
  });

  socket.on("connect_error", (error) => {
    console.error("Socket connection error:", error);
    console.error("Error details:", {
      message: error.message,
      type: error.type,
      description: error.description
    });
    // Don't show alert on every connection error, just log it
    // The reconnection will handle it
  });

  socket.on("error", (error) => {
    console.error("Socket error:", error);
  });

  socket.on("disconnect", (reason) => {
    console.log("Disconnected from server. Reason:", reason);
    const statusIndicator = document.getElementById("connectionStatus");
    if (statusIndicator) {
      statusIndicator.textContent = "● Disconnected";
      statusIndicator.style.color = "red";
    }
    
    // If disconnect was due to server closing, try to reconnect
    if (reason === "io server disconnect") {
      socket.connect();
    }
  });
}


// Make activeGroup globally accessible
window.activeGroup = async function activeGroup(e) {
  if (!chatBoxBody || !groupNameHeading || !socket) {
    console.error("Required elements or socket not initialized");
    return;
  }

  chatBoxBody.innerHTML = "";
  localStorage.setItem("chats", JSON.stringify([]));
  groupNameHeading.innerHTML = "";
  const activeLi = document.getElementsByClassName("active");
  if (activeLi.length != 0) {
    activeLi[0].removeAttribute("class", "active");
  }
  let li = e.target;
  while (li && li.tagName !== "LI") {
    li = li.parentElement;
  }
  if (!li) {
    console.error("Could not find list item");
    return;
  }
  li.setAttribute("class", "active");
  
  // Get group name from data attribute (most reliable - set when group list is created)
  let groupName = li.getAttribute("data-group-name");
  
  if (!groupName) {
    // Fallback: Find the span with class "group-name" or first span that's not unread-badge
    const userInfo = li.querySelector(".user_info");
    if (!userInfo) {
      console.error("Could not find user_info in list item");
      return;
    }
    
    // Try to find span with group-name class first
    const groupNameSpan = userInfo.querySelector("span.group-name");
    if (groupNameSpan) {
      groupName = groupNameSpan.textContent.trim();
    } else {
      // Fallback: Get all spans and find the one that's NOT the unread badge
      const allSpans = userInfo.querySelectorAll("span");
      for (let span of allSpans) {
        // Skip if it's the unread badge
        if (span.classList.contains("unread-badge")) {
          continue;
        }
        // The first non-badge span should be the group name
        const text = span.textContent.trim();
        if (text && !/^\d+$/.test(text) && text !== "99+") { // Not just a number
          groupName = text;
          break;
        }
      }
    }
    
    if (!groupName) {
      console.error("Could not extract group name from list item");
      if (window.showNotification) {
        showNotification("Could not identify group. Please try again.", "error", 2000);
      }
      return;
    }
    
    // Store it for future use
    li.setAttribute("data-group-name", groupName);
  }
  
  console.log("Group selected:", groupName);
  
  if (!groupName) {
    console.error("Group name is empty");
    if (window.showNotification) {
      showNotification("Invalid group selected", "error", 2000);
    }
    return;
  }
  
  // Leave previous group room if exists
  const previousGroup = localStorage.getItem("groupName");
  if (previousGroup && previousGroup !== groupName && socket) {
    console.log("Leaving previous group:", previousGroup);
    socket.emit("leaveGroup", previousGroup);
  }
  
  localStorage.setItem("groupName", groupName);
  localStorage.setItem("chatType", "group"); // Set chat type to group
  localStorage.removeItem("chatUserId"); // Clear personal chat user ID
  
  // Clear unread badge for this group (marking as read)
  const unreadBadge = li.querySelector(".unread-badge");
  if (unreadBadge) {
    unreadBadge.remove();
  }
  
  const span = document.createElement("span");
  span.appendChild(document.createTextNode(groupName));
  groupNameHeading.innerHTML = ""; // Clear first
  groupNameHeading.appendChild(span);
  
  // Clear any existing suggestions when switching groups
  hidePredictiveSuggestions();
  
  // Join the new group room and get messages
  if (socket && socket.connected) {
    console.log("Socket is connected, joining group and loading messages");
    // Ensure newMessage listener is set up
    setupNewMessageListener();
    // Join group and get messages
    getMessages();
  } else {
    console.error("Socket not connected!");
    if (window.showNotification) {
      showNotification("Connection lost. Please refresh the page.", "error", 3000);
    }
  }
}

async function messageSend(e) {
  // Prevent any form submission or page reload
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  
  try {
    if (!messageTextArea || !chatBoxBody) {
      console.error("Message elements not initialized");
      return false;
    }

    if (chatBoxBody.querySelector(".groupMembersDiv")) {
      const members = chatBoxBody.querySelectorAll(".groupMembersDiv");
      members.forEach((member) => {
        member.remove();
      });
    }
    const message = messageTextArea.value.trim();
    if (!message) {
      if (window.showNotification) {
        showNotification("Message cannot be empty", "warning", 2000);
      }
      return false;
    }
    
    const token = localStorage.getItem("token");
    if (!token) {
      if (window.showNotification) {
        showNotification("Please login again", "error", 3000);
      }
      return;
    }
    
    // Check if it's a personal chat or group chat
    const chatType = localStorage.getItem("chatType");
    const recipientId = localStorage.getItem("chatUserId");
    const groupName = localStorage.getItem("groupName");
    
    let res;
    if (chatType === "personal" && recipientId) {
      // Send personal message
      const apiUrl = window.location.origin;
      res = await axios.post(
        `${apiUrl}/chat/sendPersonalMessage/`,
        {
          message: message,
          recipientId: recipientId,
        },
        { headers: { Authorization: token } }
      );
    } else if (groupName && groupName !== "") {
      // Send group message
      const apiUrl = window.location.origin;
      res = await axios.post(
        `${apiUrl}/chat/sendMessage/`,
        {
          message: message,
          groupName: groupName,
        },
        { headers: { Authorization: token } }
      );
    } else {
      if (window.showNotification) {
        showNotification("Select a group or user to send the message", "warning", 2000);
      }
      return false;
    }
    
    if (res.status === 200) {
      messageTextArea.value = "";
      hidePredictiveSuggestions(); // Hide suggestions after sending
      lastPredictiveText = ""; // Reset predictive text
      // Messages will be updated via socket.io automatically
    }
    return false; // Prevent form submission
  } catch (error) {
    console.error("Error sending message:", error);
    if (window.showNotification) {
      if (error.response) {
        showNotification(error.response.data.message || "Failed to send message", "error", 3000);
      } else {
        showNotification("Something went wrong. Please try again.", "error", 3000);
      }
    }
    return false; // Prevent form submission even on error
  }
}

function decodeToken(token) {
  const base64Url = token.split(".")[1];
  const base64 = base64Url.replace(/-/g, "+").replace(/_/g, "/");
  const jsonPayload = decodeURIComponent(
    atob(base64)
      .split("")
      .map(function (c) {
        return "%" + ("00" + c.charCodeAt(0).toString(16)).slice(-2);
      })
      .join("")
  );

  return JSON.parse(jsonPayload);
}

// Format date header like WhatsApp (Today, Yesterday, or date)
function formatDateHeader(dateString) {
  if (!dateString) return "";
  
  const messageDate = new Date(dateString);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const messageDay = new Date(messageDate.getFullYear(), messageDate.getMonth(), messageDate.getDate());
  
  // Determine date label
  if (messageDay.getTime() === today.getTime()) {
    return "Today";
  } else if (messageDay.getTime() === yesterday.getTime()) {
    return "Yesterday";
  } else {
    // Format as "DD MMM YYYY" (e.g., "15 Dec 2024")
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const day = messageDate.getDate();
    const month = months[messageDate.getMonth()];
    const year = messageDate.getFullYear();
    return `${day} ${month} ${year}`;
  }
}

// Format time only (HH:MM AM/PM) for message bubbles
function formatMessageTime(dateString) {
  if (!dateString) return "";
  
  const messageDate = new Date(dateString);
  const hours = messageDate.getHours();
  const minutes = messageDate.getMinutes();
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const displayHours = hours % 12 || 12;
  const displayMinutes = minutes < 10 ? '0' + minutes : minutes;
  return `${displayHours}:${displayMinutes} ${ampm}`;
}

// Get date key for comparison (YYYY-MM-DD)
function getDateKey(dateString) {
  if (!dateString) return "";
  const date = new Date(dateString);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

// Track last displayed date to show date separators
let lastDisplayedDate = null;

function displayDateSeparator(dateString) {
  if (!chatBoxBody || !dateString) return;
  
  const currentDateKey = getDateKey(dateString);
  
  // Only show separator if date changed
  if (lastDisplayedDate !== currentDateKey) {
    lastDisplayedDate = currentDateKey;
    
    const dateSeparator = document.createElement("div");
    dateSeparator.classList.add("date-separator");
    const dateLabel = formatDateHeader(dateString);
    dateSeparator.appendChild(document.createTextNode(dateLabel));
    chatBoxBody.appendChild(dateSeparator);
  }
}

function displayMessage(message, userId) {
  if (!chatBoxBody || !message) {
    console.error("chatBoxBody or message is null");
    return;
  }

  // Show date separator if date changed
  displayDateSeparator(message.createdAt);

  const messageWrapper = document.createElement("div");
  messageWrapper.classList.add("message-wrapper");
  messageWrapper.setAttribute("data-message-id", message.id);
  chatBoxBody.appendChild(messageWrapper);

  const isOwnMessage = message.userId == userId;

  // Message container
  const messageBox = document.createElement("div");
  messageBox.classList.add(
    "d-flex",
    isOwnMessage ? "justify-content-end" : "justify-content-start",
    "mb-2",
    "px-2"
  );

  // Message bubble
  const messageBubble = document.createElement("div");
  messageBubble.classList.add(isOwnMessage ? "msg_bubble_send" : "msg_bubble");
  
  // Sender name (only for received messages)
  if (!isOwnMessage) {
    const senderName = document.createElement("div");
    senderName.classList.add("msg_sender_name");
    senderName.appendChild(document.createTextNode(message.name || message.User?.name || "Unknown"));
    messageBubble.appendChild(senderName);
  }

  // Message text (if exists)
  if (message.message) {
    const messageText = document.createElement("div");
    messageText.classList.add("msg_text");
    messageText.appendChild(document.createTextNode(message.message));
    messageBubble.appendChild(messageText);
  }
  
  // Display media if present
  if (message.fileUrl) {
    const mediaContainer = document.createElement("div");
    mediaContainer.classList.add("msg_media");
    
    // Handle both S3 URLs (full URLs) and local URLs (relative paths)
    const getMediaUrl = (url) => {
      // If it's already a full URL (S3), use it directly
      if (url.startsWith("http://") || url.startsWith("https://")) {
        return url;
      }
      // Otherwise, it's a local URL, prepend server URL
      const apiUrl = window.location.origin;
      return `${apiUrl}${url}`;
    };
    
    const mediaUrl = getMediaUrl(message.fileUrl);
    
    if (message.fileType === "image") {
      // WhatsApp-style image with caption overlay
      const imgWrapper = document.createElement("div");
      imgWrapper.classList.add("msg_image_wrapper");
      
      const img = document.createElement("img");
      img.src = mediaUrl;
      img.alt = message.fileName || "Image";
      img.classList.add("msg_image");
      img.addEventListener("click", () => {
        window.open(img.src, "_blank");
      });
      imgWrapper.appendChild(img);
      
      // Add caption if message text exists
      if (message.message) {
        const caption = document.createElement("div");
        caption.classList.add("msg_image_caption");
        caption.textContent = message.message;
        imgWrapper.appendChild(caption);
      }
      
      mediaContainer.appendChild(imgWrapper);
    } else if (message.fileType === "video") {
      // WhatsApp-style video player
      const videoWrapper = document.createElement("div");
      videoWrapper.classList.add("msg_video_wrapper");
      
      const video = document.createElement("video");
      video.src = mediaUrl;
      video.controls = true;
      video.classList.add("msg_video");
      video.poster = ""; // Can add thumbnail later
      videoWrapper.appendChild(video);
      
      // Add caption if message text exists
      if (message.message) {
        const caption = document.createElement("div");
        caption.classList.add("msg_video_caption");
        caption.textContent = message.message;
        videoWrapper.appendChild(caption);
      }
      
      mediaContainer.appendChild(videoWrapper);
    } else {
      // WhatsApp-style document/file
      const fileWrapper = document.createElement("div");
      fileWrapper.classList.add("msg_file_wrapper");
      
      const fileIcon = document.createElement("div");
      fileIcon.classList.add("msg_file_icon");
      fileIcon.innerHTML = '<i class="fas fa-file-alt"></i>';
      fileWrapper.appendChild(fileIcon);
      
      const fileInfo = document.createElement("div");
      fileInfo.classList.add("msg_file_info");
      
      const fileName = document.createElement("div");
      fileName.classList.add("msg_file_name");
      fileName.textContent = message.fileName || "Document";
      fileInfo.appendChild(fileName);
      
      const fileSize = document.createElement("div");
      fileSize.classList.add("msg_file_size");
      fileSize.textContent = "Tap to download";
      fileInfo.appendChild(fileSize);
      
      fileWrapper.appendChild(fileInfo);
      
      const downloadBtn = document.createElement("a");
      downloadBtn.href = mediaUrl;
      downloadBtn.target = "_blank";
      downloadBtn.classList.add("msg_file_download");
      downloadBtn.innerHTML = '<i class="fas fa-download"></i>';
      fileWrapper.appendChild(downloadBtn);
      
      fileWrapper.addEventListener("click", () => {
        window.open(mediaUrl, "_blank");
      });
      
      mediaContainer.appendChild(fileWrapper);
      
      // Add caption if message text exists
      if (message.message) {
        const caption = document.createElement("div");
        caption.classList.add("msg_file_caption");
        caption.textContent = message.message;
        mediaContainer.appendChild(caption);
      }
    }
    
    messageBubble.appendChild(mediaContainer);
  }

  // Timestamp and read status (WhatsApp-style)
  const timeStatusContainer = document.createElement("div");
  timeStatusContainer.classList.add("msg_time_status");
  
  const timeSpan = document.createElement("span");
  timeSpan.classList.add("msg_timestamp");
  const formattedTime = formatMessageTime(message.createdAt);
  timeSpan.appendChild(document.createTextNode(formattedTime));
  timeStatusContainer.appendChild(timeSpan);
  
  // Read status (only for own messages)
  if (isOwnMessage) {
    const statusIcon = document.createElement("span");
    statusIcon.classList.add("msg_status");
    
    // Check if message is seen
    if (message.isSeen) {
      statusIcon.innerHTML = '<i class="fas fa-check-double" style="color: #53bdeb;"></i>'; // Blue double tick (seen)
      statusIcon.title = "Seen";
    } else {
      statusIcon.innerHTML = '<i class="fas fa-check-double" style="color: #8696a0;"></i>'; // Gray double tick (delivered)
      statusIcon.title = "Delivered";
    }
    
    timeStatusContainer.appendChild(statusIcon);
  }
  
  messageBubble.appendChild(timeStatusContainer);

  messageBox.appendChild(messageBubble);
  messageWrapper.appendChild(messageBox);
  
  // Show smart replies for received messages (async, non-blocking)
  // Only show for text messages (not just media)
  if (!isOwnMessage && message.message && message.message.trim().length > 0) {
    setTimeout(() => {
      showSmartReplies(messageWrapper, message, message.name || message.User?.name || "Unknown", userId);
    }, 500); // Small delay to let message render first
  }
  
  // Mark message as seen if it's a received message
  if (!isOwnMessage) {
    markMessageAsSeen(message.id);
  }
  
  // Auto scroll to bottom
  chatBoxBody.scrollTop = chatBoxBody.scrollHeight;
}

// Mark message as seen
async function markMessageAsSeen(messageId) {
  try {
    const token = localStorage.getItem("token");
    if (!token) return;

    // Use relative URL for deployment compatibility
    const apiUrl = window.location.origin;
    await axios.post(
      `${apiUrl}/chat/markAsSeen`,
      { messageIds: [messageId] },
      { headers: { Authorization: token } }
    );
  } catch (error) {
    console.error("Error marking message as seen:", error);
  }
}

// Mark all messages in current chat as seen when chat is opened
async function markAllAsSeen() {
  try {
    const token = localStorage.getItem("token");
    if (!token) return;

    const chatType = localStorage.getItem("chatType");
    const groupName = localStorage.getItem("groupName");
    const recipientId = localStorage.getItem("chatUserId");

    // Use relative URL for deployment compatibility
    const apiUrl = window.location.origin;
    if (chatType === "group" && groupName) {
      await axios.post(
        `${apiUrl}/chat/markAsSeen`,
        { groupName: groupName },
        { headers: { Authorization: token } }
      );
    } else if (chatType === "personal" && recipientId) {
      await axios.post(
        `${apiUrl}/chat/markAsSeen`,
        { recipientId: recipientId },
        { headers: { Authorization: token } }
      );
    }
  } catch (error) {
    console.error("Error marking all as seen:", error);
  }
}

// Make markAllAsSeen globally accessible
window.markAllAsSeen = markAllAsSeen;

// Set up newMessage listener once (not every time getMessages is called)
let newMessageListenerSetup = false;

function setupNewMessageListener() {
  if (!socket) {
    console.log("Socket not available for newMessage listener");
    return;
  }
  
  // Only set up once to avoid duplicate listeners
  if (newMessageListenerSetup) {
    console.log("newMessage listener already set up");
    return;
  }
  
  console.log("Setting up newMessage listener");
  
  socket.on("newMessage", (message) => {
    console.log("Received newMessage event:", message);
    
    if (!message || !chatBoxBody) {
      console.log("Message or chatBoxBody is null");
      return;
    }

    const currentGroupName = localStorage.getItem("groupName");
    console.log("Current group name:", currentGroupName);
    
    if (!currentGroupName) {
      console.log("No current group name found");
      return;
    }

    // Since we're using room-based messaging, messages received here should already belong to the current group
    // Verify the message has the required data
    if (!message.message) {
      console.log("Message missing message content:", message);
      return;
    }

    // Get current user ID from token
    const token = localStorage.getItem("token");
    if (!token) {
      console.log("No token found");
      return;
    }

    try {
      const decodedToken = decodeToken(token);
      const userId = decodedToken.userId;
      
      // Check if message is already displayed (avoid duplicates)
      const existingMessage = chatBoxBody.querySelector(`[data-message-id="${message.id}"]`);
      if (existingMessage) {
        console.log("Message already displayed:", message.id);
        return;
      }

      console.log("Adding new message to chat. Message ID:", message.id, "Message:", message.message);
      // Add the new message directly without re-fetching all messages
      displayMessage(message, userId);
      console.log("Message displayed successfully");
      
      // If this is a received message (not from current user) and we're viewing this group,
      // the unread count is already cleared. If we're not viewing it, increment the count.
      // But since we received it via newMessage, we must be viewing it, so no need to increment.
    } catch (error) {
      console.error("Error processing message:", error);
      console.error("Message object:", message);
    }
  });
  
  newMessageListenerSetup = true;
  console.log("newMessage listener set up successfully");
}

// Set up personal message listener
let personalMessageListenerSetup = false;

function setupPersonalMessageListener() {
  if (!socket) {
    console.log("Socket not available for personalMessage listener");
    return;
  }
  
  if (personalMessageListenerSetup) {
    console.log("personalMessage listener already set up");
    return;
  }
  
  console.log("Setting up personalMessage listener");
  
  socket.on("newPersonalMessage", (message) => {
    console.log("Received newPersonalMessage event:", message);
    
    if (!message || !chatBoxBody) {
      console.log("Message or chatBoxBody is null");
      return;
    }

    const token = localStorage.getItem("token");
    if (!token) {
      console.log("No token found");
      return;
    }

    try {
      const decodedToken = decodeToken(token);
      const userId = decodedToken.userId;
      
      const chatType = localStorage.getItem("chatType");
      const recipientId = localStorage.getItem("chatUserId");
      
      // Check if message is for current user (received message)
      const isReceivedMessage = message.userId !== userId && 
                                (message.userId === parseInt(recipientId) || message.recipientId === userId);
      
      // If we're in a personal chat with this user, display the message
      if (chatType === "personal" && recipientId) {
        if (message.userId === parseInt(recipientId) || message.recipientId === parseInt(recipientId)) {
          const existingMessage = chatBoxBody.querySelector(`[data-message-id="${message.id}"]`);
          if (!existingMessage) {
            console.log("Adding new personal message to chat:", message.id);
            displayMessage(message, userId);
          }
        }
      } else if (isReceivedMessage) {
        // If we're not in this chat, update unread badge
        updateUnreadBadge(message.userId, true);
      }
    } catch (error) {
      console.error("Error processing personal message:", error);
    }
  });
  
  personalMessageListenerSetup = true;
  console.log("personalMessage listener set up successfully");
}

// Make displayMessage globally accessible
window.displayMessage = displayMessage;
window.displayPersonalMessages = function(messages, userId) {
  if (!chatBoxBody) return;
  chatBoxBody.innerHTML = "";
  lastDisplayedDate = null;
  if (messages && messages.length > 0) {
    messages.forEach((message) => {
      displayMessage(message, userId);
    });
  }
};

// Make getMessages globally accessible
window.getMessages = async function getMessages() {
  if (!socket || !chatBoxBody) {
    console.error("Socket or chatBoxBody not initialized");
    return;
  }

  const token = localStorage.getItem("token");
  if (!token) {
    console.error("No token found");
    return;
  }
  
  let decodedToken;
  try {
    decodedToken = decodeToken(token);
  } catch (error) {
    console.error("Error decoding token:", error);
    return;
  }
  
  const userId = decodedToken.userId;
  const groupName = localStorage.getItem("groupName");

  if (!groupName) {
    return;
  }

  // Set up newMessage listener (only once)
  setupNewMessageListener();

  // Join the group room (this will also fetch and send messages)
  console.log("Joining group:", groupName);
  socket.emit("joinGroup", groupName);
  
  // Listen for error events
  socket.once("error", (error) => {
    console.error("Socket error:", error);
    if (window.showNotification) {
      showNotification(error.message || "Error loading group messages", "error", 3000);
    }
  });
  
  // Listen for personal messages
  socket.on("personalMessages", (messages) => {
    if (!chatBoxBody) {
      console.error("chatBoxBody not found when receiving personal messages");
      return;
    }
    console.log("Received personal messages from server:", messages?.length || 0);
    chatBoxBody.innerHTML = "";
    lastDisplayedDate = null;
    if (messages && messages.length > 0) {
      messages.forEach((message) => {
        displayMessage(message, userId);
      });
      // Scroll to bottom after loading messages
      setTimeout(() => {
        chatBoxBody.scrollTop = chatBoxBody.scrollHeight;
      }, 100);
    } else {
      console.log("No messages to display for personal chat");
    }
  });
};

function setupUIListeners() {
  // Set up message send button
  if (messageSendBtn) {
    messageSendBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      messageSend(e);
      return false;
    });
    // Ensure button type is button (not submit)
    messageSendBtn.type = "button";
  }

  // Allow sending message with Enter key (Shift+Enter for new line)
  if (messageTextArea) {
    messageTextArea.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        messageSend();
      }
    });
  }

  // Set up group click listener
  if (uiGroup) {
    uiGroup.addEventListener("click", activeGroup);
  }
}

// AI Features
let predictiveTypingTimeout;
let lastPredictiveText = "";

function initializeAIFeatures() {
  if (!messageTextArea) return;

  // Predictive typing - debounced
  messageTextArea.addEventListener("input", (e) => {
    const text = e.target.value.trim();
    
    // Clear previous timeout
    clearTimeout(predictiveTypingTimeout);
    
    // Hide suggestions if text is empty
    if (text.length === 0) {
      hidePredictiveSuggestions();
      return;
    }
    
    // Only show suggestions if user is typing (not just deleted)
    if (text.length >= 3 && text.length > lastPredictiveText.length) {
      // Debounce API call
      predictiveTypingTimeout = setTimeout(() => {
        getPredictiveSuggestions(text);
      }, 500); // Wait 500ms after user stops typing
    } else {
      hidePredictiveSuggestions();
    }
    
    lastPredictiveText = text;
  });

  // Hide suggestions when user clicks away or sends message
  messageTextArea.addEventListener("blur", () => {
    setTimeout(() => hidePredictiveSuggestions(), 200);
  });
}

// Get predictive suggestions from AI
async function getPredictiveSuggestions(partialText) {
  try {
    const token = localStorage.getItem("token");
    if (!token) {
      console.log("No token for AI suggestions");
      return;
    }

    // Support both group and personal chats
    const groupName = localStorage.getItem("groupName");
    const chatType = localStorage.getItem("chatType");
    
    // Use group name or "personal" for personal chats
    const contextName = (chatType === "personal" && !groupName) ? "personal" : groupName;
    if (!contextName) {
      console.log("No context name for AI suggestions");
      return;
    }
    
    console.log("Getting AI suggestions for:", contextName, "text:", partialText);

    // Get recipient ID for personal chats
    const recipientId = (chatType === "personal") ? localStorage.getItem("chatUserId") : null;
    
    // Use relative URL for deployment compatibility
    const apiUrl = window.location.origin;
    const res = await axios.post(
      `${apiUrl}/chat/getPredictiveSuggestions`,
      {
        partialText: partialText,
        groupName: contextName,
        recipientId: recipientId,
      },
      { headers: { Authorization: token } }
    );

    if (res.data && res.data.suggestions && res.data.suggestions.length > 0) {
      console.log("✅ AI suggestions received:", res.data.suggestions);
      showPredictiveSuggestions(res.data.suggestions, partialText);
    } else {
      // Check if quota exceeded
      if (res.data && res.data.quotaExceeded) {
        console.warn("⚠️ AI quota exceeded - suggestions disabled");
        // Don't show error to user, just hide suggestions
      } else if (res.data && res.data.message) {
        console.warn("⚠️ AI suggestions unavailable:", res.data.message);
      } else {
        console.log("ℹ️ No AI suggestions available");
      }
      hidePredictiveSuggestions();
    }
  } catch (error) {
    console.error("❌ Error getting predictive suggestions:", error);
    if (error.response) {
      console.error("Response status:", error.response.status);
      console.error("Response data:", error.response.data);
    }
    // Silently fail - don't show errors to user for AI features
    hidePredictiveSuggestions();
  }
}

// Show predictive suggestions
function showPredictiveSuggestions(suggestions, currentText) {
  const suggestionsContainer = document.getElementById("predictiveSuggestions");
  if (!suggestionsContainer) {
    console.error("Predictive suggestions container not found!");
    return;
  }

  console.log("Showing predictive suggestions:", suggestions);
  suggestionsContainer.innerHTML = "";
  suggestionsContainer.style.display = "flex";

  suggestions.forEach((suggestion) => {
    const chip = document.createElement("button");
    chip.classList.add("suggestion-chip");
    chip.textContent = suggestion;
    chip.addEventListener("click", () => {
      applySuggestion(currentText, suggestion);
    });
    suggestionsContainer.appendChild(chip);
  });
}

// Hide predictive suggestions
function hidePredictiveSuggestions() {
  const suggestionsContainer = document.getElementById("predictiveSuggestions");
  if (suggestionsContainer) {
    suggestionsContainer.style.display = "none";
    suggestionsContainer.innerHTML = "";
  }
}

// Apply suggestion to textarea
function applySuggestion(currentText, suggestion) {
  if (!messageTextArea) return;
  
  // Add suggestion to current text
  const words = currentText.split(" ");
  const lastWord = words[words.length - 1];
  
  // If suggestion starts with last word, replace it; otherwise append
  if (suggestion.toLowerCase().startsWith(lastWord.toLowerCase())) {
    words[words.length - 1] = suggestion;
    messageTextArea.value = words.join(" ");
  } else {
    messageTextArea.value = currentText + " " + suggestion;
  }
  
  // Focus and move cursor to end
  messageTextArea.focus();
  messageTextArea.setSelectionRange(messageTextArea.value.length, messageTextArea.value.length);
  
  // Hide suggestions
  hidePredictiveSuggestions();
  
  // Trigger input event to auto-resize
  messageTextArea.dispatchEvent(new Event("input"));
}

// Get smart replies for a message
async function getSmartReplies(message, senderName) {
  try {
    const token = localStorage.getItem("token");
    if (!token) return [];

    const groupName = localStorage.getItem("groupName");
    const chatType = localStorage.getItem("chatType");
    const recipientId = localStorage.getItem("chatUserId");
    
    // Use group name or "personal" for personal chats
    const contextName = (chatType === "personal" && !groupName) ? "personal" : groupName;
    if (!contextName) return [];

    // Use relative URL for deployment compatibility
    const apiUrl = window.location.origin;
    const res = await axios.post(
      `${apiUrl}/chat/getSmartReplies`,
      {
        message: message,
        groupName: contextName,
        senderName: senderName,
        recipientId: recipientId, // Add recipientId for personal chats
      },
      { headers: { Authorization: token } }
    );

    if (res.data && res.data.replies && res.data.replies.length > 0) {
      return res.data.replies;
    }
    
    // Check if quota exceeded - silently return empty array
    if (res.data && res.data.quotaExceeded) {
      console.warn("⚠️ AI quota exceeded - smart replies disabled");
    } else if (res.data && res.data.message) {
      console.warn("⚠️ Smart replies unavailable:", res.data.message);
    }
    
    return [];
  } catch (error) {
    console.error("❌ Error getting smart replies:", error);
    if (error.response) {
      console.error("Response status:", error.response.status);
      console.error("Response data:", error.response.data);
    }
    // Silently fail - don't show errors to user for AI features
    return [];
  }
}

// Show smart replies for a message
async function showSmartReplies(messageElement, message, senderName, currentUserId) {
  // Only show smart replies for messages not sent by current user
  // Don't show smart replies for own messages
  if (message.userId === currentUserId) return;

  // Check if smart replies already exist
  if (messageElement.querySelector(".smart-replies-container")) return;

  // Skip if message is empty or just media
  if (!message.message || message.message.trim().length === 0) return;

    // Get smart replies
    const replies = await getSmartReplies(message.message, senderName);
    if (replies.length === 0) {
      console.log("ℹ️ No smart replies available for message:", message.message?.substring(0, 30));
      return;
    }
    console.log("✅ Smart replies received:", replies);

  // Create smart replies container
  const repliesContainer = document.createElement("div");
  repliesContainer.classList.add("smart-replies-container");

  replies.forEach((reply) => {
    const replyBtn = document.createElement("button");
    replyBtn.classList.add("smart-reply-btn");
    replyBtn.textContent = reply;
    replyBtn.addEventListener("click", () => {
      // Insert reply into textarea
      if (messageTextArea) {
        messageTextArea.value = reply;
        messageTextArea.focus();
        // Trigger input to show suggestions if needed
        messageTextArea.dispatchEvent(new Event("input"));
      }
      // Remove smart replies after selection
      repliesContainer.remove();
    });
    repliesContainer.appendChild(replyBtn);
  });

  // Add to message element
  messageElement.appendChild(repliesContainer);
}