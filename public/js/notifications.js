// Custom notification system to replace alerts

function showNotification(message, type = 'info', duration = 3000) {
  // Remove existing notifications
  const existing = document.querySelector('.custom-notification');
  if (existing) {
    existing.remove();
  }

  // Create notification element
  const notification = document.createElement('div');
  notification.className = `custom-notification notification-${type}`;
  
  // Icon based on type
  let icon = 'ℹ️';
  if (type === 'success') icon = '✅';
  else if (type === 'error') icon = '❌';
  else if (type === 'warning') icon = '⚠️';
  
  notification.innerHTML = `
    <div class="notification-content">
      <span class="notification-icon">${icon}</span>
      <span class="notification-message">${message}</span>
      <button class="notification-close" onclick="this.parentElement.parentElement.remove()">×</button>
    </div>
  `;
  
  // Add to body
  document.body.appendChild(notification);
  
  // Show animation
  setTimeout(() => {
    notification.classList.add('show');
  }, 10);
  
  // Auto remove after duration
  setTimeout(() => {
    notification.classList.remove('show');
    setTimeout(() => {
      if (notification.parentElement) {
        notification.remove();
      }
    }, 300);
  }, duration);
}

// Make it globally accessible
window.showNotification = showNotification;

// Replace alert function
window.alert = function(message) {
  showNotification(message, 'info', 3000);
};
