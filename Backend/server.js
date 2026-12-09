import fs from "fs";
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import path from "path";
import { fileURLToPath } from "url";
import { setSafeUploadHeaders } from "./utils/security.js";

import connectDB from "./database/connect.js";

import pageRoutes from "./routes/pages.routes.js";
import navigationRoutes from "./routes/navigation.js";

import homeRoutes from "./routes/home.routes.js";
import settingsRoutes from "./routes/settings.routes.js";

import mediaRoutes from "./routes/mediaRoutes.js";
import folderRoutes from "./routes/folderRoutes.js";

import authRoutes from "./routes/auth.routes.js";

import roleRoutes from "./routes/role.routes.js";

import userRoutes from "./routes/users.routes.js";

import approvalRoutes from "./routes/approval.routes.js";
import accessRoutes from "./routes/accessRoutes.js";
import auditRoutes from "./routes/audit.routes.js";
import linkManagerRoutes from "./routes/linkManagerRoutes.js";
import dashboardRoutes from "./routes/dashboardRoutes.js";
import calendarRoutes from "./routes/calendarRoutes.js";
import organogramRoutes from "./routes/organogram.routes.js";
import {
  handleLegacyRequest,
  legacyResolveEndpoint,
} from "./controllers/linkManagerController.js";

dotenv.config();

const jwtSecret = process.env.JWT_SECRET || "";
if (!jwtSecret || (process.env.NODE_ENV === "production" && jwtSecret.length < 32)) {
  console.error(
    "SECURITY ERROR: JWT_SECRET must be set to a strong random secret (at least 32 characters)."
  );
  process.exit(1);
}
if (jwtSecret.length < 32) {
  console.warn(
    "SECURITY WARNING: JWT_SECRET is shorter than 32 characters. Rotate to a strong random secret before production."
  );
}

connectDB();

const app = express();
app.set("trust proxy", 1);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const uploadsRoot = path.resolve(__dirname, "uploads");

// Resolve frontend production build directory (supports root ../dist or local ./dist on cPanel)
const distPath = fs.existsSync(path.join(__dirname, "../dist"))
  ? path.join(__dirname, "../dist")
  : path.join(__dirname, "dist");

/* ==========================================
    MIDDLEWARE
========================================== */

const ALLOWED_PRODUCTION_HOSTS = new Set([
  "fragnelcollege.edu.in",
  "www.fragnelcollege.edu.in",
]);

const configuredClientOrigins = new Set();
if (process.env.CLIENT_URL) {
  try {
    configuredClientOrigins.add(new URL(process.env.CLIENT_URL).origin);
  } catch {}
}

const isAllowedOrigin = (origin) => {
  if (!origin || typeof origin !== "string") return false;
  try {
    const parsed = new URL(origin);
    if (configuredClientOrigins.has(parsed.origin)) return true;
    if (
      process.env.NODE_ENV !== "production" &&
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1")
    ) {
      return true;
    }
    if (
      parsed.protocol === "https:" &&
      ALLOWED_PRODUCTION_HOSTS.has(parsed.hostname.toLowerCase())
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
};

app.use(
  helmet({
    contentSecurityPolicy: false,
    frameguard: { action: "sameorigin" },
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    crossOriginResourcePolicy: { policy: "same-origin" },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    hsts:
      process.env.NODE_ENV === "production"
        ? { maxAge: 31536000, includeSubDomains: true }
        : false,
  })
);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests with no Origin header (curl, native apps, same-origin GETs)
      if (!origin) return callback(null, true);
      if (isAllowedOrigin(origin)) {
        return callback(null, true);
      }
      const err = new Error("Not allowed by CORS");
      err.status = 403;
      callback(err);
    },
    credentials: true,
  })
);

app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: false, limit: "1mb" }));

app.use(cookieParser());

