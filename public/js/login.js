const loginBtn = document.getElementById("loginBtn");
const loginEmail = document.getElementById("loginEmail");
const loginPassword = document.getElementById("loginPassword");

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

loginBtn.addEventListener("click", () => {
  const email = loginEmail.value.trim();
  const password = loginPassword.value.trim();
  
  // Validation
  if (!email) {
    showNotification("Please enter your email or phone number", "error");
    return;
  }
  
  if (!password) {
    showNotification("Please enter your password", "error");
    return;
  }
  
  // Disable button during request
  loginBtn.disabled = true;
  loginBtn.textContent = "Logging in...";
  
  const loginDetails = {
    email: email,
    password: password,
  };

  // Use relative URL for deployment compatibility
  const apiUrl = window.location.origin;
  axios
    .post(`${apiUrl}/user/login`, loginDetails)
    .then((res) => {
      showNotification(res.data.message || "Login successful!", "success");
      localStorage.setItem("token", res.data.token);
      
      // Small delay before redirect to show success message
      setTimeout(() => {
        window.location.href = "../views/home.html";
      }, 500);
    })
    .catch((err) => {
      const errorMsg = err.response?.data?.message || "Login failed. Please try again.";
      showNotification(errorMsg, "error");
      
      // Re-enable button
      loginBtn.disabled = false;
      loginBtn.textContent = "Next";
    });
});

// Allow Enter key to submit
loginEmail.addEventListener("keypress", (e) => {
  if (e.key === "Enter") {
    loginPassword.focus();
  }
});

loginPassword.addEventListener("keypress", (e) => {
  if (e.key === "Enter") {
    loginBtn.click();
  }
});
