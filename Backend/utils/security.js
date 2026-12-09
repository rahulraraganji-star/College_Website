import sanitizeHtml from "sanitize-html";

/* ==========================================
   STRING / REGEX / HTML ESCAPING HELPERS
========================================== */

/**
 * Escapes all RegExp metacharacters from untrusted search input and bounds length
 * to prevent ReDoS attacks in MongoDB $regex or JavaScript RegExp queries.
 */
export const escapeRegex = (input, maxLen = 128) => {
  if (typeof input !== "string") return "";
  const trimmed = input.trim().slice(0, maxLen);
  return trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

/**
 * HTML-encodes untrusted text for safe inclusion in plain HTML fragments/emails.
 */
export const escapeHtml = (value) => {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
};

/* ==========================================
   URL & PROTOCOL SAFETY HELPERS
========================================== */

const RESERVED_SYSTEM_PREFIXES = [
  "/admin",
  "/api",
  "/uploads",
  "/legacy-resolve",
  "/assets",
];

/**
 * Returns true if the normalized path targets a reserved CMS, API, or asset prefix.
 */
export const isReservedSystemPath = (normalizedPath) => {
  if (typeof normalizedPath !== "string") return false;
  const lower = normalizedPath.trim().toLowerCase();
  return RESERVED_SYSTEM_PREFIXES.some(
    (prefix) => lower === prefix || lower.startsWith(`${prefix}/`)
  );
};

/**
 * Validates URLs against safe schemes. Rejects javascript:, data:, vbscript:, file:, etc.
 */
export const toSafeUrl = (
  value,
  { allowRelative = true, allowMailto = true, allowTel = true } = {}
) => {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";

  if (trimmed.startsWith("#")) {
    return trimmed;
  }

  if (trimmed.startsWith("//")) {
    return "";
  }

  if (allowRelative && trimmed.startsWith("/")) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const protocol = parsed.protocol.toLowerCase();
    if (protocol === "http:" || protocol === "https:") return trimmed;
    if (allowMailto && protocol === "mailto:") return trimmed;
    if (allowTel && protocol === "tel:") return trimmed;
  } catch {
    // Reject non-URL arbitrary strings containing ':' schemes (e.g. obfuscated javascript:)
    if (!trimmed.includes(":") && allowRelative) {
      return trimmed;
    }
  }

  return "";
};

/* ==========================================
   ORIGIN / ANALYTICS VALIDATION
========================================== */

export const isValidMeasurementId = (value) => {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (trimmed === "") return true;
  return /^G-[A-Z0-9]{4,32}$/i.test(trimmed);
};

export const isValidGaPropertyId = (value) => {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (trimmed === "") return true;
  return /^\d{4,24}$/.test(trimmed);
};

/* ==========================================
   AUTH & PASSWORD VALIDATION
========================================== */

export const validateEmailFormat = (email) => {
  if (typeof email !== "string") return false;
  const normalized = email.trim().toLowerCase();
  if (!normalized || normalized.length > 254) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized);
};

export const validateStrongPassword = (password) => {
  if (typeof password !== "string") {
    return { valid: false, message: "Password must be a valid string." };
  }
  if (password.length < 8 || password.length > 128) {
    return {
      valid: false,
      message: "Password must be between 8 and 128 characters long.",
    };
  }
  if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    return {
      valid: false,
      message:
        "Password must contain at least one uppercase letter, one lowercase letter, and one number.",
    };
  }
  return { valid: true };
};

/* ==========================================
   HTML SANITIZATION (DEFENSE-IN-DEPTH)
========================================== */

const RICH_HTML_OPTIONS = {
  allowedTags: [
    "p",
    "br",
    "strong",
    "b",
    "em",
    "i",
    "u",
    "s",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "blockquote",
    "ul",
    "ol",
    "li",
    "a",
    "img",
    "figure",
    "figcaption",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
    "hr",
    "div",
    "span",
    "sub",
    "sup",
  ],
  allowedAttributes: {
    a: ["href", "target", "rel", "title", "class"],
    img: ["src", "alt", "title", "class", "loading"],
    "*": ["class", "colspan", "rowspan"],
  },
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowedSchemesAppliedToAttributes: ["href", "src"],
  allowProtocolRelative: false,
  disallowedTagsMode: "discard",
  transformTags: {
    a: (tagName, attribs) => {
      const next = { ...attribs };
      if (next.target === "_blank") {
        next.rel = "noopener noreferrer";
      }
      return { tagName, attribs: next };
    },
  },
};

export const sanitizeRichHtml = (value) => {
  if (typeof value !== "string") return value;
  return sanitizeHtml(value, RICH_HTML_OPTIONS);
};

const URL_FIELD_NAMES = new Set([
  "url",
  "linkUrl",
  "buttonLink",
  "primaryButtonLink",
  "secondaryButtonLink",
  "viewAllUrl",
  "mapEmbedUrl",
  "curriculumPdf",
  "syllabusPdf",
  "linkedin",
  "googleScholar",
  "website",
]);

const HTML_FIELD_NAMES = new Set(["content", "body", "message"]);

/**
 * Recursively sanitizes rich HTML fields and validates URL fields inside
 * page sections / home sections / courseData without breaking existing shapes.
 */
