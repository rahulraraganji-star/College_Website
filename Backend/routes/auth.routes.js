import express from "express";
import rateLimit from "express-rate-limit";

import {
  login,
  logout,
  getMe,
  changePassword,
  updateEmail,
} from "../controllers/authController.js";

import { requireAuth } from "../middleware/authMiddleware.js";

const router = express.Router();

const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many login attempts. Please try again in 15 minutes.",
  },
});

const sensitiveAuthRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many authentication update attempts. Please try again later.",
  },
});

// ==========================================
// PUBLIC
// ==========================================

router.post("/login", loginRateLimiter, login);

// ==========================================
// PROTECTED
// ==========================================

router.post("/logout", requireAuth, logout);

router.get("/me", requireAuth, getMe);

router.post("/change-password", requireAuth, sensitiveAuthRateLimiter, changePassword);

router.post("/update-email", requireAuth, sensitiveAuthRateLimiter, updateEmail);

export default router;