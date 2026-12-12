import {
  MEDIA_TYPES,
  ACCEPTED_IMAGE_TYPES,
  ACCEPTED_DOCUMENT_TYPES,
  ACCEPTED_VIDEO_TYPES,
  ACCEPTED_AUDIO_TYPES,
  ACCEPTED_ARCHIVE_TYPES,
} from "../constants/mediaTypes";

export const getMediaType = (mimeType) => {
  if (ACCEPTED_IMAGE_TYPES.includes(mimeType)) {
    return MEDIA_TYPES.IMAGE;
  }

  if (mimeType === "application/pdf") {
    return MEDIA_TYPES.PDF;
  }

  if (ACCEPTED_DOCUMENT_TYPES.includes(mimeType)) {
    return MEDIA_TYPES.DOCUMENT;
  }

  if (ACCEPTED_VIDEO_TYPES.includes(mimeType)) {
    return MEDIA_TYPES.VIDEO;
  }

  if (ACCEPTED_AUDIO_TYPES.includes(mimeType)) {
    return MEDIA_TYPES.AUDIO;
  }

  if (ACCEPTED_ARCHIVE_TYPES.includes(mimeType)) {
    return MEDIA_TYPES.ARCHIVE;
  }

  return MEDIA_TYPES.OTHER;
};

export const formatFileSize = (bytes) => {
  if (bytes === null || bytes === undefined || isNaN(bytes)) return "";

  const units = ["B", "KB", "MB", "GB", "TB"];
  let size = Number(bytes);
  let index = 0;

  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index++;
  }

  const formatted = index === 0 ? size.toString() : size.toFixed(1);
  return `${formatted} ${units[index]}`;
};

const stripQueryAndHash = (value) =>
  typeof value === "string" ? value.split(/[?#]/)[0].toLowerCase() : "";

const getItemPathCandidate = (item) =>
  stripQueryAndHash(item?.url || item?.filename || item?.originalName || "");

export const isPdfItem = (item) => {
  const cleanUrl = stripQueryAndHash(item?.url);
  const cleanFile = stripQueryAndHash(item?.filename);
  const cleanOrig = stripQueryAndHash(item?.originalName);

  return Boolean(
    item?.type === "pdf" ||
      item?.mimeType === "application/pdf" ||
      item?.extension?.toLowerCase() === "pdf" ||
      cleanUrl.endsWith(".pdf") ||
      cleanFile.endsWith(".pdf") ||
      cleanOrig.endsWith(".pdf")
  );
};

export const isDocumentItem = (item) => {
  return Boolean(
    item?.type === "document" ||
      isPdfItem(item) ||
      item?.mimeType?.includes("word") ||
      item?.mimeType?.includes("excel") ||
      item?.mimeType?.includes("powerpoint") ||
      item?.mimeType?.startsWith("text/") ||
      /\.(pdf|doc|docx|xls|xlsx|ppt|pptx|txt|rtf|csv)$/i.test(
        getItemPathCandidate(item)
      )
  );
};

export const isImageItem = (item) => {
  return Boolean(
    item?.type === "image" ||
      item?.mimeType?.startsWith("image/") ||
      /\.(jpg|jpeg|png|webp|gif|svg|avif)$/i.test(getItemPathCandidate(item))
  );
};

export const isVideoItem = (item) => {
  return Boolean(
    item?.type === "video" ||
      item?.mimeType?.startsWith("video/") ||
      /\.(mp4|webm|mov|avi|mkv)$/i.test(getItemPathCandidate(item))
  );
};

export const isAudioItem = (item) => {
  return Boolean(
    item?.type === "audio" ||
      item?.mimeType?.startsWith("audio/") ||
      /\.(mp3|wav|ogg|m4a|flac)$/i.test(getItemPathCandidate(item))
  );
};

const DATE_LABEL_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "short",
  year: "numeric",
});

const TIME_LABEL_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

const FULL_TOOLTIP_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

const GROUP_HEADER_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
});

export const getLocalDateKey = (dateInput) => {
  if (!dateInput) return "";
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) return "";

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const getMediaTimestamp = (item) => {
  const raw = item?.createdAt || item?.updatedAt;
  if (!raw) return 0;
  const ms = new Date(raw).getTime();
  return Number.isNaN(ms) ? 0 : ms;
};

