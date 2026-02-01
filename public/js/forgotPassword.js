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

// Get elements
const step1 = document.getElementById("step1");
const step2 = document.getElementById("step2");
const step3 = document.getElementById("step3");
const emailForm = document.getElementById("emailForm");
const otpForm = document.getElementById("otpForm");
const resetPasswordForm = document.getElementById("resetPasswordForm");
const sendOTPBtn = document.getElementById("sendOTPBtn");
const verifyOTPBtn = document.getElementById("verifyOTPBtn");
const resetPasswordBtn = document.getElementById("resetPasswordBtn");
const forgotEmail = document.getElementById("forgotEmail");
const otpInput = document.getElementById("otpInput");
const newPassword = document.getElementById("newPassword");
const confirmPassword = document.getElementById("confirmPassword");
const emailDisplay = document.getElementById("emailDisplay");
const resendOTPLink = document.getElementById("resendOTPLink");

let userEmail = "";
let userOTP = "";

// Step 1: Send OTP
sendOTPBtn.addEventListener("click", async () => {
  const email = forgotEmail.value.trim();
  
  if (!email) {
    showNotification("Please enter your email address", "error");
    return;
  }
  
  if (!email.includes("@")) {
    showNotification("Please enter a valid email address", "error");
    return;
  }
  
  // Disable button
  sendOTPBtn.disabled = true;
  sendOTPBtn.innerHTML = '<span>Sending...</span><i class="fas fa-spinner fa-spin"></i>';
  
  try {
    // Use relative URL for deployment compatibility
    const apiUrl = window.location.origin;
    const res = await axios.post(`${apiUrl}/user/forgot-password/send-otp`, {
      email: email
    });
    
    if (res.status === 200) {
      userEmail = email;
      emailDisplay.textContent = email;
      showNotification(res.data.message || "OTP sent successfully!", "success");
      
      // Move to step 2
      step1.style.display = "none";
      step2.style.display = "block";
      
      // Focus on OTP input
      setTimeout(() => otpInput.focus(), 300);
    }
  } catch (error) {
    const errorMsg = error.response?.data?.message || "Failed to send OTP. Please try again.";
    showNotification(errorMsg, "error");
    
    // Re-enable button
    sendOTPBtn.disabled = false;
    sendOTPBtn.innerHTML = '<span>Send OTP</span><i class="fas fa-paper-plane"></i>';
  }
});

// Resend OTP
resendOTPLink.addEventListener("click", async (e) => {
  e.preventDefault();
  
  if (!userEmail) {
    showNotification("Please enter your email first", "error");
    return;
  }
  
  resendOTPLink.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Resending...';
  resendOTPLink.style.pointerEvents = "none";
  
  try {
    // Use relative URL for deployment compatibility
    const apiUrl = window.location.origin;
    const res = await axios.post(`${apiUrl}/user/forgot-password/send-otp`, {
      email: userEmail
    });
    
    if (res.status === 200) {
      showNotification("OTP resent successfully!", "success");
    }
  } catch (error) {
    const errorMsg = error.response?.data?.message || "Failed to resend OTP. Please try again.";
    showNotification(errorMsg, "error");
  } finally {
    resendOTPLink.innerHTML = "Resend OTP";
    resendOTPLink.style.pointerEvents = "auto";
  }
});

// Step 2: Verify OTP
verifyOTPBtn.addEventListener("click", async () => {
  const otp = otpInput.value.trim();
  
  if (!otp) {
    showNotification("Please enter the OTP", "error");
    return;
  }
  
  if (otp.length !== 6 || !/^\d+$/.test(otp)) {
    showNotification("Please enter a valid 6-digit OTP", "error");
    return;
  }
  
  // Disable button
  verifyOTPBtn.disabled = true;
  verifyOTPBtn.innerHTML = '<span>Verifying...</span><i class="fas fa-spinner fa-spin"></i>';
  
  try {
    // Use relative URL for deployment compatibility
    const apiUrl = window.location.origin;
    const res = await axios.post(`${apiUrl}/user/forgot-password/verify-otp`, {
      email: userEmail,
      otp: otp
    });
    
    if (res.status === 200) {
      userOTP = otp;
      showNotification(res.data.message || "OTP verified successfully!", "success");
      
      // Move to step 3
      step2.style.display = "none";
      step3.style.display = "block";
      
      // Focus on new password input
      setTimeout(() => newPassword.focus(), 300);
    }
  } catch (error) {
    const errorMsg = error.response?.data?.message || "Invalid OTP. Please try again.";
    showNotification(errorMsg, "error");
    
    // Re-enable button
    verifyOTPBtn.disabled = false;
    verifyOTPBtn.innerHTML = '<span>Verify OTP</span><i class="fas fa-check"></i>';
  }
});

// Allow Enter key for OTP
otpInput.addEventListener("keypress", (e) => {
  if (e.key === "Enter") {
    verifyOTPBtn.click();
  }
});

// Step 3: Reset Password
resetPasswordBtn.addEventListener("click", async () => {
  const password = newPassword.value.trim();
  const confirm = confirmPassword.value.trim();
  
  if (!password) {
    showNotification("Please enter a new password", "error");
    return;
  }
  
  if (password.length < 6) {
    showNotification("Password must be at least 6 characters long", "error");
    return;
  }
  
  if (password !== confirm) {
    showNotification("Passwords do not match", "error");
    return;
  }
  
  // Disable button
  resetPasswordBtn.disabled = true;
  resetPasswordBtn.innerHTML = '<span>Resetting...</span><i class="fas fa-spinner fa-spin"></i>';
  
  try {
    // Use relative URL for deployment compatibility
    const apiUrl = window.location.origin;
    const res = await axios.post(`${apiUrl}/user/forgot-password/reset`, {
      email: userEmail,
      otp: userOTP,
      newPassword: password
    });
    
    if (res.status === 200) {
      showNotification(res.data.message || "Password reset successfully!", "success");
      
      // Redirect to login after 2 seconds
      setTimeout(() => {
        window.location.href = "./Login.html";
      }, 2000);
    }
  } catch (error) {
    const errorMsg = error.response?.data?.message || "Failed to reset password. Please try again.";
    showNotification(errorMsg, "error");
    
    // Re-enable button
    resetPasswordBtn.disabled = false;
    resetPasswordBtn.innerHTML = '<span>Reset Password</span><i class="fas fa-check-circle"></i>';
  }
});

// Allow Enter key for password reset
newPassword.addEventListener("keypress", (e) => {
  if (e.key === "Enter") {
    confirmPassword.focus();
  }
});

confirmPassword.addEventListener("keypress", (e) => {
  if (e.key === "Enter") {
    resetPasswordBtn.click();
  }
});
