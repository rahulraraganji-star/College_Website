import { useState, useRef, useEffect } from "react";
import {
  File,
  FileText,
  Image,
  Video,
  Music,
  Archive,
  Check,
  Link2,
  Calendar,
} from "lucide-react";
import DeleteActionsMenu from "../../components/DeleteActionsMenu";
import {
  formatFileSize,
  isPdfItem,
  isImageItem,
  formatMediaDateDetails,
  getFullMediaUrl,
  copyTextToClipboard,
} from "../utils/fileHelpers";

let lastAnnouncedCopyMessage = "";

const MediaCard = ({
  media,
  selected = false,
  view = "grid",
  onSelect,
  onDelete,
  onCopyLink,
}) => {
  const [imgError, setImgError] = useState(false);
  const [copyStatus, setCopyStatus] = useState("idle");
  const [liveMessage, setLiveMessage] = useState("");
  const copyTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const displayName = media.originalName || media.filename;

  const displaySize =
    typeof media.size === "number"
      ? formatFileSize(media.size)
      : media.size;

  const isPdf = isPdfItem(media);
  const isImage = isImageItem(media);
  const dateInfo = formatMediaDateDetails(media);
  const copyUrl = getFullMediaUrl(media.url);

  const getIcon = (size = 28) => {
    if (isPdf) {
      return <FileText size={size} className="text-red-500" />;
    }
    switch (media.type) {
      case "image":
        return <Image size={size} />;
      case "pdf":
      case "document":
        return <FileText size={size} />;
      case "video":
        return <Video size={size} />;
      case "audio":
        return <Music size={size} />;
      case "archive":
        return <Archive size={size} />;
      default:
        return <File size={size} />;
    }
  };

  const handleCopyLink = async (e) => {
    e.stopPropagation();
    if (!copyUrl) return;

    if (copyTimerRef.current) {
      clearTimeout(copyTimerRef.current);
    }

    const ok = await copyTextToClipboard(copyUrl);
    const nextStatus = ok ? "copied" : "failed";
    let announcement = ok ? "Copied" : "Copy failed";

    if (announcement === lastAnnouncedCopyMessage) {
      announcement += "\u00A0";
    }
    lastAnnouncedCopyMessage = announcement;

    setCopyStatus(nextStatus);
    setLiveMessage(announcement);

    if (ok) {
      onCopyLink?.(media, copyUrl);
    }

    copyTimerRef.current = setTimeout(() => {
      setCopyStatus("idle");
      setLiveMessage("");
    }, 2000);
  };

  const renderCopyButton = (fullWidth = false) => {
    if (!copyUrl) return null;

    const isCopied = copyStatus === "copied";
    const isFailed = copyStatus === "failed";

    return (
      <span className={fullWidth ? "block w-full" : "inline-flex items-center"}>
        <button
          type="button"
          onClick={handleCopyLink}
          title={`Copy URL for ${displayName}`}
          data-copied={isCopied ? "" : undefined}
          data-failed={isFailed ? "" : undefined}
          className={`
            min-h-[30px]
            inline-flex
            items-center
            justify-center
            gap-1.5
            rounded-lg
            border
            px-3
            py-1.5
            text-xs
            font-medium
            transition-colors
            ${fullWidth ? "w-full" : "shrink-0"}
            ${
              isCopied
                ? "border-green-600 bg-green-50 text-green-700"
                : isFailed
                  ? "border-red-500 bg-red-50 text-red-700"
                  : "border-gray-200 bg-gray-50 text-gray-700 hover:bg-black hover:text-white hover:border-black"
            }
          `}
        >
          {isCopied ? (
            <Check size={14} aria-hidden="true" />
          ) : (
            <Link2 size={14} aria-hidden="true" />
          )}
          <span>
            {isCopied ? "Copied" : isFailed ? "Copy failed" : "Copy Link"}
          </span>
        </button>
        <span className="sr-only" role="status">
          {liveMessage}
        </span>
      </span>
    );
  };

  if (view === "list") {
    return (
      <div
        onClick={() => onSelect?.(media)}
        className={`
          group
          cursor-pointer
          rounded-xl
          border
          bg-white
          p-3.5
          flex
          flex-wrap
          sm:flex-nowrap
          items-center
          justify-between
          gap-4
          transition-all
          duration-200
          hover:shadow-md
          ${
            selected
              ? "border-black ring-2 ring-black"
              : "border-gray-200"
          }
        `}
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          {/* Thumbnail */}
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-lg bg-gray-100 flex items-center justify-center shrink-0 overflow-hidden">
            {isImage && media.url && !imgError ? (
              <img
                src={media.url}
                alt={media.alt || displayName}
                loading="lazy"
                onError={() => setImgError(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="text-gray-400 flex flex-col items-center">
                {getIcon(24)}
              </div>
            )}
          </div>

          {/* Info */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 min-w-0">
              <h3
                className="font-medium text-sm text-gray-900 truncate"
                title={displayName}
              >
                {displayName}
              </h3>
              {selected && (
                <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-black text-white">
                  <Check size={12} />
                </span>
              )}
            </div>

            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
              <span
                className={`uppercase font-semibold px-1.5 py-0.5 rounded border text-[11px] ${
                  isPdf
                    ? "bg-red-50 text-red-700 border-red-200"
                    : "bg-gray-100 text-gray-700 border-gray-200"
                }`}
              >
                {isPdf ? "pdf" : media.type}
              </span>

              {displaySize && <span>{displaySize}</span>}

              {media.width && media.height && (
                <span>
                  {media.width} × {media.height}
                </span>
              )}

              <span className="inline-flex items-center gap-1 text-gray-500">
                <Calendar size={12} aria-hidden="true" className="shrink-0 text-gray-400" />
                <time dateTime={dateInfo.iso} title={dateInfo.fullTooltip}>
                  {dateInfo.dateTimeLabel}
                </time>
              </span>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div
          className="flex items-center gap-2 shrink-0 ml-auto"
          onClick={(e) => e.stopPropagation()}
        >
          {renderCopyButton(false)}
          <DeleteActionsMenu
            align="right"
            onDelete={() => onDelete?.(media)}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      onClick={() => onSelect?.(media)}
      className={`
        group
        cursor-pointer
        rounded-xl
        overflow-visible
        border
        bg-white
        flex
        flex-col
        transition-all
        duration-200
        hover:shadow-lg
        hover:-translate-y-1
        ${
          selected
            ? "border-black ring-2 ring-black"
            : "border-gray-200"
        }
      `}
    >
      {/* Preview */}
      <div
        className="
          relative
          aspect-square
          bg-gray-100
          rounded-t-xl
          flex
          items-center
          justify-center
        "
      >
        {isImage && media.url && !imgError ? (
          <img
            src={media.url}
            alt={
              media.alt ||
              media.originalName ||
              media.filename
            }
            loading="lazy"
            onError={() => setImgError(true)}
            className="
              w-full
              h-full
              object-cover
              rounded-t-xl
            "
          />
        ) : (
          <div className="text-gray-400 flex flex-col items-center justify-center px-3">
            {getIcon(32)}
            {isPdf && (
              <span className="mt-2 rounded border border-red-200 bg-red-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-600">
                PDF
              </span>
            )}
          </div>
        )}

        {/* Selected */}
        {selected && (
          <div
            className="
              absolute
              top-3
              right-3
              bg-black
              text-white
              rounded-full
              p-1
            "
          >
            <Check size={16} />
          </div>
        )}

        {/* Menu */}
        <div
          className="
            absolute
            top-3
            left-3
            opacity-100
            sm:opacity-0
            sm:group-hover:opacity-100
            sm:focus-within:opacity-100
            transition
          "
        >
          <DeleteActionsMenu
            align="left"
            onDelete={() => onDelete?.(media)}
          />
        </div>
      </div>

      {/* Info */}
      <div className="p-3.5 sm:p-4 flex-1 flex flex-col">
        <h3
          className="
            font-medium
            text-sm
            text-gray-900
            truncate
          "
          title={displayName}
        >
          {displayName}
        </h3>

        <div
          className="
            mt-2
            flex
            items-center
            justify-between
            gap-2
            text-xs
            text-gray-500
          "
        >
          <span
            className={`uppercase font-semibold px-1.5 py-0.5 rounded border text-[11px] ${
              isPdf
                ? "bg-red-50 text-red-700 border-red-200"
                : "bg-gray-100 text-gray-700 border-gray-200"
            }`}
          >
            {isPdf ? "pdf" : media.type}
          </span>

          <span className="truncate">
            {displaySize}
          </span>
        </div>

        {media.width && media.height && (
          <div className="mt-1.5 text-xs text-gray-400">
            {media.width} × {media.height}
          </div>
        )}

        {/* Date details */}
        <div
          className="mt-2 flex items-center gap-1.5 text-xs text-gray-500"
          title={dateInfo.fullTooltip}
        >
          <Calendar size={12} aria-hidden="true" className="shrink-0 text-gray-400" />
          <time dateTime={dateInfo.iso} className="truncate">
            {dateInfo.dateTimeLabel}
          </time>
        </div>

        {/* Copy Link */}
        {copyUrl && (
          <div className="mt-auto pt-3">
            <div className="pt-2.5 border-t border-gray-100">
              {renderCopyButton(true)}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default MediaCard;
