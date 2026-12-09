import mongoose from "mongoose";
import Page from "../models/page.js";
import NavigationItem from "../models/NavigationItem.js";
import { createApprovalRequest } from "../services/approvalService.js";
import { clearServerNavigationCache } from "./navigation.controller.js";
import { sanitizeContentTree } from "../utils/security.js";

const canPublishDirectly = (authUser) =>
  authUser?.role === "super_admin" ||
  authUser?.role === "admin" ||
  (Array.isArray(authUser?.permissions) &&
    authUser.permissions.includes("pages.publish"));

const sanitizePagePayload = (body = {}, { partial = false } = {}) => {
  const out = {};

  if (!partial || body.title !== undefined) {
    out.title = typeof body.title === "string" ? body.title.trim() : "";
  }
  if (!partial || body.slug !== undefined) {
    out.slug = typeof body.slug === "string" ? body.slug.trim() : "";
  }
  if (!partial || body.parentSlug !== undefined) {
    out.parentSlug =
      typeof body.parentSlug === "string" && body.parentSlug.trim()
        ? body.parentSlug.trim()
        : null;
  }
  if (!partial || body.template !== undefined) {
    out.template = body.template === "courses" ? "courses" : "default";
  }
  if (!partial || body.sections !== undefined) {
    out.sections =
      body.sections && typeof body.sections === "object"
        ? sanitizeContentTree(body.sections)
        : {};
  }
  if (!partial || body.courseData !== undefined) {
    out.courseData = body.courseData
      ? sanitizeContentTree(body.courseData)
      : null;
  }
  if (!partial || body.content !== undefined) {
    out.content = Array.isArray(body.content)
      ? sanitizeContentTree(body.content)
      : [];
  }
  if (body.isPublished !== undefined) {
    out.isPublished = Boolean(body.isPublished);
  } else if (!partial) {
    out.isPublished = true;
  }

  return out;
};

// In-Memory Fast Cache for public page reads
const serverPageCache = new Map();
const serverSidebarCache = new Map();

export const clearServerPageCache = () => {
  serverPageCache.clear();
  serverSidebarCache.clear();
  clearServerNavigationCache();
};

export const getPageBySlug = async (req, res) => {
  try {
    const slug = req.params.slug;
    if (serverPageCache.has(slug)) {
      return res.json(serverPageCache.get(slug));
    }

    const page = await Page.findOne({
      slug,
      $or: [
        { isPublished: true },
        { isPublished: { $exists: false } }
      ],
    }).lean();

    if (!page) {
      return res.status(404).json({ message: "Page not found" });
    }

    serverPageCache.set(slug, page);
    res.json(page);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: "Server error" });
  }
};

export const getAllPages = async (req, res) => {
  try {

    const allowedPages =
      req.authUser?.allowedPages || [];

    let query = {};

    /* ------------------------------------------
       RESTRICT BY EFFECTIVE USER PAGE SCOPE
    ------------------------------------------ */

    if (!allowedPages.includes("*")) {
      if (allowedPages.length === 0) {
        return res.json([]);
      }
      query.$or = [
        { parentSlug: { $in: allowedPages } },
        { slug: { $in: allowedPages } },
      ];
    }

    const pages = await Page.find(query)
      .select("title slug parentSlug template isPublished createdAt updatedAt")
      .sort({
        createdAt: -1,
      })
      .lean();

    res.json(pages);

  } catch (error) {

    console.error(error);

    res.status(500).json({
      message: "Server error",
    });
  }
};

export const getPagesByParent = async (req, res) => {
  try {
    const parentSlug = req.params.parentSlug;
    if (serverSidebarCache.has(parentSlug)) {
      return res.json(serverSidebarCache.get(parentSlug));
    }

    const pages = await Page.find({
      parentSlug,
      $or: [
        { isPublished: true },
        { isPublished: { $exists: false } },
      ],
    })
      .select("title slug parentSlug")
      .sort({ createdAt: 1 })
      .lean();

    serverSidebarCache.set(parentSlug, pages);
    res.json(pages);
  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Failed to fetch pages",
    });
  }
};