export const sanitizeContentTree = (node, keyName = "") => {
  if (typeof node === "string") {
    if (HTML_FIELD_NAMES.has(keyName)) {
      return sanitizeRichHtml(node);
    }
    if (URL_FIELD_NAMES.has(keyName)) {
      return toSafeUrl(node, {
        allowRelative: true,
        allowMailto: true,
        allowTel: true,
      });
    }
    return node;
  }

  if (Array.isArray(node)) {
    return node.map((item) => sanitizeContentTree(item, keyName));
  }

  if (node && typeof node === "object" && !(node instanceof Date)) {
    const out = {};
    for (const [k, v] of Object.entries(node)) {
      if (k === "__proto__" || k === "constructor" || k === "prototype") {
        continue;
      }
      out[k] = sanitizeContentTree(v, k);
    }
    return out;
  }

  return node;
};

/* ==========================================
   FILE UPLOAD MAGIC-BYTE VERIFICATION
========================================== */

const startsWithBytes = (buf, bytes, offset = 0) => {
  if (!Buffer.isBuffer(buf) || buf.length < offset + bytes.length) {
    return false;
  }
  for (let i = 0; i < bytes.length; i++) {
    if (buf[offset + i] !== bytes[i]) return false;
  }
  return true;
};

/**
 * Verifies the uploaded file header against expected safe formats.
 * Rejects active HTML/SVG/script content disguised with allowed MIME types.
 */
export const verifyFileMagicBytes = (buffer, ext) => {
  const normalizedExt = String(ext || "").toLowerCase();
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) return false;

  // Reject HTML / XML / SVG / script payloads masquerading as other types
  const headText = buffer.subarray(0, Math.min(512, buffer.length)).toString("utf8").trimStart().toLowerCase();
  if (
    headText.startsWith("<!doctype html") ||
    headText.startsWith("<html") ||
    headText.startsWith("<script") ||
    headText.startsWith("<svg") ||
    headText.startsWith("<?xml")
  ) {
    return false;
  }

  switch (normalizedExt) {
    case ".jpg":
    case ".jpeg":
      return startsWithBytes(buffer, [0xff, 0xd8, 0xff]);
    case ".png":
      return startsWithBytes(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    case ".gif":
      return startsWithBytes(buffer, [0x47, 0x49, 0x46, 0x38]);
    case ".webp":
      return (
        startsWithBytes(buffer, [0x52, 0x49, 0x46, 0x46]) &&
        startsWithBytes(buffer, [0x57, 0x45, 0x42, 0x50], 8)
      );
    case ".avif":
      return (
        startsWithBytes(buffer, [0x66, 0x74, 0x79, 0x70], 4) &&
        buffer.subarray(8, 16).toString("ascii").includes("avi")
      );
    case ".pdf":
      return startsWithBytes(buffer, [0x25, 0x50, 0x44, 0x46, 0x2d]);
    case ".doc":
    case ".xls":
    case ".ppt":
      return startsWithBytes(buffer, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);
    case ".docx":
    case ".xlsx":
    case ".pptx":
    case ".zip":
      return (
        startsWithBytes(buffer, [0x50, 0x4b, 0x03, 0x04]) ||
        startsWithBytes(buffer, [0x50, 0x4b, 0x05, 0x06]) ||
        startsWithBytes(buffer, [0x50, 0x4b, 0x07, 0x08])
      );
    case ".rar":
      return startsWithBytes(buffer, [0x52, 0x61, 0x72, 0x21]);
    case ".mp4":
    case ".mov":
      return startsWithBytes(buffer, [0x66, 0x74, 0x79, 0x70], 4) || startsWithBytes(buffer, [0x00, 0x00, 0x00]);
    case ".webm":
      return startsWithBytes(buffer, [0x1a, 0x45, 0xdf, 0xa3]);
    case ".mp3":
      return (
        startsWithBytes(buffer, [0x49, 0x44, 0x33]) ||
        (buffer.length >= 2 && buffer[0] === 0xff && (buffer[1] & 0xe0) === 0xe0)
      );
    case ".wav":
      return (
        startsWithBytes(buffer, [0x52, 0x49, 0x46, 0x46]) &&
        startsWithBytes(buffer, [0x57, 0x41, 0x56, 0x45], 8)
      );
    case ".ogg":
      return startsWithBytes(buffer, [0x4f, 0x67, 0x67, 0x53]);
    case ".txt":
    case ".csv":
      // Reject binary NUL bytes and HTML tag markers in plain-text uploads
      return !buffer.includes(0x00) && !/<script|<iframe|<html|<svg/i.test(buffer.toString("utf8", 0, Math.min(4096, buffer.length)));
    default:
      return false;
  }
};

/* ==========================================
   STATIC UPLOAD RESPONSE HEADERS
========================================== */

const ATTACHMENT_AND_SANDBOX_EXTS = new Set([
  ".svg",
  ".svgz",
  ".html",
  ".htm",
  ".xhtml",
  ".xml",
  ".js",
  ".mjs",
  ".txt",
  ".csv",
  ".zip",
  ".rar",
  ".doc",
  ".docx",
  ".xls",
  ".xlsx",
  ".ppt",
  ".pptx",
]);

/**
 * Applies defensive response headers for served user-uploaded files.
 * Keeps PDFs and raster images inline while forcing attachment + sandbox
 * on active/scriptable/document extensions.
 */
export const setSafeUploadHeaders = (res, filePath) => {
  const ext = String(filePath || "")
    .split("?")[0]
    .split("#")[0]
    .toLowerCase();
  const dotIdx = ext.lastIndexOf(".");
  const normalizedExt = dotIdx >= 0 ? ext.slice(dotIdx) : "";

  res.set("X-Content-Type-Options", "nosniff");
  res.set("Cross-Origin-Resource-Policy", "same-origin");

  if (ATTACHMENT_AND_SANDBOX_EXTS.has(normalizedExt)) {
    res.set("Content-Disposition", "attachment");
    res.set("Content-Security-Policy", "default-src 'none'; sandbox");
  }
};
