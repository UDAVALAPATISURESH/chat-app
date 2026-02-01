// Media upload functionality

let fileInput = null;
let selectedFile = null;

// Initialize file input
function initializeFileInput() {
  // Create hidden file input
  fileInput = document.createElement("input");
  fileInput.type = "file";
  fileInput.accept = "image/*,video/*,.pdf,.doc,.docx,.txt,.zip,.rar";
  fileInput.style.display = "none";
  fileInput.multiple = false; // Single file at a time
  document.body.appendChild(fileInput);

  // Handle file selection
  fileInput.addEventListener("change", async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const file = e.target.files[0];
    if (file) {
      selectedFile = file;
      await uploadMedia(file);
      // Reset input
      fileInput.value = "";
      selectedFile = null;
    }
    return false;
  });
}

// Upload media file
async function uploadMedia(file) {
  try {
    const token = localStorage.getItem("token");
    if (!token) {
      if (window.showNotification) {
        showNotification("Please login again", "error", 3000);
      }
      return;
    }

    // Check file size (50MB max)
    const maxSize = 50 * 1024 * 1024; // 50MB
    if (file.size > maxSize) {
      if (window.showNotification) {
        showNotification("File size exceeds 50MB limit", "error", 3000);
      }
      return;
    }

    // Get optional message text
    const messageText = messageTextArea ? messageTextArea.value.trim() : "";

    // Create FormData
    const formData = new FormData();
    formData.append("file", file);
    
    // Check if it's personal or group chat
    const chatType = localStorage.getItem("chatType");
    const recipientId = localStorage.getItem("chatUserId");
    const groupName = localStorage.getItem("groupName");

    // Use relative URL for deployment compatibility
    const apiUrl = window.location.origin;
    let uploadUrl;
    if (chatType === "personal" && recipientId) {
      formData.append("recipientId", recipientId);
      formData.append("message", messageText);
      uploadUrl = `${apiUrl}/chat/uploadPersonalMedia`;
    } else if (groupName && groupName !== "") {
      formData.append("groupName", groupName);
      formData.append("message", messageText);
      uploadUrl = `${apiUrl}/chat/uploadGroupMedia`;
    } else {
      if (window.showNotification) {
        showNotification("Select a group or user to send media", "warning", 2000);
      }
      return;
    }

    // Show upload progress
    if (window.showNotification) {
      showNotification(`Uploading ${file.name}...`, "info", 2000);
    }

    // Upload file
    const res = await axios.post(uploadUrl, formData, {
      headers: {
        Authorization: token,
        "Content-Type": "multipart/form-data",
      },
    });

    if (res.status === 200) {
      if (window.showNotification) {
        showNotification("Media uploaded successfully!", "success", 2000);
      }
      // Clear message textarea if message was sent
      if (messageTextArea) {
        messageTextArea.value = "";
      }
      if (window.hidePredictiveSuggestions) {
        hidePredictiveSuggestions();
      }
    }
  } catch (error) {
    console.error("Error uploading media:", error);
    if (window.showNotification) {
      if (error.response) {
        const errorMsg = error.response.data?.message || error.response.data?.error || "Failed to upload media";
        showNotification(errorMsg, "error", 3000);
      } else if (error.message) {
        showNotification(error.message, "error", 3000);
      } else {
        showNotification("Error uploading media. Please try again.", "error", 3000);
      }
    }
  }
}

// Setup attach button
function setupAttachButton() {
  const attachBtn = document.getElementById("attachBtn");
  if (attachBtn && !attachBtn.hasAttribute("data-initialized")) {
    attachBtn.setAttribute("data-initialized", "true");
    attachBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (fileInput) {
        fileInput.click();
      }
      return false;
    });
  }
}

// Initialize on DOM ready
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", () => {
    initializeFileInput();
    setupAttachButton();
  });
} else {
  initializeFileInput();
  setupAttachButton();
}

// Make functions globally accessible
window.uploadMedia = uploadMedia;
window.setupAttachButton = setupAttachButton;
