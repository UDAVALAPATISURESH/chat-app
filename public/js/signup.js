const signupBtn = document.getElementById("signupBtn");

// Show notification function
function showNotification(message, type = "info", duration = 3000) {
  const notification = document.createElement("div");
  notification.className = `notification notification-${type}`;
  notification.textContent = message;
  
  const container = document.getElementById("notification-container") || document.body;
  container.appendChild(notification);
  
  // Trigger animation
  setTimeout(() => notification.classList.add("show"), 10);
  
  // Remove after duration
  setTimeout(() => {
    notification.classList.remove("show");
    setTimeout(() => notification.remove(), 300);
  }, duration);
}

signupBtn.addEventListener("click", () => {
  const name = document.getElementById("name").value.trim();
  const email = document.getElementById("email").value.trim();
  const number = document.getElementById("number").value.trim();
  const password = document.getElementById("signupPassword").value.trim();
  
  // Validation
  if (!name) {
    showNotification("Please enter your name", "error");
    return;
  }
  
  if (!email) {
    showNotification("Please enter your email", "error");
    return;
  }
  
  if (!email.includes("@")) {
    showNotification("Please enter a valid email address", "error");
    return;
  }
  
  if (!number) {
    showNotification("Please enter your phone number", "error");
    return;
  }
  
  if (number.length !== 10 || !/^\d+$/.test(number)) {
    showNotification("Please enter a valid 10-digit phone number", "error");
    return;
  }
  
  if (!password) {
    showNotification("Please enter a password", "error");
    return;
  }
  
  if (password.length < 6) {
    showNotification("Password must be at least 6 characters", "error");
    return;
  }
  
  // Disable button during request
  signupBtn.disabled = true;
  const originalContent = signupBtn.innerHTML;
  signupBtn.innerHTML = '<span>Creating Account...</span><i class="fas fa-spinner fa-spin"></i>';
  
  const userData = {
    name: name,
    email: email,
    number: number,
    password: password,
  };

  // Use relative URL for deployment compatibility
  const apiUrl = window.location.origin;
  axios
    .post(`${apiUrl}/user/signUp`, userData)
    .then((res) => {
      showNotification("Account created successfully! Redirecting to login...", "success");
      setTimeout(() => {
        window.location.href = "./Login.html";
      }, 1500);
    })
    .catch((err) => {
      const errorMsg = err.response?.data?.message || "Signup failed. Please try again.";
      showNotification(errorMsg, "error");
      
      // Re-enable button
      signupBtn.disabled = false;
      signupBtn.innerHTML = '<span>Create Account</span><i class="fas fa-arrow-right"></i>';
    });
});
