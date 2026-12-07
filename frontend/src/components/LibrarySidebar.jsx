import { memo, useMemo, useRef, useState } from "react";
import LibraryCard from "./LibraryCard.jsx";
import { IconChevL, IconChevR, IconGlobe, IconLibrary, IconSearch, IconUpload } from "./icons.jsx";
import { formatEuro, sumCardPrices } from "../utils/cards.js";
import useGlass from "../hooks/useGlass.js";
import { t } from "../i18n/index.js";
import { filterLibrary } from "../utils/sort.js";
import { FolderOptions, SortSelect } from "./LibraryControls.jsx";

// The paste shortcut as this platform's keyboard writes it.
const PASTE_SHORTCUT = navigator.platform.startsWith("Mac") ? "⌘V" : "Ctrl+V";

/**
 * Right-hand library panel. The search query lives here, not in App, so typing
 * re-renders only this panel (and only the cards whose visibility changes).
 */
function LibrarySidebar({
  library,
  folders,
  folder,
  onFolderChange,
  sort,
  onSortChange,
  pricingActive,
  onTogglePricing,
  collapsed,
  onToggleCollapsed,
  onOpenManage,
  onOpenSearch,
  onUpload,
  onEdit,
  onDelete,
  onDragStart,
}) {
  const [query, setQuery] = useState("");
  const fileRef = useRef(null);
  const glass = useGlass();
  const cards = useMemo(() => filterLibrary(library, { folder, query, sort }), [library, folder, query, sort]);
  const totalValue = useMemo(() => (pricingActive ? sumCardPrices(library) : 0), [library, pricingActive]);
  const filteredValue = useMemo(() => (pricingActive ? sumCardPrices(cards) : 0), [cards, pricingActive]);

  return (
    <div ref={glass} className={"library-panel glass" + (collapsed ? " collapsed" : "")}>
      <div className="library-header">
        <div className="library-header-container">
          <div className="library-title-container">
            <IconLibrary /> <span>{t("library.title")}</span>
          </div>
          <button
            className="sidebar-toggle-btn"
            onClick={onToggleCollapsed}
            title={t(collapsed ? "library.expand" : "library.collapse")}
            aria-label={t(collapsed ? "library.expand" : "library.collapse")}
            aria-expanded={!collapsed}
          >
            {collapsed ? <IconChevL /> : <IconChevR />}
          </button>
        </div>
      </div>
      <div className="library-body">
        {!collapsed && (
          <>
            <div className="library-controls">
              <div className="library-search-wrapper">
                <IconSearch />
                <input
                  type="text"
                  className="library-search-input"
                  placeholder={t("library.searchPlaceholder")}
                  aria-label={t("library.search")}
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
                {query && (
                  <button className="library-search-clear" onClick={() => setQuery("")} title={t("library.clearSearch")}>
                    &times;
                  </button>
                )}
              </div>

              <div className="library-actions-row">
                <button className="library-action-btn library-action-btn-primary" onClick={onOpenManage}>
                  <IconLibrary /> {t("library.manage")}
                </button>
                <button className="library-action-btn" onClick={onOpenSearch} title={t("search.online")}>
                  <IconGlobe /> {t("library.online")}
                </button>
              </div>

              <div className="library-filter-row">
                <select
                  className="library-folder-select"
                  aria-label={t("cardEdit.folder")}
                  value={folder}
                  onChange={(event) => onFolderChange(event.target.value)}
                >
                  <FolderOptions folders={folders} />
                </select>
                <SortSelect className="library-folder-select" value={sort} onChange={onSortChange} />
                <label className="toolbar-switch" title={t(pricingActive ? "price.hide" : "price.show")}>
                  <span>€</span>
                  <input type="checkbox" role="switch" checked={pricingActive} onChange={onTogglePricing} aria-label={t("app.prices")} />
                </label>
              </div>

              {pricingActive && (
                <div className="library-value-summary">
                  <div className="library-value-row">
                    <span>{t("library.total")}</span>
                    <span className="library-value-amount">{formatEuro(totalValue)}</span>
                  </div>
                  {folder !== "all" && (
                    <div className="library-value-row">
                      <span>{t("library.filtered")}</span>
                      <span className="library-value-amount library-value-accent">{formatEuro(filteredValue)}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="library-card-count">
                {t(cards.length === 1 ? "library.cardCountOne" : "library.cardCount", { count: cards.length })}
              </div>
            </div>

            <div
              className="dropzone"
              onClick={() => fileRef.current?.click()}
              onDragOver={(event) => { event.preventDefault(); event.currentTarget.classList.add("active"); }}
              onDragLeave={(event) => event.currentTarget.classList.remove("active")}
              onDrop={(event) => {
                event.preventDefault();
                event.currentTarget.classList.remove("active");
                if (event.dataTransfer.files?.length) onUpload(event.dataTransfer.files);
              }}
              style={{ margin: "0 0 10px 0" }}
            >
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                hidden
                onChange={(event) => {
                  if (event.target.files?.length) onUpload(event.target.files);
                  event.target.value = "";
                }}
              />
              <IconUpload />
              <div className="dropzone-label">{t("library.dropLabel")}</div>
              <div className="dropzone-sub">{t("library.dropSub", { shortcut: PASTE_SHORTCUT })}</div>
            </div>
          </>
        )}

        <div className="card-grid">
          {cards.map((card) => (
            <LibraryCard
              key={card.id}
              card={card}
              pricingActive={pricingActive}
              onDragStart={onDragStart}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          ))}
        </div>
        {cards.length === 0 && (
          <div className="empty" style={{ padding: "24px 8px" }}>
            <div className="empty-desc">
              {query.trim()
                ? t("library.noResults")
                : t("library.emptyView")}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default memo(LibrarySidebar);
