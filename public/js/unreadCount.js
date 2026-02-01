// Function to update group unread count
function updateGroupUnreadCount(groupName, increment = true) {
  if (!groupName) return;
  
  const groupListItem = document.querySelector(`li[data-group-name="${groupName}"]`);
  if (!groupListItem) return;
  
  const userInfo = groupListItem.querySelector(".user_info");
  if (!userInfo) return;
  
  let unreadBadge = groupListItem.querySelector(".unread-badge");
  
  if (increment) {
    if (unreadBadge) {
      const currentCount = parseInt(unreadBadge.textContent) || 0;
      unreadBadge.textContent = (currentCount + 1) > 99 ? "99+" : (currentCount + 1);
    } else {
      unreadBadge = document.createElement("span");
      unreadBadge.classList.add("unread-badge");
      unreadBadge.textContent = "1";
      unreadBadge.title = "1 unread message";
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

// Make it globally accessible
window.updateGroupUnreadCount = updateGroupUnreadCount;
