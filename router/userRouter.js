const express = require("express");
const router = express.Router();
const userAuthentication = require("../middleware/auth");

const userController = require("../controller/userController");
const forgotPasswordController = require("../controller/forgotPasswordController");

router.post("/signUp", userController.postUserSignUp);
router.post("/login", userController.postUserLogin);
router.get("/getAllUsers", userAuthentication, userController.getAllUsers);

// Forgot Password Routes
router.post("/forgot-password/send-otp", forgotPasswordController.sendOTP);
router.post("/forgot-password/verify-otp", forgotPasswordController.verifyOTP);
router.post("/forgot-password/reset", forgotPasswordController.resetPassword);

module.exports = router;