export const createPage = async (req, res) => {
  try {
    const pageData = sanitizePagePayload(req.body, { partial: false });

    if (!pageData.title || !pageData.slug) {
      return res.status(400).json({
        success: false,
        message: "Title and slug are required.",
      });
    }

    const existing = await Page.findOne({ slug: pageData.slug }).select("_id").lean();
    if (existing) {
      return res.status(400).json({
        success: false,
        message: "Slug already exists",
      });
    }

    if (!canPublishDirectly(req.authUser)) {
      const { approvalRequest } = await createApprovalRequest({
        req,
        actor: req.authUser,
        resourceType: "page",
        resourceId: null,
        resourceName: pageData.title,
        action: "create",
        before: null,
        after: pageData,
      });

      return res.status(202).json({
        success: true,
        message:
          "Your new page has been submitted for Admin approval. It will be published once approved.",
        approvalRequired: true,
        approvalRequestId: approvalRequest._id,
      });
    }

    const page = new Page(pageData);

    await page.save();
    clearServerPageCache();

    // Automatically create a navigation child
    if (page.parentSlug) {
      const lastItem = await NavigationItem
        .find({ menuKey: page.parentSlug })
        .sort({ order: -1 })
        .limit(1);

      const nextOrder =
        lastItem.length > 0
          ? lastItem[0].order + 1
          : 1;

      await NavigationItem.create({
        pageId: page._id,
        menuKey: page.parentSlug,
        label: page.title,
        slug: `/${page.parentSlug}/${page.slug}`,
        icon: "",
        order: nextOrder,
        isActive: true,
      });
    }

    res.status(201).json(page);

  } catch (error) {

    if (error.code === 11000) {
      return res.status(400).json({
        message: "Slug already exists",
      });
    }

    console.error(error);

    res.status(500).json({
      message: "Server error",
    });
  }
};

export const updatePage = async (req, res) => {
  try {
    /* ==========================================
       FIND EXISTING PAGE
    ========================================== */

    const idOrSlug = req.params.id;
    let page = null;

    if (mongoose.Types.ObjectId.isValid(idOrSlug)) {
      page = await Page.findById(idOrSlug);
    }

    if (!page) {
      page = await Page.findOne({ slug: idOrSlug });
    }

    if (!page) {
      return res.status(404).json({
        success: false,
        message: "Page not found",
      });
    }


    /* ==========================================
       DEPARTMENT EDITOR
       → APPROVAL REQUIRED
    ========================================== */

    /* ==========================================
       APPROVAL GATE
       Anyone WITHOUT the pages.publish permission
       must submit changes for approval — this
       covers all department editors regardless of
       what their role is named.
    ========================================== */

    const sanitizedPatch = sanitizePagePayload(req.body, { partial: true });

    const directPublish = canPublishDirectly(req.authUser);

    if (!directPublish) {
      const triesSlugChange =
        req.body?.slug !== undefined && req.body.slug !== page.slug;
      const triesParentChange =
        req.body?.parentSlug !== undefined &&
        (req.body.parentSlug || null) !== (page.parentSlug || null);
      const triesPublishChange =
        req.body?.isPublished !== undefined &&
        Boolean(req.body.isPublished) !== Boolean(page.isPublished);

      if (triesSlugChange || triesParentChange || triesPublishChange) {
        return res.status(403).json({
          success: false,
          message:
            "You do not have permission to change page slug, parent section, or publish state.",
        });
      }

      const before = page.toObject();
      const after = {
        ...before,
        ...sanitizedPatch,
        slug: before.slug,
        parentSlug: before.parentSlug,
        isPublished: before.isPublished,
      };


      const { approvalRequest } =
        await createApprovalRequest({
          req,
          actor: req.authUser,

          resourceType: "page",

          resourceId: page._id,

          resourceName: page.title,

          action: "update",

          before,

          after,
        });


      return res.status(202).json({
        success: true,

        message:
          "Your changes have been submitted for Admin approval. They will go live once approved.",

        approvalRequired: true,

        approvalRequestId:
          approvalRequest._id,
      });
    }


    /* ==========================================
       ADMIN / SUPER ADMIN / PUBLISHER
       → DIRECT UPDATE
    ========================================== */

    const updatedPage =
      await Page.findByIdAndUpdate(
        page._id,
        { $set: sanitizedPatch },
        {
          new: true,
          runValidators: true,
        }
      );

    if (!updatedPage) {
      return res.status(404).json({
        success: false,
        message: "Page not found",
      });
    }

    clearServerPageCache();

    /* ==========================================
       UPDATE NAVIGATION ITEM
    ========================================== */

    await NavigationItem.findOneAndUpdate(
      {
        pageId: updatedPage._id,
      },
      {
        label: updatedPage.title,

        slug:
          `/${updatedPage.parentSlug}/${updatedPage.slug}`,
      }
    );


    return res.json({
      success: true,
      message: "Page updated successfully.",
      page: updatedPage,
      approvalRequired: false,
    });


  } catch (error) {

    console.error(
      "UPDATE PAGE ERROR:",
      error
    );

    return res.status(500).json({
      success: false,
      message: "Failed to update page",
    });
  }
};