// Smart WebP negotiation & static uploads serving with hardened security headers
app.use("/uploads", (req, res, next) => {
  const accept = req.headers.accept || "";
  if (accept.includes("image/webp")) {
    const ext = path.extname(req.path).toLowerCase();
    if (ext === ".jpg" || ext === ".jpeg" || ext === ".png") {
      const webpRelative = req.path.replace(/\.(jpe?g|png)$/i, ".webp").replace(/^\/+/, "");
      const webpAbsolute = path.resolve(uploadsRoot, webpRelative);
      if (
        webpAbsolute.startsWith(`${uploadsRoot}${path.sep}`) &&
        fs.existsSync(webpAbsolute)
      ) {
        res.set("Content-Type", "image/webp");
        res.set("Vary", "Accept");
        res.set("Cache-Control", "no-cache, must-revalidate");
        setSafeUploadHeaders(res, webpAbsolute);
        return res.sendFile(webpAbsolute);
      }
    }
  }
  next();
});

app.use(
  "/uploads",
  express.static(
    uploadsRoot,
    {
      dotfiles: "ignore",
      maxAge: 0,
      etag: true,
      lastModified: true,
      setHeaders: (res, filePath) => {
        res.set("Cache-Control", "no-cache, must-revalidate");
        setSafeUploadHeaders(res, filePath);
      }
    }
  )
);

/* ==========================================
    API ROUTES & GLOBAL API CACHE PREVENTION
========================================== */

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

// Global middleware ensuring all /api/* routes are never cached and enforcing CSRF/Fetch Metadata checks
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0");
  res.set("Pragma", "no-cache");
  res.set("Expires", "0");
  res.set("Surrogate-Control", "no-store");
  res.set("X-LiteSpeed-Cache-Control", "no-cache");
  res.append("Vary", "Sec-Fetch-Dest, Sec-Fetch-Mode, Sec-Fetch-Site, Origin");

  if (MUTATING_METHODS.has(req.method)) {
    const fetchSite = req.get("sec-fetch-site");
    if (fetchSite === "cross-site") {
      return res.status(403).json({
        success: false,
        message: "Cross-site state-changing request blocked.",
      });
    }

    const origin = req.get("origin");
    if (origin && !isAllowedOrigin(origin)) {
      return res.status(403).json({
        success: false,
        message: "Untrusted request origin.",
      });
    }

    if (!origin) {
      const referer = req.get("referer");
      if (referer) {
        try {
          const refOrigin = new URL(referer).origin;
          if (!isAllowedOrigin(refOrigin)) {
            return res.status(403).json({
              success: false,
              message: "Untrusted request referer.",
            });
          }
        } catch {
          return res.status(403).json({
            success: false,
            message: "Invalid referer header.",
          });
        }
      }
    }

    const contentType = (req.get("content-type") || "").toLowerCase();
    if (
      contentType.startsWith("application/x-www-form-urlencoded") ||
      contentType.startsWith("text/plain")
    ) {
      return res.status(415).json({
        success: false,
        message: "Unsupported Content-Type.",
      });
    }
  }

  next();
});

app.use(
  "/api/pages",
  pageRoutes
);

app.use(
  "/api/navigation",
  navigationRoutes
);

app.use(
  "/api/home",
  homeRoutes
);

app.use(
  "/api/settings",
  settingsRoutes
);

app.use(
  "/api/media",
  mediaRoutes
);

app.use(
  "/api/folders",
  folderRoutes
);

/**Roles */
app.use(
  "/api/roles",
  roleRoutes
);

/**user routes*/
app.use(
  "/api/users",
  userRoutes
);

/**Auth */
app.use(
  "/api/auth",
  authRoutes
);


app.use(
  "/api/approvals",
  approvalRoutes
);

app.use(
  "/api/access",
  accessRoutes
);

app.use(
  "/api/audit-logs",
  auditRoutes
);

app.use(
  "/api/link-manager",
  linkManagerRoutes
);

app.use(
  "/api/dashboard",
  dashboardRoutes
);

app.use(
  "/api/calendar",
  calendarRoutes
);

app.use(
  "/api/organogram",
  organogramRoutes
);

/* ==========================================
    API HEALTH CHECK, VERSION & 404 ROUTE GUARD
========================================== */

