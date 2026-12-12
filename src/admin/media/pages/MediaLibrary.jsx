import { useState, useMemo, useRef, useEffect } from "react";
import { Calendar } from "lucide-react";
import useMediaLibrary from "../hooks/useMediaLibrary";
import FolderCard from "../components/FolderCard";
import MediaCard from "../components/MediaCard";
import UploadDropzone from "../components/UploadDropzone";
import FolderBreadcrumb from "../components/FolderBreadcrumb";
import MediaToolbar from "../components/MediaToolbar";
import ConfirmModal from "../../components/ConfirmModal";
import Toast from "../../components/Toast";
import {
  isPdfItem,
  isDocumentItem,
  isImageItem,
  isVideoItem,
  isAudioItem,
  getLocalDateKey,
  getMediaTimestamp,
  formatMediaDateDetails,
  matchesDateFilter,
} from "../utils/fileHelpers";

const MediaLibrary = () => {
  /* -----------------------------
      STATES
  ----------------------------- */
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("all");
  const [customDate, setCustomDate] = useState("");
  const [sort, setSort] = useState("latest");
  const [view, setView] = useState("grid");
  const [path, setPath] = useState([]);
  const [selectedMediaIds, setSelectedMediaIds] = useState([]);
  const [uploading, setUploading] = useState(false);
  const uploadInputRef = useRef(null);
  const toastTimerRef = useRef(null);

  // Toast state
  const [toast, setToast] = useState({
    open: false,
    type: "success",
    message: "",
  });

  // Delete states
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteType, setDeleteType] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const {
    media,
    folders,
    loading,
    error,
    loadLibrary,
    uploadMedia,
    deleteMedia,
    deleteMediaBulk,
    createFolder,
    deleteFolder,
    currentFolder,
    setSearch: setLibrarySearch,
    setCurrentFolder,
  } = useMediaLibrary();

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  /* -----------------------------
      SEARCH & FILTERS
  ----------------------------- */
  const handleSearch = (value) => {
    setSearch(value);
    setLibrarySearch(value);
  };

  const handleDateFilterChange = (nextDateFilter) => {
    setDateFilter(nextDateFilter);
    if (nextDateFilter === "custom" && !customDate) {
      setCustomDate(getLocalDateKey(new Date()));
    }
  };

  const handleClearFilters = () => {
    setSearch("");
    setLibrarySearch("");
    setFilter("all");
    setDateFilter("all");
    setCustomDate("");
  };

  /* -----------------------------
      TOAST HELPER
  ----------------------------- */
  const showToast = (type, message) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }

    setToast({
      open: true,
      type,
      message,
    });

    toastTimerRef.current = setTimeout(() => {
      setToast((prev) => ({
        ...prev,
        open: false,
      }));
    }, 3000);
  };

  const handleCopyLink = (item) => {
    const label = isPdfItem(item)
      ? "PDF link"
      : isImageItem(item)
        ? "Image link"
        : "Media link";
    showToast("success", `${label} copied to clipboard.`);
  };

  /* -----------------------------
      UPLOAD
  ----------------------------- */
  const handleUpload = async (files) => {
    if (!files || !files.length) return;

    try {
      setUploading(true);
      let successCount = 0;
      let errorCount = 0;

      for (const file of files) {
        const formData = new FormData();
        formData.append("file", file);
        if (currentFolder) {
          formData.append("folder", currentFolder);
        }

        try {
          await uploadMedia(formData);
          successCount++;
        } catch (err) {
          console.error("MEDIA UPLOAD ERROR for", file.name, err);
          errorCount++;
        }
      }

      if (successCount > 0 && errorCount === 0) {
        showToast(
          "success",
          `${successCount} ${successCount === 1 ? "media item" : "media items"} uploaded successfully.`
        );
      } else if (successCount > 0 && errorCount > 0) {
        showToast("error", `${successCount} uploaded, ${errorCount} failed.`);
      } else if (errorCount > 0) {
        showToast("error", "Failed to upload media.");
      }
    } catch (error) {
      console.error("MEDIA UPLOAD ERROR:", error);
      showToast("error", error.message || "Failed to upload media.");
    } finally {
      setUploading(false);
    }
  };

  /* -----------------------------
      FILTERING, SORTING & DATE GROUPING
  ----------------------------- */
  const dateFilteredMedia = useMemo(() => {
    return media.filter((item) =>
      matchesDateFilter(item, dateFilter, customDate)
    );
  }, [media, dateFilter, customDate]);

  const filterCounts = useMemo(() => {
    const counts = {
      all: dateFilteredMedia.length,
      image: 0,
      pdf: 0,
      document: 0,
      video: 0,
      audio: 0,
    };

    for (const item of dateFilteredMedia) {
      if (isImageItem(item)) counts.image++;
      if (isPdfItem(item)) counts.pdf++;
      if (isDocumentItem(item)) counts.document++;
      if (isVideoItem(item)) counts.video++;
      if (isAudioItem(item)) counts.audio++;
    }

    return counts;
  }, [dateFilteredMedia]);

  const filteredMedia = useMemo(() => {
    if (!filter || filter === "all") {
      return dateFilteredMedia;
    }

    return dateFilteredMedia.filter((item) => {
      if (filter === "pdf") return isPdfItem(item);
      if (filter === "document") return isDocumentItem(item);
      if (filter === "image") return isImageItem(item);
      if (filter === "video") return isVideoItem(item);
      if (filter === "audio") return isAudioItem(item);
      return item.type === filter;
    });
  }, [dateFilteredMedia, filter]);

  const sortedMedia = useMemo(() => {
    return filteredMedia.toSorted((a, b) => {
      switch (sort) {
        case "name":
          return (a.originalName || a.filename || "").localeCompare(
            b.originalName || b.filename || ""
          );
        case "size":
          return (Number(b.size) || 0) - (Number(a.size) || 0);
        case "oldest":
          return getMediaTimestamp(a) - getMediaTimestamp(b);
        case "latest":
        default:
          return getMediaTimestamp(b) - getMediaTimestamp(a);
      }
    });
  }, [filteredMedia, sort]);

  const isDateGrouped = sort === "latest" || sort === "oldest";

  const dateGroups = useMemo(() => {
    if (!isDateGrouped) return [];

    const grouped = Map.groupBy(
      sortedMedia,
      (item) => formatMediaDateDetails(item).dateKey
    );

    return Array.from(grouped.entries()).map(([dateKey, items]) => {
      const { groupLabel, dateLabel } = formatMediaDateDetails(items[0]);
      let imageCount = 0;
      let pdfCount = 0;

      for (const item of items) {
        if (isImageItem(item)) imageCount++;
        if (isPdfItem(item)) pdfCount++;
      }

      return {
        dateKey,
        groupLabel,
        dateLabel,
        items,
        imageCount,
        pdfCount,
      };
    });
  }, [sortedMedia, isDateGrouped]);

  /* -----------------------------
      SELECTION HANDLERS
  ----------------------------- */
  const handleSelectMedia = (mediaItem) => {
    setSelectedMediaIds((prev) => {
      if (prev.includes(mediaItem._id)) {
        return prev.filter((id) => id !== mediaItem._id);
      }
      return [...prev, mediaItem._id];
    });
  };

  const clearSelection = () => {
    setSelectedMediaIds([]);
  };

  const selectAllVisibleMedia = () => {
    const visibleIds = sortedMedia.map((item) => item._id);
    setSelectedMediaIds(visibleIds);
  };

  const handleBulkDelete = () => {
    if (selectedMediaIds.length === 0) return;
    setDeleteType("bulk-media");
    setShowDeleteModal(true);
  };

  /* -----------------------------
      DELETE HANDLERS
  ----------------------------- */
  const handleDeleteMedia = (mediaItem) => {
    setDeleteTarget(mediaItem);
    setDeleteType("media");
    setShowDeleteModal(true);
  };

  const confirmDeleteMedia = async () => {
    if (!deleteTarget) return;

    try {
      setIsDeleting(true);
      await deleteMedia(deleteTarget._id);
      setShowDeleteModal(false);
      setDeleteTarget(null);
      setDeleteType(null);
      showToast("success", "Media deleted successfully.");
    } catch (error) {
      console.error("MEDIA DELETE ERROR:", error);
      showToast("error", error.message || "Failed to delete media.");
    } finally {
      setIsDeleting(false);
    }
  };

  const confirmBulkDelete = async () => {
    if (selectedMediaIds.length === 0) return;

    try {
      setIsDeleting(true);

      const result = await deleteMediaBulk(selectedMediaIds);

      setShowDeleteModal(false);
      setDeleteTarget(null);
      setDeleteType(null);
      setSelectedMediaIds([]);

      showToast(
        "success",
        `${result.deletedCount} media ${
          result.deletedCount === 1 ? "item" : "items"
        } deleted successfully.`
      );
    } catch (error) {
      console.error("BULK MEDIA DELETE ERROR:", error);
      showToast("error", error.message || "Failed to delete media.");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleDeleteFolder = (folder) => {
    setDeleteTarget(folder);
    setDeleteType("folder");
    setShowDeleteModal(true);
  };

  const handleCreateFolder = async () => {
    const name = window.prompt("Folder name");
    if (!name?.trim()) return;

    try {
      await createFolder({ name: name.trim() });
      showToast("success", "Folder created successfully.");
    } catch (err) {
      console.error("CREATE FOLDER ERROR:", err);
      showToast("error", err.message || "Failed to create folder.");
    }
  };

  const confirmDeleteFolder = async () => {
    if (!deleteTarget) return;

    try {
      setIsDeleting(true);
      await deleteFolder(deleteTarget._id);
      setShowDeleteModal(false);
      setDeleteTarget(null);
      setDeleteType(null);
      showToast("success", "Folder deleted successfully.");
    } catch (error) {
      console.error("FOLDER DELETE ERROR:", error);
      showToast("error", error.message || "Failed to delete folder.");
    } finally {
      setIsDeleting(false);
    }
  };

  const hasAnyFilter = Boolean(
    search?.trim() || filter !== "all" || dateFilter !== "all"
  );

  const listLayoutClass =
    view === "grid"
      ? "grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-6"
      : "flex flex-col gap-3";

  return (
    <div className="space-y-6">
      {/* Hidden file input for toolbar upload button */}
      <input
        ref={uploadInputRef}
        type="file"
        hidden
        multiple
        onChange={(e) => {
          const files = Array.from(e.target.files || []);
          handleUpload(files);
          e.target.value = "";
        }}
      />

      {/* PAGE HEADER */}
      <div className="flex justify-between items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.15em] text-neutral-400 mb-1">
            Media
          </p>
          <h1 className="text-[28px] font-extrabold text-black tracking-tight">Media Library</h1>
          <p className="text-[14px] text-neutral-500 mt-1.5">
            Manage images, documents and videos.
          </p>
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            aria-label="Refresh media library"
            onClick={loadLibrary}
            className="border px-4 py-2 rounded-lg hover:bg-gray-100"
          >
            Refresh
          </button>
        </div>
      </div>

      {/* ERROR BANNER */}
      {error && (
        <div className="border border-red-300 bg-red-50 text-red-600 rounded-xl px-5 py-4">
          {error}
        </div>
      )}

      {/* TOOLBAR */}
      <MediaToolbar
        search={search}
        onSearch={handleSearch}
        filter={filter}
        onFilter={setFilter}
        sort={sort}
        onSort={setSort}
        view={view}
        onViewChange={setView}
        onUpload={() => uploadInputRef.current?.click()}
        onNewFolder={handleCreateFolder}
        counts={filterCounts}
        dateFilter={dateFilter}
        onDateFilter={handleDateFilterChange}
        customDate={customDate}
        onCustomDate={setCustomDate}
        totalCount={media.length}
        filteredCount={sortedMedia.length}
        onClearFilters={handleClearFilters}
      />

      {/* BREADCRUMB */}
      <FolderBreadcrumb
        folders={path}
        onNavigate={(folder) => {
          if (!folder) {
            setPath([]);
            setCurrentFolder(null);
            return;
          }

          const index = path.findIndex(
            (f) => (f._id || f.id) === (folder._id || folder.id)
          );

          setPath(path.slice(0, index + 1));
          setCurrentFolder(folder._id || folder.id);
        }}
      />

      {/* UPLOAD */}
      <div className="space-y-3">
        <UploadDropzone onFilesSelected={handleUpload} />
        {uploading && <div className="text-sm text-blue-600">Uploading...</div>}
      </div>

      {/* CONTENT */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-6">
          {Array.from({ length: 12 }).map((_, index) => (
            <div
              key={index}
              className="aspect-square rounded-xl bg-gray-200 animate-pulse"
            />
          ))}
        </div>
      ) : (
        <div className="space-y-10">
          {/* -----------------------------
              FOLDERS
          ----------------------------- */}
          {path.length === 0 && folders.length > 0 && (
            <section>
              <h2 className="text-xl font-semibold mb-5">Folders</h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-4 gap-6">
                {folders.map((folder) => (
                  <FolderCard
                    key={folder._id || folder.id}
                    folder={folder}
                    onOpen={(selectedFolder) => {
                      setPath((prev) => [...prev, selectedFolder]);
                      setCurrentFolder(selectedFolder._id || selectedFolder.id);
                    }}
                    onDelete={() => handleDeleteFolder(folder)}
                  />
                ))}
              </div>
            </section>
          )}

          {/* -----------------------------
              BULK SELECTION TOOLBAR
          ----------------------------- */}
          {selectedMediaIds.length > 0 && (
            <div className="mb-5 flex items-center justify-between rounded-xl border border-gray-200 bg-white px-5 py-4 shadow-sm">
              <div className="flex items-center gap-3">
                <div className="flex h-8 min-w-8 items-center justify-center rounded-full bg-gray-900 px-2 text-sm font-semibold text-white">
                  {selectedMediaIds.length}
                </div>

                <span className="text-sm font-medium text-gray-700">
                  {selectedMediaIds.length === 1
                    ? "item selected"
                    : "items selected"}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={selectAllVisibleMedia}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-100"
                >
                  Select All
                </button>

                <button
                  type="button"
                  onClick={clearSelection}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 transition hover:bg-gray-100"
                >
                  Clear
                </button>

                <button
                  type="button"
                  onClick={handleBulkDelete}
                  className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white transition hover:bg-red-700"
                >
                  Delete
                </button>
              </div>
            </div>
          )}

          {/* -----------------------------
              MEDIA
          ----------------------------- */}
          <section role="tabpanel" aria-label="Filtered media items">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
              <h2 className="text-xl font-semibold">Media</h2>
              {sortedMedia.length > 0 && (
                <span className="text-xs font-medium text-gray-500">
                  {sortedMedia.length} {sortedMedia.length === 1 ? "item" : "items"}
                  {isDateGrouped ? " · Grouped by date" : ""}
                </span>
              )}
            </div>

            {sortedMedia.length === 0 ? (
              hasAnyFilter ? (
                <div className="border-2 border-dashed border-gray-200 rounded-2xl p-14 text-center bg-white">
                  <div className="text-5xl">🔍</div>
                  <h3 className="text-xl font-semibold mt-4 text-gray-900">
                    No matching media found
                  </h3>
                  <p className="text-sm text-gray-500 mt-2">
                    Try switching the filter tab, changing the date range, or clearing your search.
                  </p>
                  <button
                    type="button"
                    onClick={handleClearFilters}
                    className="mt-5 inline-flex items-center rounded-lg bg-black px-4 py-2 text-sm font-medium text-white hover:bg-gray-800 transition-colors"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : (
                <div className="border-2 border-dashed rounded-2xl p-20 text-center">
                  <div className="text-7xl">🖼️</div>
                  <h3 className="text-2xl font-semibold mt-6">
                    No media has been uploaded yet.
                  </h3>
                  <p className="text-gray-500 mt-3">
                    Drag & drop files above or click to upload.
                  </p>
                </div>
              )
            ) : isDateGrouped ? (
              <div className="space-y-8">
                {dateGroups.map((group) => (
                  <div key={group.dateKey} className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-gray-200">
                      <div className="flex items-center gap-2">
                        <Calendar
                          size={16}
                          aria-hidden="true"
                          className="text-gray-500 shrink-0"
                        />
                        <h3 className="text-sm font-semibold text-gray-900">
                          {group.groupLabel}
                        </h3>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
                        <span className="rounded-full bg-gray-100 px-2.5 py-0.5 font-medium text-gray-700 tabular-nums">
                          {group.items.length}{" "}
                          {group.items.length === 1 ? "file" : "files"}
                        </span>
                        {group.imageCount > 0 && (
                          <span className="rounded-full bg-blue-50 border border-blue-100 px-2.5 py-0.5 font-medium text-blue-700 tabular-nums">
                            {group.imageCount}{" "}
                            {group.imageCount === 1 ? "image" : "images"}
                          </span>
                        )}
                        {group.pdfCount > 0 && (
                          <span className="rounded-full bg-red-50 border border-red-100 px-2.5 py-0.5 font-medium text-red-700 tabular-nums">
                            {group.pdfCount}{" "}
                            {group.pdfCount === 1 ? "PDF" : "PDFs"}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className={listLayoutClass}>
                      {group.items.map((item) => (
                        <MediaCard
                          key={item._id}
                          media={item}
                          view={view}
                          selected={selectedMediaIds.includes(item._id)}
                          onSelect={handleSelectMedia}
                          onDelete={() => handleDeleteMedia(item)}
                          onCopyLink={handleCopyLink}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className={listLayoutClass}>
                {sortedMedia.map((item) => (
                  <MediaCard
                    key={item._id}
                    media={item}
                    view={view}
                    selected={selectedMediaIds.includes(item._id)}
                    onSelect={handleSelectMedia}
                    onDelete={() => handleDeleteMedia(item)}
                    onCopyLink={handleCopyLink}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* CONFIRM MODAL */}
      <ConfirmModal
        open={showDeleteModal}
        loading={isDeleting}
        title={
          deleteType === "folder"
            ? "Delete Folder"
            : deleteType === "bulk-media"
              ? "Delete Media Items"
              : "Delete Media"
        }
        message={
          deleteType === "bulk-media"
            ? `Are you sure you want to delete ${selectedMediaIds.length} media ${
                selectedMediaIds.length === 1 ? "item" : "items"
              }? This action cannot be undone.`
            : `Are you sure you want to delete "${
                deleteTarget?.originalName ||
                deleteTarget?.filename ||
                deleteTarget?.name ||
                ""
              }"? This action cannot be undone.`
        }
        confirmText="Delete"
        cancelText="Cancel"
        onCancel={() => {
          if (isDeleting) return;
          setShowDeleteModal(false);
          setDeleteTarget(null);
          setDeleteType(null);
        }}
        onConfirm={
          deleteType === "media"
            ? confirmDeleteMedia
            : deleteType === "bulk-media"
              ? confirmBulkDelete
              : confirmDeleteFolder
        }
      />

      {/* TOAST */}
      <Toast open={toast.open} type={toast.type} message={toast.message} />
    </div>
  );
};

export default MediaLibrary;
