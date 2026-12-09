import { toSafeUrl } from "./safeUrl";

const ALLOWED_TAGS = [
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
];

let domPurifyPromise = null;

const loadDomPurify = async () => {
  if (!domPurifyPromise) {
    domPurifyPromise = import("dompurify").then((mod) => mod.default || mod);
  }
  return domPurifyPromise;
};

const hardenLinksAndImages = (rootEl) => {
  if (!rootEl) return;

  rootEl.querySelectorAll("a").forEach((anchor) => {
    const rawHref = anchor.getAttribute("href") || "";
    const safeHref = toSafeUrl(rawHref, {
      allowRelative: true,
      allowMailto: true,
      allowTel: true,
    });
    if (!safeHref) {
      anchor.removeAttribute("href");
    } else {
      anchor.setAttribute("href", safeHref);
    }

    if (anchor.getAttribute("target") === "_blank") {
      anchor.setAttribute("rel", "noopener noreferrer");
    }
  });

  rootEl.querySelectorAll("img").forEach((img) => {
    const rawSrc = img.getAttribute("src") || "";
    const safeSrc = toSafeUrl(rawSrc, {
      allowRelative: true,
      allowMailto: false,
      allowTel: false,
    });
    if (!safeSrc) {
      img.remove();
    } else {
      img.setAttribute("src", safeSrc);
    }
  });
};

/**
 * Safely renders untrusted/CMS HTML into a DOM container element.
 * Uses the native Sanitizer API (Element.prototype.setHTML) when supported,
 * falling back to DOMPurify with direct DocumentFragment insertion (never innerHTML).
 */
export const renderSanitizedHtml = async (containerEl, htmlString) => {
  if (!containerEl) return;
  const html = typeof htmlString === "string" ? htmlString : "";

  if (!html) {
    containerEl.replaceChildren();
    return;
  }

  // Prefer native Sanitizer API when available in browser
  if (typeof Element !== "undefined" && "setHTML" in Element.prototype) {
    try {
      containerEl.setHTML(html, {
        sanitizer: {
          elements: ALLOWED_TAGS,
          attributes: ["href", "target", "rel", "title", "src", "alt", "class", "colspan", "rowspan", "loading"],
          comments: false,
        },
      });
      hardenLinksAndImages(containerEl);
      return;
    } catch {
      // Fall through to DOMPurify fragment insertion if strict dictionary rejects an option
    }
  }

  // Fallback to DOMPurify only when native setHTML is unavailable/rejected
  const DOMPurify = await loadDomPurify();
  const cleanFragment = DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    ALLOWED_TAGS,
    ALLOWED_ATTR: ["href", "target", "rel", "title", "src", "alt", "class", "colspan", "rowspan", "loading"],
    ALLOW_ARIA_ATTR: false,
    ALLOW_DATA_ATTR: false,
    KEEP_CONTENT: false,
    RETURN_DOM_FRAGMENT: true,
  });

  containerEl.replaceChildren(cleanFragment);
  hardenLinksAndImages(containerEl);
};
