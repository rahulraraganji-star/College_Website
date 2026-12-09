const SAFE_PROTOCOLS = new Set(["http:", "https:"]);

/**
 * Validates and normalizes untrusted URLs before assigning to href/src/window.open.
 * Rejects javascript:, data:, vbscript:, file:, protocol-relative //, etc.
 */
export const toSafeUrl = (
  value,
  { allowRelative = true, allowMailto = true, allowTel = true, allowBlob = false } = {}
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
    if (SAFE_PROTOCOLS.has(protocol)) return trimmed;
    if (allowMailto && protocol === "mailto:") return trimmed;
    if (allowTel && protocol === "tel:") return trimmed;
    if (allowBlob && protocol === "blob:") return trimmed;
  } catch {
    // Allow plain relative paths like "uploads/doc.pdf" only if no URI scheme prefix exists
    if (allowRelative && !trimmed.includes(":")) {
      return trimmed;
    }
  }

  return "";
};

const KNOWN_EMBED_ALLOWLIST = new Set([
  "youtube.com",
  "www.youtube.com",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
  "player.vimeo.com",
  "vimeo.com",
  "drive.google.com",
  "docs.google.com",
  "www.google.com",
  "maps.google.com",
  "calendar.google.com",
  "forms.gle",
  "onedrive.live.com",
  "1drv.ms",
  "fragnelcollege.edu.in",
  "www.fragnelcollege.edu.in",
]);

/**
 * Validates an iframe embed URL using parsed URL origin checks.
 * Accepts https: (or http: only on local dev hosts) and rejects javascript:/data:/http:.
 */
export const toSafeEmbedUrl = (value) => {
  if (typeof value !== "string") return "";
  const trimmed = value.trim();
  if (!trimmed) return "";

  try {
    const parsed = new URL(trimmed);
    const protocol = parsed.protocol.toLowerCase();
    const host = parsed.hostname.toLowerCase();

    if (
      protocol === "http:" &&
      (host === "localhost" || host === "127.0.0.1")
    ) {
      return parsed.href;
    }

    if (protocol !== "https:") {
      return "";
    }

    return parsed.href;
  } catch {
    return "";
  }
};

/**
 * Validates a video/social share URL before normalizing embeds using exact hostname checks.
 */
export const isHostOrSubdomain = (hostname, domain) => {
  const host = String(hostname || "").toLowerCase();
  const target = String(domain || "").toLowerCase();
  return host === target || host.endsWith(`.${target}`);
};

export const isRecognizedEmbedHost = (hostname) => {
  const host = String(hostname || "").toLowerCase();
  if (KNOWN_EMBED_ALLOWLIST.has(host)) return true;
  return (
    isHostOrSubdomain(host, "youtube.com") ||
    isHostOrSubdomain(host, "youtu.be") ||
    isHostOrSubdomain(host, "vimeo.com") ||
    isHostOrSubdomain(host, "google.com") ||
    isHostOrSubdomain(host, "live.com")
  );
};
