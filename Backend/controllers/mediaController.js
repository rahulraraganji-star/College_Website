import fs from "fs";
import path from "path";
import sharp from "sharp";

import Media from "../models/Media.js";
import Folder from "../models/Folder.js";

import {
  getMediaType,
  getExtension,
  parseTags,
  MEDIA_DIRECTORIES,
} from "../utils/mediaHelpers.js";
import { verifyFileMagicBytes } from "../utils/security.js";

const unlinkIfExists = (targetPath) => {
  if (!targetPath) return;
  try {
    if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
  } catch {}
};

const readFileHeader = (filePath, maxBytes = 65536) => {
  const stat = fs.statSync(filePath);
  const bytesToRead = Math.min(stat.size, maxBytes);
  const buffer = Buffer.alloc(bytesToRead);
  const fd = fs.openSync(filePath, "r");
  try {
    fs.readSync(fd, buffer, 0, bytesToRead, 0);
  } finally {
    fs.closeSync(fd);
  }
  return buffer;
};

/* ==========================================
    Upload Media
========================================== */

export const uploadMedia = async (
  req,
  res
) => {

  try {

    if (!req.file) {

      return res.status(400).json({
        success: false,
        message: "No file uploaded.",
      });

    }

    const file = req.file;
    const ext = path.extname(file.filename || file.originalname || "").toLowerCase();

    // Verify file content magic bytes before storing or processing
    const headerBuf = readFileHeader(file.path);
    if (!verifyFileMagicBytes(headerBuf, ext)) {
      unlinkIfExists(file.path);
      return res.status(400).json({
        success: false,
        message: "Uploaded file content does not match its declared file type.",
      });
    }

    const type = getMediaType(file.mimetype);

    if (req.body.folder) {

      const folder = await Folder.findById(
        req.body.folder
      );

      if (!folder) {
        unlinkIfExists(file.path);
        return res.status(400).json({
          success: false,
          message: "Folder not found.",
        });

      }

    }

    let finalWidth = req.body.width || null;
    let finalHeight = req.body.height || null;
    let finalSize = file.size;

    const rasterOptimizable = [".jpg", ".jpeg", ".png", ".webp"].includes(ext);

    if (type === "image" && file.path && fs.existsSync(file.path) && rasterOptimizable) {
      try {
        let pipeline = sharp(file.path).rotate();
        const metadata = await sharp(file.path).rotate().metadata();
        finalWidth = metadata.width || null;
        finalHeight = metadata.height || null;

        if (metadata.width && metadata.width > 1920) {
          pipeline = pipeline.resize({ width: 1920, withoutEnlargement: true });
        }

        if (ext === ".png") {
          pipeline = pipeline.png({ quality: 82, compressionLevel: 9 });
        } else if (ext === ".webp") {
          pipeline = pipeline.webp({ quality: 80 });
        } else {
          pipeline = pipeline.jpeg({ quality: 82, mozjpeg: true, progressive: true });
        }

        const tempPath = file.path + ".tmp";
        await pipeline.toFile(tempPath);
        fs.renameSync(tempPath, file.path);

        const stat = fs.statSync(file.path);
        finalSize = stat.size;

        const webpPath = file.path.replace(/\.(jpe?g|png)$/i, ".webp");
        if (!fs.existsSync(webpPath)) {
          await sharp(file.path).webp({ quality: 80 }).toFile(webpPath).catch(() => {});
        }
      } catch (sharpErr) {
        unlinkIfExists(file.path + ".tmp");
        unlinkIfExists(file.path);
        return res.status(400).json({
          success: false,
          message: "Invalid or corrupted image file.",
        });
      }
    }

    const media = await Media.create({

      filename: file.filename,

      originalName:
        file.originalname,

      url: `/uploads/media/${MEDIA_DIRECTORIES[type]}/${file.filename}`,

      type,

      mimeType: file.mimetype,

      extension: getExtension(
        file.originalname
      ),

      size: finalSize,

      width: finalWidth,

      height: finalHeight,

      alt: req.body.alt || "",

      folder:
        req.body.folder || null,

      tags: parseTags(req.body.tags),

    });

    const populatedMedia =
      await Media.findById(media._id)
        .populate("folder", "name slug");

    res.status(201).json({

      success: true,

      message: "Media uploaded successfully.",

      media: populatedMedia,

    });

  } catch (error) {

    unlinkIfExists(req.file?.path);
    console.error(error);

    res.status(500).json({

      success: false,

      message:
        "Failed to upload media.",

      error:
        process.env.NODE_ENV === "development"
          ? error.message
          : undefined,

    });

  }

};

/* ==========================================
    Get All Media
========================================== */

