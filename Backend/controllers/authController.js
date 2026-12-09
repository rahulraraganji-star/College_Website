import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

import User from "../models/User.js";
import { createAuditLog } from "../services/auditService.js";
import {
  validateEmailFormat,
  validateStrongPassword,
} from "../utils/security.js";

const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_FAILED_LOGINS_PER_EMAIL = 10;
const failedLoginTracker = new Map();

const getAuthCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  maxAge: 24 * 60 * 60 * 1000,
  path: "/",
});

const getTrackerEntry = (key) => {
  const now = Date.now();
  const entry = failedLoginTracker.get(key);
  if (!entry || now - entry.windowStart > LOGIN_WINDOW_MS) {
    return null;
  }
  return entry;
};

const isLoginTemporarilyLocked = (key) => {
  const entry = getTrackerEntry(key);
  return Boolean(entry && entry.count >= MAX_FAILED_LOGINS_PER_EMAIL);
};

const recordFailedLogin = (key) => {
  const now = Date.now();
  if (failedLoginTracker.size > 5000) {
    failedLoginTracker.clear();
  }
  const existing = getTrackerEntry(key);
  if (!existing) {
    failedLoginTracker.set(key, { count: 1, windowStart: now });
  } else {
    existing.count += 1;
  }
};

const clearLoginFailures = (key) => {
  failedLoginTracker.delete(key);
};

// ==========================================
// CREATE AUTH TOKEN
// ==========================================

export const createToken = (user) => {
  return jwt.sign(
    {
      userId: user._id.toString(),
      role: user.role,
      tokenVersion: user.tokenVersion || 0,
    },
    process.env.JWT_SECRET,
    {
      expiresIn: "1d",
    }
  );
};

// ==========================================
// LOGIN
// ==========================================

export const login = async (req, res) => {
  try {
    const { email, password } = req.body;

    // ------------------------------------------
    // Validate input
    // ------------------------------------------

    if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required.",
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    if (isLoginTemporarilyLocked(normalizedEmail)) {
      return res.status(429).json({
        success: false,
        message: "Too many failed login attempts for this account. Please try again in 15 minutes.",
      });
    }

    // ------------------------------------------
    // Find user
    // ------------------------------------------

    const user = await User.findOne({
      email: normalizedEmail,
    }).populate("roleId", "isActive");

    if (!user) {
      recordFailedLogin(normalizedEmail);
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    // ------------------------------------------
    // Check password before exposing account status
    // ------------------------------------------

    const passwordMatches = await bcrypt.compare(
      password,
      user.passwordHash
    );

    if (!passwordMatches) {
      recordFailedLogin(normalizedEmail);
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    // ------------------------------------------
    // Check account & role status
    // ------------------------------------------

    if (
      user.status !== "active" ||
      (user.role !== "super_admin" && user.roleId && user.roleId.isActive === false)
    ) {
      return res.status(403).json({
        success: false,
        message: "Your account is not active.",
      });
    }

    clearLoginFailures(normalizedEmail);

    // ------------------------------------------
    // Create JWT
    // ------------------------------------------

    const token = createToken(user);

    // ------------------------------------------
    // Update last login
    // ------------------------------------------

    user.lastLoginAt = new Date();
    await user.save();

    // ------------------------------------------
    // Set HTTP-only cookie
    // ------------------------------------------

    res.cookie("cms_token", token, getAuthCookieOptions());

    // ------------------------------------------
    // Response
    // ------------------------------------------

    return res.status(200).json({
      success: true,
      message: "Login successful.",

      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
        department: user.department,
      },
    });
  } catch (error) {
    console.error("LOGIN ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Server error.",
    });
  }
};

// ==========================================
// LOGOUT
// ==========================================

export const logout = async (req, res) => {
  try {
    const cookieOpts = getAuthCookieOptions();
    delete cookieOpts.maxAge;
    res.clearCookie("cms_token", cookieOpts);
    res.set("Clear-Site-Data", '"cookies", "storage", "cache"');

    return res.status(200).json({
      success: true,
      message: "Logout successful.",
    });
  } catch (error) {
    console.error("LOGOUT ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Server error.",
    });
  }
};

// ==========================================
// CURRENT USER
// ==========================================

