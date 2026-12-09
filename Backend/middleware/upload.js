import multer from "multer";
import path from "path";
import fs from "fs";

import {
  getMediaType,
  MEDIA_DIRECTORIES,
} from "../utils/mediaHelpers.js";

/* -----------------------------
    UPLOAD DIRECTORIES
----------------------------- */

const uploadDirectories = Object.fromEntries(
  Object.entries(MEDIA_DIRECTORIES).map(
    ([key, folder]) => [
      key,
      `uploads/media/${folder}`,
    ]
  )
);

const ALLOWED_MIME_EXTENSIONS = {
  // Raster images only (explicitly excludes SVG)
  "image/jpeg": [".jpg", ".jpeg"],
  "image/png": [".png"],
  "image/webp": [".webp"],
  "image/gif": [".gif"],
  "image/avif": [".avif"],

  // Videos
  "video/mp4": [".mp4"],
  "video/webm": [".webm"],
  "video/quicktime": [".mov"],

  // Audio
  "audio/mpeg": [".mp3"],
  "audio/mp3": [".mp3"],
  "audio/wav": [".wav"],
  "audio/x-wav": [".wav"],
  "audio/ogg": [".ogg"],

  // Documents
  "application/pdf": [".pdf"],
  "application/msword": [".doc"],
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [".docx"],
  "application/vnd.ms-excel": [".xls", ".csv"],
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [".xlsx"],
  "application/vnd.ms-powerpoint": [".ppt"],
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": [".pptx"],
  "text/plain": [".txt"],
  "text/csv": [".csv"],
  "application/csv": [".csv"],

  // Archives
  "application/zip": [".zip"],
  "application/x-zip-compressed": [".zip"],
  "application/x-rar-compressed": [".rar"],
};

const BLOCKED_EXTENSIONS = new Set([
  ".svg",
  ".svgz",
  ".html",
  ".htm",
  ".xhtml",
  ".xml",
  ".js",
  ".mjs",
  ".cjs",
  ".php",
  ".py",
  ".sh",
  ".bat",
  ".cmd",
  ".exe",
]);

/* -----------------------------
    STORAGE
----------------------------- */

const storage = multer.diskStorage({

  destination(req, file, cb) {

    const type = getMediaType(file.mimetype);

    const uploadPath =
      uploadDirectories[type] || uploadDirectories.other;

    fs.mkdirSync(uploadPath, {
      recursive: true,
    });

    cb(null, uploadPath);

  },

  filename(req, file, cb) {

    const extension = path.extname(
      file.originalname || ""
    ).toLowerCase();

    const safeExt = /^\.[a-z0-9]{1,8}$/.test(extension) ? extension : "";

    const filename =
      `${Date.now()}-${Math.round(
        Math.random() * 1e9
      )}${safeExt}`;

    cb(null, filename);

  },

});

/* -----------------------------
    FILE FILTER
----------------------------- */

const fileFilter = (
  req,
  file,
  cb
) => {

  const ext = path.extname(file.originalname || "").toLowerCase();
  const mime = String(file.mimetype || "").toLowerCase();

  if (BLOCKED_EXTENSIONS.has(ext) || !ext) {
    const err = new Error("Unsupported or unsafe file extension.");
    err.status = 400;
    return cb(err, false);
  }

  const allowedExtsForMime = ALLOWED_MIME_EXTENSIONS[mime];
  if (!allowedExtsForMime || !allowedExtsForMime.includes(ext)) {
    const err = new Error("Unsupported file type or mismatched extension.");
    err.status = 400;
    return cb(err, false);
  }

  cb(null, true);

};

/* -----------------------------
    MULTER
----------------------------- */

const upload = multer({

  storage,

  fileFilter,

  limits: {

    fileSize: 50 * 1024 * 1024,

  },

});

export default upload;