export const getAllMedia = async (
  req,
  res
) => {

  try {

    const media =
      await Media.find()

        .populate(
          "folder",
          "name slug"
        )

        .sort({
          createdAt: -1,
        });

    res.json({

      success: true,

      count: media.length,

      media,

    });

  } catch (error) {

    unlinkIfExists(req.file?.path);
    console.error(error);

    res.status(500).json({

      success: false,

      message:
        "Failed to fetch media.",

      error:
        process.env.NODE_ENV === "development"
          ? error.message
          : undefined,

    });

  }

};
/* ==========================================
    Get Single Media
========================================== */

export const getMediaById = async (
  req,
  res
) => {

  try {

    const media = await Media.findById(
      req.params.id
    ).populate(
      "folder",
      "name slug"
    );

    if (!media) {

      return res.status(404).json({

        success: false,

        message: "Media not found.",

      });

    }

    res.json({

      success: true,

      media,

    });

  } catch (error) {

    unlinkIfExists(req.file?.path);
    console.error(error);

    res.status(500).json({

      success: false,

      message: "Failed to fetch media.",

      error:
        process.env.NODE_ENV === "development"
          ? error.message
          : undefined,

    });

  }

};

/* ==========================================
    Update Media
========================================== */

export const updateMedia = async (
  req,
  res
) => {

  try {

    const media =
      await Media.findById(
        req.params.id
      );

    if (!media) {

      return res.status(404).json({

        success: false,

        message: "Media not found.",

      });

    }

    media.alt =
      req.body.alt ??
      media.alt;

    if (req.body.folder !== undefined) {

      if (req.body.folder) {

        const folder = await Folder.findById(
          req.body.folder
        );

        if (!folder) {

          return res.status(400).json({

            success: false,

            message: "Folder not found.",

          });

        }

      }

      media.folder = req.body.folder || null;

    }

    if (req.body.tags !== undefined) {

      media.tags = Array.isArray(req.body.tags)
        ? req.body.tags
        : parseTags(req.body.tags);

    }

    await media.save();

    const updatedMedia =
      await Media.findById(media._id)
        .populate("folder", "name slug");

    res.json({

      success: true,

      message:
        "Media updated successfully.",

      media: updatedMedia,

    });

  } catch (error) {

    unlinkIfExists(req.file?.path);
    console.error(error);

    res.status(500).json({

      success: false,

      message:
        "Failed to update media.",

      error:
        process.env.NODE_ENV === "development"
          ? error.message
          : undefined,

    });

  }

};

/* ==========================================
    Delete Media
========================================== */

export const deleteMedia = async (
  req,
  res
) => {

  try {

    const media =
      await Media.findById(
        req.params.id
      );

    if (!media) {

      return res.status(404).json({

        success: false,

        message: "Media not found.",

      });

    }

    const filePath = path.join(
      process.cwd(),
      media.url.replace(/^\//, "")
    );

    try {

      await fs.promises.unlink(filePath);

    } catch (err) {

      if (err.code !== "ENOENT") {

        throw err;

      }

    }

    await media.deleteOne();

    res.json({

      success: true,

      message:
        "Media deleted successfully.",

      deletedId: req.params.id,

    });

  } catch (error) {

    unlinkIfExists(req.file?.path);
    console.error(error);

    res.status(500).json({

      success: false,

      message:
        "Failed to delete media.",

      error:
        process.env.NODE_ENV === "development"
          ? error.message
          : undefined,

    });

  }

};

/* ==========================================
    Bulk Delete Media
========================================== */

export const deleteMediaBulk = async (req, res) => {
  try {
    const { ids } = req.body;

    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Media IDs are required.",
      });
    }

    const mediaItems = await Media.find({
      _id: { $in: ids },
    });

    if (!mediaItems.length) {
      return res.status(404).json({
        success: false,
        message: "No media items found.",
      });
    }

    let deletedFiles = 0;

    for (const media of mediaItems) {
      const filePath = path.join(
        process.cwd(),
        media.url.replace(/^\//, "")
      );

      try {
        await fs.promises.unlink(filePath);
        deletedFiles++;
      } catch (err) {
        if (err.code !== "ENOENT") {
          console.error(
            `Failed to delete file: ${media.url}`,
            err
          );
        }
      }
    }

    const result = await Media.deleteMany({
      _id: { $in: ids },
    });

    return res.json({
      success: true,
      message: "Media deleted successfully.",
      deletedCount: result.deletedCount,
      deletedFiles,
    });
  } catch (error) {
    console.error("BULK MEDIA DELETE ERROR:", error);

    return res.status(500).json({
      success: false,
      message: "Failed to delete media.",
      error:
        process.env.NODE_ENV === "development"
          ? error.message
          : undefined,
    });
  }
};