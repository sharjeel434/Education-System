
import express from "express";
import rateLimit from "express-rate-limit";

// Import the rate limit store
import { rateLimitStore } from "../middleware/rateLimitStore.js";

// Import password recovery controllers
import {
  forgotPassword,
  resetPassword
} from "../controllers/passwordResetController.js";

// Import the separated Register, Login, and GetMe controllers
// Import all authentication controllers from the original file
import {
  register,
  login,
  getMe,
  logout,
  getStudentProfileVerification
} from "../controllers/authController.js";
// Import authentication and profile middleware/controllers
import { protect } from "../middleware/authMiddleware.js";
import { updateMyProfile } from "../controllers/myProfileController.js";

// Import login protection utilities
import {
  loginIpLimiter,
  loginAccountLimiter
} from "../middleware/loginProtection.js";

// Create an Express Router
const router = express.Router();

// Student and Teacher Registration
router.post("/register", register);

// Student, Teacher, and Admin Login
router.post("/login", loginIpLimiter, loginAccountLimiter, login);

// Password recovery rate limiter
const recoveryLimiter = rateLimit({
  ...rateLimitStore("password-recovery"),
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests. Please try again later."
  }
});

// Password reset rate limiter
const resetLimiter = rateLimit({
  ...rateLimitStore("password-reset"),
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests. Please try again later."
  }
});

// Password recovery and reset routes
router.post("/forgot-password", recoveryLimiter, forgotPassword);
router.post("/reset-password", resetLimiter, resetPassword);

// Get the currently authenticated user's profile
router.get("/me", protect, getMe);

// Update the authenticated user's profile
router.patch("/me/profile", protect, updateMyProfile);

// Logout the authenticated user
router.post("/logout", protect, logout);

// Get Student verification status
router.get(
  "/profiles/student/:email/verification",
  protect,
  getStudentProfileVerification
);

// Export the router
export default router;