export const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.userId)
      .select("-passwordHash")
      .populate(
        "roleId",
        "name slug permissions allowedPages isSystemRole systemRole isActive"
      );

    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    if (
      user.status !== "active" ||
      (user.role !== "super_admin" && user.roleId && user.roleId.isActive === false)
    ) {
      return res.status(403).json({
        success: false,
        message: "Your account is not active.",
      });
    }

    // ==========================================
    // EFFECTIVE PERMISSIONS
    // ==========================================

    let effectivePermissions;
    let effectiveAllowedPages;

    if (user.role === "super_admin") {
      effectivePermissions = ["*"];
      effectiveAllowedPages = ["*"];

    } else {
      const userPerms   = user.permissions   || [];
      const rolePerms   = user.roleId?.permissions   || [];
      const userPages   = user.allowedPages   || [];
      const rolePages   = user.roleId?.allowedPages   || [];

      effectivePermissions  = user.roleId ? rolePerms : userPerms;
      effectiveAllowedPages = user.roleId ? rolePages : userPages;
    }

    return res.status(200).json({
      success: true,

      user: {
        id: user._id,
        name: user.name,
        email: user.email,

        role: user.role,
        department: user.department,

        status: user.status,
        emailVerified: user.emailVerified,

        roleId: user.roleId,

        permissions: effectivePermissions,
        allowedPages: effectiveAllowedPages,

        lastLoginAt: user.lastLoginAt,
      },
    });

  } catch (error) {
    console.error("GET ME ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Server error.",
    });
  }
};

// ==========================================
// CHANGE OWN PASSWORD
// Authenticated user changes their own password
// ==========================================

export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (
      typeof currentPassword !== "string" ||
      typeof newPassword !== "string" ||
      typeof confirmPassword !== "string" ||
      !currentPassword ||
      !newPassword ||
      !confirmPassword
    ) {
      return res.status(400).json({
        success: false,
        message: "Current password, new password, and confirmation are required.",
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        message: "New password and confirmation do not match.",
      });
    }

    const pwCheck = validateStrongPassword(newPassword);
    if (!pwCheck.valid) {
      return res.status(400).json({
        success: false,
        message: pwCheck.message,
      });
    }

    const user = await User.findById(req.authUser._id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    // Verify current password
    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      return res.status(401).json({
        success: false,
        message: "Current password is incorrect.",
      });
    }

    // Hash new password
    const newPasswordHash = await bcrypt.hash(newPassword, 12);
    user.passwordHash = newPasswordHash;
    
    // Invalidate stale sessions by incrementing tokenVersion
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    // Issue new JWT token with updated tokenVersion
    const newToken = createToken(user);

    res.cookie("cms_token", newToken, getAuthCookieOptions());

    // Create Audit Log (never recording passwords or hashes)
    await createAuditLog({
      req,
      actor: user,
      resourceType: "user",
      resourceId: user._id,
      resourceName: user.email,
      action: "PASSWORD_CHANGED",
      before: null,
      after: { passwordChanged: true },
      approvalRequired: false,
      approvalStatus: "not_required",
    });

    return res.status(200).json({
      success: true,
      message: "Password changed successfully.",
    });

  } catch (error) {
    console.error("CHANGE PASSWORD ERROR:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to change password.",
    });
  }
};

// ==========================================
// UPDATE OWN EMAIL
// Authenticated user updates their email
// ==========================================

export const updateEmail = async (req, res) => {
  try {
    const { email, currentPassword } = req.body;

    if (typeof currentPassword !== "string" || !currentPassword) {
      return res.status(400).json({
        success: false,
        message: "Current password is required to update email address.",
      });
    }

    if (typeof email !== "string" || !email.trim()) {
      return res.status(400).json({
        success: false,
        message: "Valid email address is required.",
      });
    }

    const normalizedEmail = email.toLowerCase().trim();

    if (!validateEmailFormat(normalizedEmail)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email format.",
      });
    }

    const user = await User.findById(req.authUser._id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: "User not found.",
      });
    }

    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      return res.status(401).json({
        success: false,
        message: "Current password is incorrect.",
      });
    }

    if (user.email === normalizedEmail) {
      return res.status(400).json({
        success: false,
        message: "New email must be different from current email.",
      });
    }

    // Check duplicate email across other users
    const duplicate = await User.findOne({
      email: normalizedEmail,
      _id: { $ne: user._id },
    });

    if (duplicate) {
      return res.status(409).json({
        success: false,
        message: "This email address is already in use by another account.",
      });
    }

    const oldEmail = user.email;
    user.email = normalizedEmail;
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    const newToken = createToken(user);
    res.cookie("cms_token", newToken, getAuthCookieOptions());

    // Audit log
    await createAuditLog({
      req,
      actor: user,
      resourceType: "user",
      resourceId: user._id,
      resourceName: user.email,
      action: "EMAIL_CHANGED",
      before: { email: oldEmail },
      after: { email: normalizedEmail },
      approvalRequired: false,
      approvalStatus: "not_required",
    });

    return res.status(200).json({
      success: true,
      message: "Email address updated successfully.",
      email: normalizedEmail,
    });

  } catch (error) {
    console.error("UPDATE EMAIL ERROR:", error);
    return res.status(500).json({
      success: false,
      message: "Failed to update email.",
    });
  }
};