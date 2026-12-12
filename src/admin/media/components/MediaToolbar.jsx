import { useEffect, useRef } from "react";
import {
  Search,
  Upload,
  FolderPlus,
  Grid2X2,
  List,
  Layers,
  Image as ImageIcon,
  FileText,
  Files,
  Video,
  Music,
  Calendar,
  X,
} from "lucide-react";

const FILTER_TABS = [
  { id: "all", label: "All Files", icon: Layers },
  { id: "image", label: "Images", icon: ImageIcon },
  { id: "pdf", label: "PDFs", icon: FileText },
  { id: "document", label: "Documents", icon: Files },
  { id: "video", label: "Videos", icon: Video },
  { id: "audio", label: "Audio", icon: Music },
];

const MediaToolbar = ({
  search,
  onSearch,
  filter = "all",
  onFilter,
  sort = "latest",
  onSort,
  view = "grid",
  onViewChange,
  onUpload,
  onNewFolder,
  counts,
  dateFilter = "all",
  onDateFilter,
  customDate = "",
  onCustomDate,
  totalCount,
  filteredCount,
  onClearFilters,
}) => {
  const tabRefs = useRef([]);

  useEffect(() => {
    const activeIndex = FILTER_TABS.findIndex((tab) => tab.id === filter);
    if (activeIndex >= 0) {
      tabRefs.current[activeIndex]?.scrollIntoView?.({
        block: "nearest",
        inline: "nearest",
      });
    }
  }, [filter]);

  const handleTabKeyDown = (e, index) => {
    let nextIndex = -1;

    if (e.key === "ArrowRight") {
      nextIndex = (index + 1) % FILTER_TABS.length;
    } else if (e.key === "ArrowLeft") {
      nextIndex = (index - 1 + FILTER_TABS.length) % FILTER_TABS.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = FILTER_TABS.length - 1;
    }

    if (nextIndex === -1) return;

    e.preventDefault();
    const nextTab = FILTER_TABS[nextIndex];
    onFilter?.(nextTab.id);
    tabRefs.current[nextIndex]?.focus();
  };

  const hasActiveFilters = Boolean(
    search?.trim() ||
      (filter && filter !== "all") ||
      (dateFilter && dateFilter !== "all")
  );

  return (
    <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3.5">
      {/* Row 1: Search, Date Filter, Sort, View & Actions */}
      <div className="flex flex-wrap items-center gap-3 justify-between">
        {/* Search */}
        <div className="relative flex-1 min-w-[220px]">
          <Search
            size={18}
            aria-hidden="true"
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          />

          <input
            type="text"
            aria-label="Search media"
            placeholder="Search media..."
            value={search}
            onChange={(e) => onSearch?.(e.target.value)}
            className="w-full border border-gray-300 rounded-lg pl-10 pr-9 py-2 text-sm outline-none focus:ring-2 focus:ring-black"
          />

          {search && (
            <button
              type="button"
              onClick={() => onSearch?.("")}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:text-black"
            >
              <X size={15} />
            </button>
          )}
        </div>

        {/* Date Filter (optional) */}
        {onDateFilter && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex items-center">
              <Calendar
                size={15}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 text-gray-400"
              />
              <select
                aria-label="Filter by upload date"
                value={dateFilter}
                onChange={(e) => onDateFilter(e.target.value)}
                className="border border-gray-300 rounded-lg pl-9 pr-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-black"
              >
                <option value="all">All Dates</option>
                <option value="today">Today</option>
                <option value="yesterday">Yesterday</option>
                <option value="7days">Last 7 Days</option>
                <option value="30days">Last 30 Days</option>
                <option value="thisMonth">This Month</option>
                <option value="custom">Specific Date</option>
              </select>
            </div>

            {dateFilter === "custom" && (
              <input
                type="date"
                aria-label="Select specific date"
                value={customDate}
                onChange={(e) => onCustomDate?.(e.target.value)}
                className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-black"
              />
            )}
          </div>
        )}

        {/* Sort */}
        <select
          aria-label="Sort media"
          value={sort}
          onChange={(e) => onSort?.(e.target.value)}
          className="border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white outline-none focus:ring-2 focus:ring-black"
        >
          <option value="latest">Newest First</option>
          <option value="oldest">Oldest First</option>
          <option value="name">Name (A–Z)</option>
          <option value="size">Largest First</option>
        </select>

        {/* View Toggle */}
        <div
          className="flex border border-gray-300 rounded-lg overflow-hidden"
          role="group"
          aria-label="View mode"
        >
          <button
            type="button"
            aria-label="Grid view"
            aria-pressed={view === "grid"}
            onClick={() => onViewChange?.("grid")}
            className={`px-3 py-2 transition-colors ${
              view === "grid"
                ? "bg-black text-white"
                : "bg-white text-gray-700 hover:bg-gray-50"
            }`}
          >
            <Grid2X2 size={18} />
          </button>

          <button
            type="button"
            aria-label="List view"
            aria-pressed={view === "list"}
            onClick={() => onViewChange?.("list")}
            className={`px-3 py-2 transition-colors ${
              view === "list"
                ? "bg-black text-white"
                : "bg-white text-gray-700 hover:bg-gray-50"
            }`}
          >
            <List size={18} />
          </button>
        </div>

        {/* New Folder */}
        <button
          type="button"
          onClick={onNewFolder}
          className="border border-gray-300 rounded-lg px-3.5 py-2 text-sm font-medium flex items-center gap-2 hover:bg-gray-100 transition-colors"
        >
          <FolderPlus size={17} />
          New Folder
        </button>

        {/* Upload */}
        <button
          type="button"
          onClick={onUpload}
          className="bg-black text-white rounded-lg px-3.5 py-2 text-sm font-medium flex items-center gap-2 hover:bg-gray-800 transition-colors"
        >
          <Upload size={17} />
          Upload
        </button>
      </div>

      {/* Row 2: Improved Filter Tabs */}
      <div className="border-t border-gray-100 pt-3 flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter media by type"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full"
        >
          {FILTER_TABS.map((tab, index) => {
            const Icon = tab.icon;
            const isActive = filter === tab.id;
            const count =
              counts && typeof counts[tab.id] === "number"
                ? counts[tab.id]
                : null;

            return (
              <button
                key={tab.id}
                ref={(el) => {
                  tabRefs.current[index] = el;
                }}
                type="button"
                role="tab"
                aria-selected={isActive}
                tabIndex={isActive ? 0 : -1}
                onClick={() => onFilter?.(tab.id)}
                onKeyDown={(e) => handleTabKeyDown(e, index)}
                className={`
                  relative
                  shrink-0
                  inline-flex
                  items-center
                  gap-2
                  rounded-lg
                  border
                  px-3.5
                  py-2
                  text-sm
                  font-medium
                  transition-colors
                  ${
                    isActive
                      ? "bg-gray-100 text-black border-gray-300 after:content-[''] after:absolute after:inset-x-2.5 after:bottom-0 after:border-b-2 after:border-black"
                      : "bg-white text-gray-600 border-transparent hover:bg-gray-50 hover:text-black"
                  }
                `}
              >
                <Icon size={15} aria-hidden="true" />
                <span>{tab.label}</span>
                {count !== null && (
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                      isActive
                        ? "bg-black text-white"
                        : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {(typeof filteredCount === "number" || (hasActiveFilters && onClearFilters)) && (
          <div className="flex items-center gap-3 text-xs text-gray-500 shrink-0 ml-auto">
            {typeof filteredCount === "number" && (
              <span className="tabular-nums">
                {typeof totalCount === "number" && filteredCount !== totalCount
                  ? `Showing ${filteredCount} of ${totalCount}`
                  : `${filteredCount} ${filteredCount === 1 ? "item" : "items"}`}
              </span>
            )}

            {hasActiveFilters && onClearFilters && (
              <button
                type="button"
                onClick={onClearFilters}
                className="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-gray-50 px-2.5 py-1 font-medium text-gray-700 hover:bg-gray-100 hover:text-black transition-colors"
              >
                <X size={12} aria-hidden="true" />
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default MediaToolbar;
