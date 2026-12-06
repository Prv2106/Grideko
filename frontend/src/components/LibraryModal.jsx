import { useCallback, useMemo, useRef, useState } from "react";
import LibraryCard from "./LibraryCard.jsx";
import { FolderOptions, SortSelect } from "./LibraryControls.jsx";
import { IconFolder, IconFolderOpen, IconGlobe, IconLibrary, IconPlus } from "./icons.jsx";
import { formatEuro, sumCardPrices } from "../utils/cards.js";
import { filterLibrary } from "../utils/sort.js";
import { t } from "../i18n/index.js";

/**
 * Library management dialog: folders, multi-select, batch move/delete, uploads.
 * With `pickLabel` set it becomes a picker: a click on a card calls `onPick`
 * (used to fill an empty pocket), and online search is one click away.
 */
export default function LibraryModal({
  library,
  folders,
  folder,
  onFolderChange,
  sort,
  onSortChange,
  pricingActive,
  onPricingChange,
  pickLabel = null,
  onPick,
  onSearchOnline,
  onClose,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  onBatchMove,
  onBatchDelete,
  onUpload,
  onEdit,
  onDelete,
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(() => new Set());
  const fileRef = useRef(null);
  const picking = Boolean(pickLabel);

  const cards = useMemo(() => filterLibrary(library, { folder, query, sort }), [library, folder, query, sort]);
  const folderNames = useMemo(() => new Map(folders.map((item) => [item.id, item.name])), [folders]);
  const counts = useMemo(() => {
    const byFolder = new Map();
    let unfiled = 0;
    for (const card of library) {
      if (card.folderId) byFolder.set(card.folderId, (byFolder.get(card.folderId) ?? 0) + 1);
      else unfiled += 1;
    }
    return { byFolder, unfiled };
  }, [library]);
  const totalValue = useMemo(() => (pricingActive ? sumCardPrices(library) : 0), [library, pricingActive]);
  const filteredValue = useMemo(() => (pricingActive ? sumCardPrices(cards) : 0), [cards, pricingActive]);

  // Stable across renders so memoized cards are not re-rendered by selection of other cards.
  const toggleSelect = useCallback((id) => {
    setSelected((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  async function moveSelected(target) {
    if (await onBatchMove([...selected], target)) setSelected(new Set());
  }

  async function deleteSelected() {
    if (await onBatchDelete([...selected])) setSelected(new Set());
  }

  const folderButton = (value, icon, label) => (
    <button
      type="button"
      className={"library-folder-btn" + (folder === value ? " active" : "")}
      onClick={() => onFolderChange(value)}
    >
      {icon} {label}
    </button>
  );

  return (
    <div className="liquid-glass-backdrop" onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div className="liquid-glass-modal library-modal" role="dialog" aria-modal="true" aria-label={pickLabel ?? t("libraryModal.title")}>
        <div className="liquid-glass-header">
          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
            <IconLibrary />
            <h2>{pickLabel ?? t("libraryModal.title")}</h2>
          </div>
          <button className="liquid-glass-close-btn" onClick={onClose} title={t("common.close")}>&times;</button>
        </div>

        <div className="library-modal-body">
          <aside className="library-modal-folders">
            <div className="library-modal-section">{t("libraryModal.folders")}</div>
            {folderButton("all", <IconFolderOpen />, `${t("library.allCards")} (${library.length})`)}
            {folderButton("none", <IconFolder />, `${t("library.noFolder")} (${counts.unfiled})`)}
            <hr className="library-modal-divider" />
            <div className="library-modal-folder-list">
              {folders.map((item) => (
                <div key={item.id} className={"folder-item-row" + (folder === item.id ? " active" : "")}>
                  <button type="button" className="library-folder-btn" onClick={() => onFolderChange(item.id)}>
                    <IconFolder /> {item.name} ({counts.byFolder.get(item.id) ?? 0})
                  </button>
                  {!picking && (
                    <div className="folder-actions">
                      <button type="button" onClick={() => onRenameFolder(item)} title={t("common.rename")} aria-label={t("libraryModal.renameFolder", { name: item.name })}>✏️</button>
                      <button type="button" onClick={() => onDeleteFolder(item.id)} title={t("libraryModal.deleteFolder")} aria-label={t("card.delete", { name: item.name })}>🗑️</button>
                    </div>
                  )}
                </div>
              ))}
              {folders.length === 0 && <div className="library-modal-hint">{t("libraryModal.noFolders")}</div>}
            </div>

            <div className="library-modal-value">
              <div className="library-modal-value-head">
                <span>{t("price.estimatedValue")}</span>
                <label><input type="radio" name="modalPricingActive" checked={!pricingActive} onChange={() => onPricingChange(false)} /> Off</label>
                <label><input type="radio" name="modalPricingActive" checked={pricingActive} onChange={() => onPricingChange(true)} /> On</label>
              </div>
              <div className="library-modal-value-row">
                <span>{t("libraryModal.libraryTotal")}</span>
                <strong>{pricingActive ? formatEuro(totalValue) : t("price.off")}</strong>
              </div>
              {folder !== "all" && (
                <div className="library-modal-value-row">
                  <span>{t("libraryModal.currentFolder")}</span>
                  <strong className="accent">{pricingActive ? formatEuro(filteredValue) : t("price.off")}</strong>
                </div>
              )}
            </div>

            {!picking && (
              <button type="button" className="library-modal-new-folder" onClick={onCreateFolder}>
                <IconPlus /> {t("libraryModal.newFolder")}
              </button>
            )}
          </aside>

          <section className="library-modal-main">
            <div className="library-modal-toolbar">
              <input
                type="text"
                className="library-modal-search"
                placeholder={t("library.searchPlaceholder")}
                aria-label={t("library.search")}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                autoFocus={picking}
              />
              <SortSelect className="library-modal-select" value={sort} onChange={onSortChange} />

              <div className="library-modal-actions">
                {!picking && selected.size > 0 && (
                  <>
                    <span className="library-modal-hint">{t("libraryModal.selected", { count: selected.size })}</span>
                    <select
                      className="library-modal-select"
                      aria-label={t("libraryModal.moveSelected")}
                      value=""
                      onChange={(event) => { if (event.target.value) moveSelected(event.target.value); }}
                    >
                      <option value="">{t("libraryModal.moveTo")}</option>
                      <FolderOptions folders={folders} allLabel={null} />
                    </select>
                    <button type="button" className="library-modal-btn danger" onClick={deleteSelected}>{t("common.delete")}</button>
                    <button type="button" className="library-modal-btn" onClick={() => setSelected(new Set())}>{t("libraryModal.deselect")}</button>
                  </>
                )}
                {picking && (
                  <button type="button" className="library-modal-btn" onClick={() => onSearchOnline(query)}>
                    <IconGlobe /> {t("search.online")}
                  </button>
                )}
                <button type="button" className="library-modal-btn primary" onClick={() => fileRef.current?.click()}>
                  <IconPlus /> {t("libraryModal.uploadImage")}
                </button>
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
              </div>
            </div>

            <div
              className="modal-card-grid-container"
              onDragOver={(event) => { event.preventDefault(); event.currentTarget.classList.add("dragover"); }}
              onDragLeave={(event) => event.currentTarget.classList.remove("dragover")}
              onDrop={(event) => {
                event.preventDefault();
                event.currentTarget.classList.remove("dragover");
                if (event.dataTransfer.files?.length) onUpload(event.dataTransfer.files);
              }}
            >
              <div className="library-modal-grid">
                {cards.map((card) => (
                  <LibraryCard
                    key={card.id}
                    card={card}
                    pricingActive={pricingActive}
                    folderName={card.folderId ? folderNames.get(card.folderId) : null}
                    selected={!picking && selected.has(card.id)}
                    onPick={picking ? onPick : undefined}
                    onToggleSelect={picking ? undefined : toggleSelect}
                    onEdit={onEdit}
                    onDelete={onDelete}
                  />
                ))}
              </div>
              {cards.length === 0 && (
                <div className="library-modal-empty">
                  <div style={{ fontSize: "24px", marginBottom: "8px" }}>📂</div>
                  <div style={{ fontSize: "13px" }}>{t("libraryModal.empty")}</div>
                  <div style={{ fontSize: "11px", marginTop: "4px" }}>
                    {t(picking ? "libraryModal.emptyPick" : "libraryModal.emptyManage")}
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
