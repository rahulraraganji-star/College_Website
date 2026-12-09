import express from "express";
import { getDashboardStats } from "../controllers/dashboardController.js";
import {
  getAnalyticsData,
  getPublicAnalyticsConfig,
  updateAnalyticsConfig,
} from "../controllers/analyticsController.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import { requirePermission } from "../middleware/permissionMiddleware.js";

const router = express.Router();

/* ==========================================
   PUBLIC ANALYTICS CONFIG (FOR FRONTEND GTAG)
========================================== */
router.get("/analytics/public-config", getPublicAnalyticsConfig);

/* ==========================================
   GET DASHBOARD METRICS & STATS
========================================== */
router.get("/stats", requireAuth, requirePermission("dashboard.view"), getDashboardStats);

/* ==========================================
   GOOGLE ANALYTICS DATA & CONFIG
========================================== */
router.get("/analytics", requireAuth, requirePermission("dashboard.view"), getAnalyticsData);
router.put("/analytics/config", requireAuth, requirePermission("settings.edit"), updateAnalyticsConfig);

export default router;