export const deletePage = async (req, res) => {
  try {
    const idOrSlug = req.params.id;
    let page = null;

    if (mongoose.Types.ObjectId.isValid(idOrSlug)) {
      page = await Page.findById(idOrSlug);
    }

    if (!page) {
      page = await Page.findOne({ slug: idOrSlug });
    }

    if (!page) {
      return res.status(404).json({
        success: false,
        message: "Page not found",
      });
    }

    if (!canPublishDirectly(req.authUser)) {
      const { approvalRequest } = await createApprovalRequest({
        req,
        actor: req.authUser,
        resourceType: "page",
        resourceId: page._id,
        resourceName: page.title,
        action: "delete",
        before: page.toObject(),
        after: null,
      });

      return res.status(202).json({
        success: true,
        message:
          "Your page deletion request has been submitted for Admin approval.",
        approvalRequired: true,
        approvalRequestId: approvalRequest._id,
      });
    }

    await Page.findByIdAndDelete(page._id);
    clearServerPageCache();

    // Delete corresponding navigation item
    try {
      await NavigationItem.findOneAndDelete({
        pageId: page._id,
      });
    } catch (navErr) {
      console.warn("NavigationItem cleanup warning:", navErr);
    }

    res.status(200).json({
      success: true,
      message: "Page deleted successfully",
    });

  } catch (error) {
    console.error("DELETE PAGE ERROR:", error);

    res.status(500).json({
      success: false,
      message:
        process.env.NODE_ENV === "development"
          ? error.message || "Server Error"
          : "Failed to delete page.",
    });
  }
};

export const togglePublishPage = async (req, res) => {
  try {
    if (!canPublishDirectly(req.authUser)) {
      return res.status(403).json({
        success: false,
        message: "Only administrators or users with pages.publish permission can publish or unpublish pages.",
      });
    }

    const idOrSlug = req.params.id;
    let page = null;

    if (mongoose.Types.ObjectId.isValid(idOrSlug)) {
      page = await Page.findById(idOrSlug);
    }

    if (!page) {
      page = await Page.findOne({ slug: idOrSlug });
    }

    if (!page) {
      return res.status(404).json({
        success: false,
        message: "Page not found",
      });
    }

    page.isPublished = !page.isPublished;

    await page.save();
    clearServerPageCache();

    // Update navigation item active status to match page
    try {
      await NavigationItem.findOneAndUpdate(
        { pageId: page._id },
        { isActive: page.isPublished }
      );
    } catch (navErr) {
      console.warn("NavigationItem update warning:", navErr);
    }

    res.status(200).json({
      success: true,
      message: page.isPublished
        ? "Page published successfully"
        : "Page unpublished successfully",
      page,
    });
  } catch (error) {
    console.error("TOGGLE PUBLISH ERROR:", error);

    res.status(500).json({
      success: false,
      message:
        process.env.NODE_ENV === "development"
          ? error.message || "Server Error"
          : "Failed to toggle publish state.",
    });
  }
};

export const getPageById = async (req, res) => {
  try {
    const idOrSlug = req.params.id;
    let page = null;

    if (mongoose.Types.ObjectId.isValid(idOrSlug)) {
      page = await Page.findById(idOrSlug);
    }

    if (!page) {
      page = await Page.findOne({ slug: idOrSlug });
    }

    if (!page) {
      return res.status(404).json({
        message: "Page not found",
      });
    }

    res.json(page);

  } catch (error) {
    console.error(error);

    res.status(500).json({
      message: "Server Error",
    });
  }
};