export const formatMediaDateDetails = (item) => {
  const rawCreated = item?.createdAt || item?.updatedAt;
  const createdDate = rawCreated ? new Date(rawCreated) : null;

  if (!createdDate || Number.isNaN(createdDate.getTime())) {
    return {
      hasDate: false,
      dateKey: "unknown",
      dateLabel: "Date unavailable",
      timeLabel: "",
      dateTimeLabel: "Date unavailable",
      fullTooltip: "Upload date unavailable",
      groupLabel: "Unknown Date",
      iso: undefined,
    };
  }

  const now = new Date();
  const todayKey = getLocalDateKey(now);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const yesterdayKey = getLocalDateKey(yesterday);

  const dateKey = getLocalDateKey(createdDate);
  const dateLabel = DATE_LABEL_FORMATTER.format(createdDate);
  const timeLabel = TIME_LABEL_FORMATTER.format(createdDate);

  let groupLabel = GROUP_HEADER_FORMATTER.format(createdDate);
  if (dateKey === todayKey) {
    groupLabel = `Today · ${dateLabel}`;
  } else if (dateKey === yesterdayKey) {
    groupLabel = `Yesterday · ${dateLabel}`;
  }

  const createdFull = FULL_TOOLTIP_FORMATTER.format(createdDate);
  let fullTooltip = `Uploaded: ${createdFull}`;

  if (item?.updatedAt) {
    const updatedDate = new Date(item.updatedAt);
    if (
      !Number.isNaN(updatedDate.getTime()) &&
      Math.abs(updatedDate.getTime() - createdDate.getTime()) > 60_000
    ) {
      fullTooltip += `\nUpdated: ${FULL_TOOLTIP_FORMATTER.format(updatedDate)}`;
    }
  }

  return {
    hasDate: true,
    dateKey,
    dateLabel,
    timeLabel,
    dateTimeLabel: `${dateLabel} · ${timeLabel}`,
    fullTooltip,
    groupLabel,
    iso: createdDate.toISOString(),
  };
};

export const matchesDateFilter = (item, dateFilter, customDate) => {
  if (!dateFilter || dateFilter === "all") return true;

  const timestamp = getMediaTimestamp(item);
  if (!timestamp) return false;

  const itemDate = new Date(timestamp);
  const itemKey = getLocalDateKey(itemDate);
  const now = new Date();

  if (dateFilter === "today") {
    return itemKey === getLocalDateKey(now);
  }

  if (dateFilter === "yesterday") {
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    return itemKey === getLocalDateKey(yesterday);
  }

  if (dateFilter === "7days") {
    const cutoff = new Date(now);
    cutoff.setHours(0, 0, 0, 0);
    cutoff.setDate(cutoff.getDate() - 6);
    return itemDate >= cutoff;
  }

  if (dateFilter === "30days") {
    const cutoff = new Date(now);
    cutoff.setHours(0, 0, 0, 0);
    cutoff.setDate(cutoff.getDate() - 29);
    return itemDate >= cutoff;
  }

  if (dateFilter === "thisMonth") {
    return (
      itemDate.getFullYear() === now.getFullYear() &&
      itemDate.getMonth() === now.getMonth()
    );
  }

  if (dateFilter === "custom") {
    if (!customDate) return true;
    return itemKey === customDate;
  }

  return true;
};

export const getFullMediaUrl = (url) => {
  if (!url || typeof url !== "string") return "";
  const trimmed = url.trim();
  if (!trimmed) return "";

  try {
    if (typeof window !== "undefined" && window.location?.origin) {
      const normalized =
        trimmed.startsWith("/") || /^https?:\/\//i.test(trimmed)
          ? trimmed
          : `/${trimmed}`;
      return new URL(normalized, window.location.origin).href;
    }
  } catch {
    // Fall back to the original string if URL parsing fails
  }

  return trimmed;
};

const legacyCopyText = (text) => {
  if (typeof document === "undefined") return false;
  const previousFocus = document.activeElement;
  const field = Object.assign(document.createElement("textarea"), {
    value: text,
  });
  field.setAttribute("readonly", "");
  field.style.cssText =
    "position:fixed;inset-block-start:0;inset-inline-start:0;opacity:0;pointer-events:none";
  document.body.append(field);
  field.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
    previousFocus?.focus?.({ preventScroll: true });
  }
};

export const copyTextToClipboard = async (text) => {
  if (!text) return false;

  try {
    if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to execCommand fallback for non-HTTPS or denied clipboard contexts
  }

  return legacyCopyText(text);
};