app.get("/api", (req, res) => {
  res.json({
    success: true,
    message: "College CMS API is running.",
  });
});

// Lightweight version endpoint to allow mobile clients to detect new deployments automatically
app.get("/api/version", (req, res) => {
  const indexPath = path.join(distPath, "index.html");
  let version = "dev";
  try {
    if (fs.existsSync(indexPath)) {
      const stat = fs.statSync(indexPath);
      version = `${Math.floor(stat.mtimeMs)}_${stat.size}`;
    }
  } catch {}
  res.json({ success: true, version });
});

// Protect all /api/* routes from falling through to the React SPA fallback
app.all("/api/{*splat}", (req, res) => {
  res.status(404).json({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
  });
});

/* ==========================================
    LEGACY URL / FILE RESOLVER MIDDLEWARE
    Handles legacy WordPress files (/wp-content/*),
    dedicated /legacy-resolve endpoints, and mapped redirects.
========================================== */

app.use("/legacy-resolve", legacyResolveEndpoint);
app.use(handleLegacyRequest);

/* ==========================================
    STATIC REACT FRONTEND & SPA FALLBACK
========================================== */

// 1. Serve static frontend assets (JS, CSS, images, icons, fonts)
// index: false ensures index.html is NEVER served by express.static with static ETags/Last-Modified
app.use(
  express.static(distPath, {
    index: false,
    etag: true,
    lastModified: true,
    setHeaders: (res, filePath) => {
      if (filePath.includes("assets") || filePath.includes("dist" + path.sep + "assets")) {
        // Hashed JS/CSS chunks have unique hashes, safe to cache permanently
        res.set("Cache-Control", "public, max-age=31536000, immutable");
      } else {
        res.set("Cache-Control", "no-cache, must-revalidate");
      }
    },
  })
);

// SPA index.html handler with absolute anti-caching guarantees and no ETags
const serveIndexHtml = (req, res) => {
  const indexPath = path.join(distPath, "index.html");
  if (fs.existsSync(indexPath)) {
    res.set("Cache-Control", "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0");
    res.set("Pragma", "no-cache");
    res.set("Expires", "0");
    res.set("Surrogate-Control", "no-store");
    res.set("X-LiteSpeed-Cache-Control", "no-cache");
    res.removeHeader("ETag");
    res.removeHeader("Last-Modified");
    return res.sendFile(indexPath, { etag: false, lastModified: false });
  }

  return res.status(404).json({
    success: false,
    message: "Frontend production build (dist/index.html) not found. Run 'npm run build' first.",
  });
};

// Explicit root route
app.get("/", serveIndexHtml);

// 2. Fallback for React Router (SPA HTML5 History API)
// Direct hits to /admin, /courses, /page/:slug, etc. return index.html.
// Protect /api, /uploads, /legacy-resolve, and missing assets from returning index.html.
app.get("/{*splat}", (req, res) => {
  if (
    req.path.startsWith("/api") ||
    req.path.startsWith("/uploads") ||
    req.path.startsWith("/legacy-resolve") ||
    req.path.startsWith("/assets/")
  ) {
    return res.status(404).json({
      success: false,
      message: `Not found: ${req.method} ${req.originalUrl}`,
    });
  }

  return serveIndexHtml(req, res);
});

/* ==========================================
    GLOBAL ERROR HANDLER
========================================== */

app.use((err, req, res, next) => {

  console.error(err);

  const status =
    err.status ||
    err.statusCode ||
    (err.name === "MulterError" ? 400 : 500);

  res.status(status).json({

    success: false,

    message:
      status < 500
        ? err.message || "Request rejected."
        : "Internal Server Error",

    error:
      process.env.NODE_ENV === "development"
        ? err.message
        : undefined,

  });

});

/* ==========================================
    START SERVER
========================================== */

const PORT =
  process.env.PORT || 5000;

app.listen(PORT, () => {

  console.log(
    `🚀 Server running on port ${PORT}`
  );

});