import express from "express";
import {
  getCalendarEvents,
  createCalendarEvent,
  updateCalendarEvent,
  deleteCalendarEvent,
} from "../controllers/calendarController.js";
import { requireAuth } from "../middleware/authMiddleware.js";
import {
  requireAnyPermission,
  requirePermission,
} from "../middleware/permissionMiddleware.js";

const router = express.Router();

/* ==========================================
   CALENDAR & DATE REMINDER ROUTES
========================================== */

router.get(
  "/events",
  requireAuth,
  requireAnyPermission("events.view", "dashboard.view"),
  getCalendarEvents
);
router.post(
  "/events",
  requireAuth,
  requirePermission("events.create"),
  createCalendarEvent
);
router.put(
  "/events/:id",
  requireAuth,
  requirePermission("events.edit"),
  updateCalendarEvent
);
router.delete(
  "/events/:id",
  requireAuth,
  requirePermission("events.delete"),
  deleteCalendarEvent
);

export default router;
