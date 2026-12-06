import { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } from "react";
import { api } from "./api/client.js";
import PagePanel from "./components/PagePanel.jsx";
import CreateModal from "./components/CreateModal.jsx";
import PocketModal from "./components/PocketModal.jsx";
import SearchModal from "./components/modals/SearchModal.jsx";
import AboutModal from "./components/modals/AboutModal.jsx";
import EditCardModal from "./components/modals/EditCardModal.jsx";
import LibrarySidebar from "./components/LibrarySidebar.jsx";
import LibraryModal from "./components/LibraryModal.jsx";
import Shelf from "./components/Shelf.jsx";
import SettingsModal from "./components/SettingsModal.jsx";
import BinderList from "./components/BinderList.jsx";
import { useStoredFlag } from "./hooks/useStoredFlag.js";
import { useEvent } from "./hooks/useEvent.js";
import { COLOR_PRESETS, POCKET_COLOR_PRESETS } from "./data/color-presets.js";
import { afterNextPaint, decodeImages, pageThumbUrls } from "./utils/preload.js";
import { cardSearchUrl, formatEuro, isOnlineCard, isValidHttpUrl, onlineKey, sumCardPrices } from "./utils/cards.js";
import {
  IconChevL,
  IconChevR,
  IconDownload,
  IconPalette,
  IconPlus,
  IconRefresh,
  IconSettings,
  IconShare,
  IconShelf,
  IconUndo,
  IconUpload,
  IconZoom,
} from "./components/icons.jsx";
import { parseSlotInfo } from "./utils/slots.js";
import { buildBinderPdf } from "./utils/pdf.js";
import { uploadFolderId } from "./utils/sort.js";
import { downloadBlob } from "./utils/download.js";
import { fitZoom } from "./utils/zoom.js";
import { getLanguage, t } from "./i18n/index.js";

// Folder that receives images pasted from the clipboard.


// ===== Main App =====
export default function App() {
  const [binders, setBindersState] = useState([]);
  const [library, setLibrary] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [shelfOnStart, setShelfOnStart] = useStoredFlag("grideko.shelfOnStart", true);
  const [animations, setAnimations] = useStoredFlag("grideko.animations", true);
  const [showShelf, setShowShelf] = useState(shelfOnStart);
  const [pageIdx, setPageIdx] = useState(0);
  const [flipState, setFlipState] = useState({
    isFlipping: false,
    running: false,
    direction: null,
    oldLeftPage: null,
    oldRightPage: null,
    newLeftPage: null,
    newRightPage: null,
  });
  const [showModal, setShowModal] = useState(false);
  // Shelf that receives the binder being created; null means the first shelf.
  const [newBinderShelfId, setNewBinderShelfId] = useState(null);
  const [shelves, setShelves] = useState([]);
  const [showSettings, setShowSettings] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [pdfState, setPdfState] = useState({
    isGenerating: false,
    progress: 0,
    total: 0,
  });
  const [loading, setLoading] = useState(true);
  const [zoom, setZoom] = useState(1.0);
  const [activePopover, setActivePopover] = useState(null); // 'zoom' | 'color' | null
  const [selectedPocket, setSelectedPocket] = useState(null);
  // Both side panels start minimized so the open binder gets the whole window.
  const [showLeftSidebar, setShowLeftSidebar] = useState(false);
  const [showRightSidebar, setShowRightSidebar] = useState(false);
  const [recentlyDeleted, setRecentlyDeleted] = useState([]);
  const [deletedPagesStack, setDeletedPagesStack] = useState([]);
  const [theme, setTheme] = useState(() => localStorage.getItem("theme") || "system");
  const [systemDark, setSystemDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  const resolvedTheme = theme === "system" ? (systemDark ? "dark" : "light") : theme;
  const [pricingActive, setPricingActive] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [librarySort, setLibrarySort] = useState("recent");
  const [folders, setFolders] = useState([]);
  const [showLibraryModal, setShowLibraryModal] = useState(false);
  const [selectedSidebarFolder, setSelectedSidebarFolder] = useState("all");
  const [selectedModalFolder, setSelectedModalFolder] = useState("all");
  // Empty pocket being filled from the library picker: { pageId, pageNum, slotIdx }.
  const [pickTarget, setPickTarget] = useState(null);
  const [editingCard, setEditingCard] = useState(null);
  const [editingCardForm, setEditingCardForm] = useState({ name: "", language: "-", cardUrl: "", lowPrice: null, condition: "-", description: "", folderId: null, imagePath: "" });
  const [isSavingCard, setIsSavingCard] = useState(false);
  const [dragOverDetail, setDragOverDetail] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchGame, setSearchGame] = useState("pokemon");
  const [searchLanguage, setSearchLanguage] = useState(getLanguage);
  const [refreshingPrices, setRefreshingPrices] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [downloadingIds, setDownloadingIds] = useState(new Set());
  const [exporting, setExporting] = useState(false);
  const [loadError, setLoadError] = useState(null);

  // Selective Export/Import & Undo Banner states
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportType, setExportType] = useState("all"); // "all" | "selected"
  const [selectedExportBinders, setSelectedExportBinders] = useState(new Set());

  const [showImportPreviewModal, setShowImportPreviewModal] = useState(false);
  const [importPreviewData, setImportPreviewData] = useState(null);
  const [importType, setImportType] = useState("all"); // "all" | "selected"
  const [selectedImportBinders, setSelectedImportBinders] = useState(new Set());

  const [showUndoBanner, setShowUndoBanner] = useState(false);
  const [undoDetails, setUndoDetails] = useState(null);

  const addedCardIds = useMemo(
    () => new Set(library.filter((card) => card.externalId).map(onlineKey)),
    [library]
  );
  const libraryById = useMemo(() => new Map(library.map((card) => [card.id, card])), [library]);




  const detailFileRef = useRef(null);
  const bindersRef = useRef([]);
  const toastCounterRef = useRef(0);
  const glowRef = useRef(null);
  const workspaceBodyRef = useRef(null);
  const slotsSaveChain = useRef(Promise.resolve());

  // Keeps refs and state aligned so rapid slot edits never read stale binders.
  const setBinders = useCallback((valueOrUpdater) => {
    const next = typeof valueOrUpdater === "function"
      ? valueOrUpdater(bindersRef.current)
      : valueOrUpdater;
    bindersRef.current = next;
    setBindersState(next);
  }, []);

  // Merges server responses into local state instead of refetching /api/state.
  // New cards go first, matching the server's newest-first order.
  const upsertCards = useCallback((cards) => {
    const list = Array.isArray(cards) ? cards : [cards];
    setLibrary((previous) => {
      const byId = new Map(list.map((card) => [card.id, card]));
      const known = new Set(previous.map((card) => card.id));
      return [...list.filter((card) => !known.has(card.id)), ...previous.map((card) => byId.get(card.id) ?? card)];
    });
  }, []);

  const reload = useCallback(async (selectId) => {
    try {
      const data = await api.getState();
      setBinders(data.binders ?? []);
      setLibrary(data.library ?? []);
      setRecentlyDeleted(data.recentlyDeleted ?? []);
      setFolders(data.folders ?? []);
      setShelves(data.shelves);
      setLoadError(null);
      if (selectId) {
        setActiveId(selectId);
      } else {
        setActiveId((previous) =>
          data.binders.some((binder) => binder.id === previous)
            ? previous
            : data.binders[0]?.id ?? null
        );
      }
    } catch (error) {
      console.error("Failed to load state", error);
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }, [setBinders]);

  useEffect(() => {
    reload();
  }, [reload]);

  // Toast notifications
  // Errors stay until dismissed; toasts with an action (e.g. "Annulla") last longer.
  const pushToast = useCallback((message, type = "info", action = null) => {
    toastCounterRef.current += 1;
    const id = toastCounterRef.current;
    setToasts((previous) => [...previous, { id, message, type, action }]);
    if (type === "error") return;
    setTimeout(() => {
      setToasts((previous) => previous.filter((toast) => toast.id !== id));
    }, action ? 6000 : 3200);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((toast) => toast.id !== id));
  }, []);

  // Promise-based confirm dialog (replaces native confirm())
  const [confirmDialog, setConfirmDialog] = useState(null);
  const confirmAction = useCallback((message, confirmLabel = t("common.confirm")) => {
    return new Promise((resolve) => {
      setConfirmDialog({ message, confirmLabel, resolve });
    });
  }, []);

  // Promise-based prompt dialog (replaces native prompt())
  const [promptDialog, setPromptDialog] = useState(null);
  const promptText = useCallback((title, initialValue = "", placeholder = "") => {
    return new Promise((resolve) => {
      setPromptDialog({ title, initialValue, placeholder, resolve });
    });
  }, []);

  // Keyboard shortcuts are attached once; the ref always exposes fresh state.
  const keyboardActionsRef = useRef({});
  keyboardActionsRef.current = {
    handleNextPage,
    handlePrevPage,
    showShelf,
    anyModalOpen: Boolean(
      showSearchModal || showLibraryModal || pickTarget || selectedPocket || editingCard || showModal ||
      showAbout || showExportModal || showImportPreviewModal || showSettings
    ),
    confirmDialog,
    promptDialog,
    setConfirmDialog,
    setPromptDialog,
    setShowSearchModal,
    setSelectedPocket,
    setPickTarget,
    setShowLibraryModal,
    setShowAbout,
    setEditingCard,
    setShowModal,
    setShowExportModal,
    setShowImportPreviewModal,
    setShowSettings,
    setActivePopover,
  };
  useEffect(() => {
    function handleKeyDown(event) {
      const actions = keyboardActionsRef.current;
      const target = event.target;
      const isTyping = target && (
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable
      );
      if (event.key === "Escape") {
        if (actions.confirmDialog) {
          actions.confirmDialog.resolve(false);
          actions.setConfirmDialog(null);
          return;
        }
        if (actions.promptDialog) {
          actions.promptDialog.resolve(null);
          actions.setPromptDialog(null);
          return;
        }
        actions.setShowSearchModal(false);
        actions.setSelectedPocket(null);
        actions.setPickTarget(null);
        actions.setShowLibraryModal(false);
        actions.setShowAbout(false);
        actions.setEditingCard(null);
        actions.setShowModal(false);
        actions.setShowExportModal(false);
        actions.setShowImportPreviewModal(false);
        actions.setShowSettings(false);
        actions.setActivePopover(null);
      }
      // Page flips only when no dialog is open: arrows inside dialogs belong to the dialog.
      if (isTyping || actions.showShelf || actions.anyModalOpen || actions.confirmDialog || actions.promptDialog) return;
      if (event.key === "ArrowLeft") actions.handlePrevPage();
      else if (event.key === "ArrowRight") actions.handleNextPage();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Click-outside popover handler
  useEffect(() => {
    function handleClickOutside(e) {
      if (activePopover) {
        const isPopoverClick = e.target.closest(".header-popover-wrapper");
        if (!isPopoverClick) {
          setActivePopover(null);
        }
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [activePopover]);

  useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (event) => setSystemDark(event.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    document.body.classList.toggle("light", resolvedTheme === "light");
  }, [resolvedTheme]);

  // Mouse movement is throttled to one animation frame to avoid style thrashing.
  useEffect(() => {
    let frame = 0;
    let pointerX = 0;
    let pointerY = 0;
    function handleMouseMove(event) {
      pointerX = event.clientX;
      pointerY = event.clientY;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        // Scoped to the glow element: setting it on <html> restyled the whole document.
        glowRef.current?.style.setProperty("--mouse-x", `${pointerX}px`);
        glowRef.current?.style.setProperty("--mouse-y", `${pointerY}px`);
        frame = 0;
      });
    }
    window.addEventListener("mousemove", handleMouseMove);
    return () => {
      window.removeEventListener("mousemove", handleMouseMove);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  // Global paste handler
  const clippingsFolderId = useEvent(async () => {
    const existing = folders.find((folder) => folder.name.toLowerCase() === t("folder.clippings").toLowerCase());
    if (existing) return existing.id;
    const created = await api.createFolder(t("folder.clippings"));
    setFolders((previous) => [...previous, created]);
    return created.id;
  });

  useEffect(() => {
    async function onPaste(e) {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith("image/")) {
          e.preventDefault();
          const file = items[i].getAsFile();

          if (editingCard) {
            setIsSavingCard(true);
            try {
              const updatedCard = await api.updateCardImage(editingCard.id, file);
              setEditingCardForm(prev => ({ ...prev, imagePath: updatedCard.imagePath }));
              upsertCards(updatedCard);
            } catch (err) {
              console.error(err);
              pushToast(t("err.pasteImage"), "error");
            } finally {
              setIsSavingCard(false);
            }
            break;
          }

          // Pasted images carry no link: they are filed in the clippings folder.
          try {
            const named = new File([file], t("app.pastedCard") + (file.name.match(/\.\w+$/)?.[0] ?? ".png"), { type: file.type });
            upsertCards(await api.uploadFile(named, await clippingsFolderId()));
          } catch (error) {
            pushToast(t("err.saveImage", { message: error.message }), "error");
          }
          break;
        }
      }
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [upsertCards, clippingsFolderId, editingCard, pushToast]);

  const handleSearchOnline = async ({ set = "", number = "" } = {}, overrideQuery) => {
    const query = (overrideQuery ?? searchQuery).trim();
    if (!query && !set) return;
    setSearchLoading(true);
    setSearchError("");
    setSearchResults([]);
    try {
      const payload = await api.searchCards({ game: searchGame, q: query, set, number, lang: searchLanguage });
      setSearchResults(payload.data);
      if (payload.data.length === 0) {
        setSearchError(payload.withoutImage > 0
          ? t("search.withoutImage", { count: payload.withoutImage })
          : t("search.noResults"));
      }
    } catch (error) {
      console.error(error);
      setSearchError(error.message);
    } finally {
      setSearchLoading(false);
    }
  };

  const handleDownloadOnlineCard = async (onlineCard) => {
    const cardId = onlineCard.id;
    if (downloadingIds.has(cardId)) return;
    
    setDownloadingIds(prev => {
      const next = new Set(prev);
      next.add(cardId);
      return next;
    });
    
    try {
      const created = await api.addOnlineCard({
        game: onlineCard.game,
        externalId: onlineCard.externalId,
        language: onlineCard.language,
        imageUrl: onlineCard.imageUrl,
        name: onlineCard.name,
        cardUrl: cardSearchUrl(onlineCard),
        folderId: resolveUploadFolder(),
      });
      upsertCards(created);
      if (pickTarget) placeInPocket(created);
    } catch (err) {
      console.error(err);
      pushToast(t("err.addCard", { message: err.message }), "error");
    } finally {
      setDownloadingIds(prev => {
        const next = new Set(prev);
        next.delete(cardId);
        return next;
      });
    }
  };

  const closeSearch = () => setShowSearchModal(false);

  function openPickerSearch(query) {
    const name = query.trim();
    setSearchQuery(name);
    setShowSearchModal(true);
    if (name) handleSearchOnline({}, name);
  }

  // Fills the pocket chosen in the picker and closes picker and search.
  function placeInPocket(card) {
    const target = pickTarget;
    handleUpdateSlots(target.pageId, (slots) => ({ ...slots, [target.slotIdx]: card.id }));
    setPickTarget(null);
    setShowSearchModal(false);
    pushToast(t("app.placed", { name: card.name, page: target.pageNum }), "success");
  }

  const binder = binders.find((b) => b.id === activeId) || null;
  const pages = binder?.pages || [];

  const handleRefreshPrices = async () => {
    if (!binder) return;
    setRefreshingPrices(true);
    try {
      const result = await api.refreshPrices(binder.id);
      await reload();
      setPricingActive(true);
      const parts = [t("prices.updated", { count: result.updated })];
      if (result.missing > 0) parts.push(t("prices.missing", { count: result.missing }));
      if (result.unlinked > 0) parts.push(t("prices.manual", { count: result.unlinked }));
      pushToast(parts.join(", ") + ".", result.updated > 0 ? "success" : "warning");
    } catch (error) {
      pushToast(t("err.refreshPrices", { message: error.message }), "error");
    } finally {
      setRefreshingPrices(false);
    }
  };

  // Double-page spread: starts with Page 1 on the right, subsequent spreads side-by-side, ends with last page on the left
  // pageIdx represents the active spread index S (0, 1, 2...)
  const leftIdx = 2 * pageIdx - 1;
  const leftPage = leftIdx >= 0 ? pages[leftIdx] : null;
  const rightPage = pages[2 * pageIdx] || null;
  const totalSpreads = pages.length > 0 ? Math.floor(pages.length / 2) + 1 : 0;

  // Background page selection during page flip animation
  const bgLeftPage = flipState.isFlipping
    ? (flipState.direction === 'next' ? flipState.oldLeftPage : flipState.newLeftPage)
    : leftPage;

  const bgRightPage = flipState.isFlipping
    ? (flipState.direction === 'next' ? flipState.newRightPage : flipState.oldRightPage)
    : rightPage;

  // Two-phase page turn: mount the turning page paused, decode the incoming
  // thumbnails and let the browser paint, then run the CSS animation. Mounting,
  // rasterizing and decoding on the animation's first frame is what made it stutter.
  async function flipPage(direction) {
    const nextIdx = pageIdx + (direction === "next" ? 1 : -1);
    if (nextIdx < 0 || nextIdx >= totalSpreads || flipState.isFlipping) return;
    if (!animations) {
      setPageIdx(nextIdx);
      return;
    }
    const newLeftIdx = 2 * nextIdx - 1;
    const turn = {
      isFlipping: true,
      running: false,
      direction,
      oldLeftPage: leftPage,
      oldRightPage: rightPage,
      newLeftPage: newLeftIdx >= 0 ? pages[newLeftIdx] : null,
      newRightPage: pages[2 * nextIdx] || null,
    };
    setFlipState(turn);
    setPageIdx(nextIdx);
    await decodeImages(pageThumbUrls([turn.newLeftPage, turn.newRightPage], libraryById), 150);
    await afterNextPaint();
    setFlipState((previous) => (previous === turn ? { ...turn, running: true } : previous));
  }

  function handleFlipEnd(event) {
    // Ignore the shine animation bubbling up from the page sides.
    if (event.target === event.currentTarget) setFlipState((previous) => ({ ...previous, isFlipping: false, running: false }));
  }

  function handleNextPage() { flipPage("next"); }
  function handlePrevPage() { flipPage("prev"); }

  // Warm the decoded-image cache for the neighbouring spreads while idle.
  useEffect(() => {
    if (!binder || flipState.isFlipping) return;
    const neighbours = [2 * pageIdx - 3, 2 * pageIdx - 2, 2 * pageIdx + 1, 2 * pageIdx + 2].map((index) => pages[index]);
    const handle = requestIdleCallback(() => decodeImages(pageThumbUrls(neighbours, libraryById), 2000));
    return () => cancelIdleCallback(handle);
  }, [binder, pages, pageIdx, libraryById, flipState.isFlipping]);

  const renderPageOrPlaceholder = (page, isRightPlaceholder = false) => {
    if (page) {
      return (
        <PagePanel
          binder={binder}
          page={page}
          libraryById={libraryById}
          onUpdateSlots={stable.updateSlots}
          onUpdateSlotsBatch={stable.updateSlotsBatch}
          onDeletePage={stable.deletePage}
          onDragStart={stable.pocketDragStart}
          showDelete={pages.length > 1 && !pdfState.isGenerating}
          onPocketClick={stable.pocketClick}
          onPocketDoubleClick={stable.editCard}
          onRemoveCard={stable.removeCard}
          pricingActive={pricingActive}
        />
      );
    } else {
      if (isRightPlaceholder) {
        return (
          <div className="page-placeholder inside-cover">
            {!pdfState.isGenerating && (
              <button className="btn" onClick={handleAddPage}>
                <IconPlus /> {t("app.newPage")}
              </button>
            )}
          </div>
        );
      } else {
        return <div className="page-placeholder inside-cover" />;
      }
    }
  };

  const handleSharePdf = async () => {
    if (!binder || pages.length === 0 || pdfState.isGenerating) return;

    const totalPages = pages.length;

    setPdfState({
      isGenerating: true,
      progress: 0,
      total: totalPages,
    });

    try {
      const doc = await buildBinderPdf({
        binder, pages, libraryById, theme: resolvedTheme, pricingActive,
        onProgress: (progress) => setPdfState((prev) => ({ ...prev, progress })),
      });
      const safeName = (binder.name || "album").replace(/[^a-z0-9_-]+/gi, "_");
      doc.save(`${safeName}-Grideko.pdf`);
    } catch (err) {
      console.error("PDF generation failed:", err);
      pushToast(t("err.pdf", { message: err.message }), "error");
    } finally {
      setPdfState({
        isGenerating: false,
        progress: 0,
        total: 0,
      });
    }
  };

  // --- Handlers ---
  function openCreateBinder(shelfId = null) {
    setNewBinderShelfId(shelfId);
    setShowModal(true);
  }

  async function handleCreateBinder(name, rows, cols, color, pocketColor) {
    try {
      const created = await api.createBinder(name, rows, cols, color, pocketColor, newBinderShelfId);
      openBinder(created.id);
      await reload(created.id);
      setShowModal(false);
    } catch (error) {
      pushToast(t("err.createBinder", { message: error.message }), "error");
    }
  }

  async function handleUpdateBinderColor(update) {
    try {
      const updated = await update;
      setBinders((previous) => previous.map((item) => (item.id === updated.id ? updated : item)));
    } catch (error) {
      pushToast(t("err.color", { message: error.message }), "error");
    }
  }

  async function handleDeleteBinder(id) {
    const target = bindersRef.current.find((item) => item.id === id);
    const confirmed = await confirmAction(t("confirm.deleteBinder", { name: target?.name || "" }), t("common.delete"));
    if (!confirmed) return;
    try {
      await api.deleteBinder(id);
      if (activeId === id) {
        setActiveId(null);
        setPageIdx(0);
      }
      await reload();
      pushToast(t("toast.binderDeleted"), "success");
    } catch (error) {
      pushToast(t("err.deleteBinder", { message: error.message }), "error");
    }
  }

  async function handleRenameBinder(binder) {
    const name = await promptText(t("prompt.renameBinder"), binder.name, t("prompt.newName"));
    if (!name || !name.trim() || name.trim() === binder.name) return;
    try {
      const updated = await api.renameBinder(binder.id, name.trim());
      setBinders((previous) => previous.map((item) => (item.id === binder.id ? updated : item)));
      pushToast(t("toast.binderRenamed"), "success");
    } catch (error) {
      pushToast(t("err.renameBinder", { message: error.message }), "error");
    }
  }

  async function handleDuplicateBinder(binder) {
    try {
      const duplicate = await api.duplicateBinder(binder.id);
      setBinders((previous) => [...previous, duplicate]);
      setActiveId(duplicate.id);
      setPageIdx(0);
      pushToast(t("toast.binderDuplicated"), "success");
    } catch (error) {
      pushToast(t("err.duplicateBinder", { message: error.message }), "error");
    }
  }

  async function handleAddShelf() {
    const name = (await promptText(t("prompt.newShelf"), "", t("prompt.shelfPlaceholder")))?.trim();
    if (!name) return;
    try {
      const created = await api.createShelf(name);
      setShelves((previous) => [...previous, created]);
    } catch (error) {
      pushToast(t("err.createShelf", { message: error.message }), "error");
    }
  }

  async function handleRenameShelf(shelf) {
    const name = (await promptText(t("prompt.renameShelf"), shelf.name, t("prompt.newName")))?.trim();
    if (!name || name === shelf.name) return;
    try {
      const renamed = await api.renameShelf(shelf.id, name);
      setShelves((previous) => previous.map((item) => (item.id === renamed.id ? renamed : item)));
    } catch (error) {
      pushToast(t("err.renameShelf", { message: error.message }), "error");
    }
  }

  async function handleDeleteShelf(shelf) {
    const confirmed = await confirmAction(t("confirm.deleteShelf", { name: shelf.name }), t("common.delete"));
    if (!confirmed) return;
    try {
      const result = await api.deleteShelf(shelf.id);
      setShelves(result.shelves);
      setBinders(result.binders);
    } catch (error) {
      pushToast(t("err.deleteShelf", { message: error.message }), "error");
    }
  }

  async function handleMoveBinder(binderId, shelfId) {
    try {
      const moved = await api.moveBinderToShelf(binderId, shelfId);
      setBinders((previous) => previous.map((item) => (item.id === moved.id ? moved : item)));
    } catch (error) {
      pushToast(t("err.moveBinder", { message: error.message }), "error");
    }
  }

  async function handleRestoreBinder(id) {
    try {
      const restored = await api.restoreBinder(id);
      setRecentlyDeleted((previous) => previous.filter((item) => item.id !== id));
      setBinders((previous) => [...previous, restored]);
      setActiveId(restored.id);
      setPageIdx(0);
    } catch (error) {
      pushToast(t("err.restoreBinder", { message: error.message }), "error");
    }
  }

  async function handlePermanentlyDeleteBinder(id) {
    try {
      await api.permanentlyDeleteBinder(id);
      await reload();
    } catch (error) {
      pushToast(t("err.deleteForever", { message: error.message }), "error");
    }
  }

  function handleExportBackup() {
    setSelectedExportBinders(new Set(binders.map((item) => item.id)));
    setExportType("all");
    setShowExportModal(true);
  }

  async function executeExportBackup() {
    if (exporting) return;
    setExporting(true);
    try {
      if (exportType === "selected" && selectedExportBinders.size === 0) {
        pushToast(t("export.noneSelected"), "error");
        return;
      }
      const blob = await api.exportBackup(
        exportType === "selected" ? [...selectedExportBinders] : null
      );
      downloadBlob(blob, `tcg_binder_backup_${new Date().toISOString().slice(0, 10)}.zip`);
      setShowExportModal(false);
    } catch (error) {
      pushToast(t("err.exportBackup", { message: error.message }), "error");
    } finally {
      setExporting(false);
    }
  }

  async function handleImportBackup(event) {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      const result = await api.previewBackup(file);
      setImportPreviewData(result);
      setSelectedImportBinders(new Set((result.binders ?? []).map((binder) => binder.id)));
      setImportType("all");
      setShowImportPreviewModal(true);
    } catch (error) {
      pushToast(t("err.readBackup", { message: error.message }), "error");
    }
  }

  async function executeImportBackup() {
    try {
      if (!importPreviewData?.importToken) {
        pushToast(t("import.invalidPreview"), "error");
        return;
      }
      const payload = {
        importToken: importPreviewData.importToken,
        importType,
        binderIds: importType === "selected" ? [...selectedImportBinders] : [],
      };
      const result = await api.importBackup(payload);
      setShowImportPreviewModal(false);
      setUndoDetails({
        addedBindersCount: result.addedBindersCount,
        addedCardsCount: result.addedCardsCount,
      });
      setShowUndoBanner(true);
      await reload();
    } catch (error) {
      pushToast(t("err.importBackup", { message: error.message }), "error");
    }
  }

  async function handleUndoImport() {
    try {
      await api.undoImport();
      pushToast(t("import.undone"), "success");
      setShowUndoBanner(false);
      setUndoDetails(null);
      await reload();
    } catch (error) {
      pushToast(t("err.undoImport", { message: error.message }), "error");
    }
  }

  async function handleDismissUndo() {
    try {
      await api.clearUndo();
    } catch (error) {
      pushToast(t("err.dismissUndo", { message: error.message }), "error");
    }
    setShowUndoBanner(false);
    setUndoDetails(null);
  }

  function changeTheme(next) {
    setTheme(next);
    localStorage.setItem("theme", next);
  }

  // Opening a binder (or coming back from the shelf) fits it to the window; manual zoom changes stick until then.
  const openBinderId = showShelf ? null : activeId;
  const openBinderCols = bindersRef.current.find((item) => item.id === openBinderId)?.cols;
  const openBinderRows = bindersRef.current.find((item) => item.id === openBinderId)?.rows;
  useLayoutEffect(() => {
    const body = workspaceBodyRef.current;
    if (!body) return; // No binder view on screen.
    setZoom(fitZoom(openBinderCols, openBinderRows, body.clientWidth, body.clientHeight));
  }, [openBinderId, openBinderCols, openBinderRows]);

  function openBinder(id) {
    setActiveId(id);
    setPageIdx(0);
    setShowShelf(false);
  }

  // Decodes the first spread while the shelf animation plays.
  function prepareBinder(target) {
    decodeImages(pageThumbUrls(target.pages.slice(0, 1), libraryById), 1500);
  }

  async function handleAddPage() {
    if (!binder) return;
    try {
      const updated = await api.addPage(binder.id);
      setBinders((previous) => previous.map((item) => (item.id === binder.id ? updated : item)));
      setPageIdx(Math.floor(updated.pages.length / 2));
    } catch (error) {
      pushToast(t("err.addPage", { message: error.message }), "error");
    }
  }

  async function handleDeletePage(pageId) {
    const currentBinder = bindersRef.current.find((item) => item.id === binder?.id);
    if (!currentBinder) return;
    const pageToDelete = currentBinder.pages.find((page) => page.id === pageId);
    if (!pageToDelete) return;

    const hasCards = Object.values(pageToDelete.slots).some((value) => parseSlotInfo(value)?.cardId);
    if (hasCards) {
      const confirmed = await confirmAction(t("confirm.deletePage"), t("common.delete"));
      if (!confirmed) return;
    }
    const originalIndex = currentBinder.pages.findIndex((page) => page.id === pageId);
    try {
      const updated = await api.deletePage(currentBinder.id, pageId);
      setDeletedPagesStack((previous) => [
        ...previous,
        { binderId: currentBinder.id, page: pageToDelete, originalIndex },
      ]);
      setBinders((previous) => previous.map((item) => (item.id === currentBinder.id ? updated : item)));
      setPageIdx(0);
    } catch (error) {
      pushToast(t("err.deletePage", { message: error.message }), "error");
    }
  }

  async function handleUndoDeletePage() {
    const activeBinder = bindersRef.current.find((item) => item.id === binder?.id);
    if (deletedPagesStack.length === 0 || !activeBinder) return;
    const indexToRestore = deletedPagesStack.map((item) => item.binderId).lastIndexOf(activeBinder.id);
    if (indexToRestore === -1) return;
    const entry = deletedPagesStack[indexToRestore];
    try {
      const updated = await api.restorePage(activeBinder.id, entry.page, entry.originalIndex);
      setBinders((previous) => previous.map((item) => (item.id === activeBinder.id ? updated : item)));
      setDeletedPagesStack((previous) => previous.filter((_, index) => index !== indexToRestore));
      setPageIdx(Math.floor(entry.originalIndex / 2));
    } catch (error) {
      pushToast(t("err.restorePage", { message: error.message }), "error");
    }
  }

  async function handleUpdateSlots(pageId, slotsOrUpdater) {
    const activeBinder = bindersRef.current.find((item) => item.id === binder?.id);
    if (!activeBinder) return;
    const page = activeBinder.pages.find((item) => item.id === pageId);
    if (!page) return;
    const finalSlots = typeof slotsOrUpdater === "function"
      ? slotsOrUpdater(page.slots || {})
      : slotsOrUpdater;
    if (!finalSlots) return;

    setBinders((previous) => previous.map((item) => {
      if (item.id !== activeBinder.id) return item;
      return {
        ...item,
        pages: item.pages.map((candidate) =>
          candidate.id === pageId ? { ...candidate, slots: finalSlots } : candidate
        ),
      };
    }));

    slotsSaveChain.current = slotsSaveChain.current
      .then(() => api.updateSlots(activeBinder.id, pageId, finalSlots))
      .catch((error) => {
        pushToast(t("err.saveSlots", { message: error.message }), "error");
        return reload();
      });
  }

  async function handleUpdateSlotsBatch(updatesOrUpdater) {
    const activeBinder = bindersRef.current.find((item) => item.id === binder?.id);
    if (!activeBinder) return;
    const updates = typeof updatesOrUpdater === "function"
      ? updatesOrUpdater(bindersRef.current)
      : updatesOrUpdater;
    if (!updates || updates.length === 0) return;

    setBinders((previous) => previous.map((item) => {
      if (item.id !== activeBinder.id) return item;
      return {
        ...item,
        pages: item.pages.map((page) => {
          const update = updates.find((candidate) => candidate.pageId === page.id);
          return update ? { ...page, slots: update.slots } : page;
        }),
      };
    }));

    slotsSaveChain.current = slotsSaveChain.current
      .then(() => api.updateSlotsBatch(activeBinder.id, updates))
      .catch((error) => {
        pushToast(t("err.savePages", { message: error.message }), "error");
        return reload();
      });
  }

  // Removing from a pocket is instant but undoable for a few seconds.
  function handleRemoveCard(pageId, slotIndex) {
    const page = bindersRef.current.find((item) => item.id === binder?.id)?.pages.find((item) => item.id === pageId);
    const removed = page?.slots[slotIndex];
    if (!removed) return;
    handleUpdateSlots(pageId, (slots) => {
      const next = { ...slots };
      delete next[slotIndex];
      return next;
    });
    const card = libraryById.get(parseSlotInfo(removed)?.cardId);
    pushToast(t("toast.removedFromPocket", { name: card?.name ?? t("app.card") }), "info", {
      label: t("common.undo"),
      run: () => handleUpdateSlots(pageId, (slots) => (slots[slotIndex] ? null : { ...slots, [slotIndex]: removed })),
    });
  }

  const handleCreateFolderPrompt = async () => {
    const name = await promptText(t("libraryModal.newFolder"), "", t("prompt.folderName"));
    if (!name || !name.trim()) return;
    try {
      const folder = await api.createFolder(name.trim());
      setFolders((previous) => [...previous, folder]);
      pushToast(t("toast.folderCreated"), "success");
    } catch (e) {
      pushToast(t("err.createFolder", { message: e.message }), "error");
    }
  };

  const handleRenameFolderPrompt = async (folder) => {
    const name = await promptText(t("prompt.renameFolder"), folder.name, t("prompt.newName"));
    if (!name || !name.trim() || name.trim() === folder.name) return;
    try {
      const renamed = await api.renameFolder(folder.id, name.trim());
      setFolders((previous) => previous.map((item) => (item.id === renamed.id ? renamed : item)));
      pushToast(t("toast.folderRenamed"), "success");
    } catch (e) {
      pushToast(t("err.renameFolder", { message: e.message }), "error");
    }
  };

  const handleDeleteFolderConfirm = async (folderId) => {
    const ok = await confirmAction(t("confirm.deleteFolder"), t("common.delete"));
    if (!ok) return;
    try {
      await api.deleteFolder(folderId);
      if (selectedModalFolder === folderId) setSelectedModalFolder("all");
      if (selectedSidebarFolder === folderId) setSelectedSidebarFolder("all");
      await reload();
      pushToast(t("toast.folderDeleted"), "success");
    } catch (e) {
      pushToast(t("err.deleteFolder", { message: e.message }), "error");
    }
  };

  const binderValue = useMemo(() => {
    if (!binder) return 0;
    const cards = [];
    for (const page of pages) {
      for (const value of Object.values(page.slots)) {
        const card = libraryById.get(parseSlotInfo(value)?.cardId);
        if (card) cards.push(card);
      }
    }
    return sumCardPrices(cards);
  }, [binder, pages, libraryById]);

  // Both return true on success so the dialog can clear its selection.
  const handleBatchMoveCards = async (ids, folderId) => {
    const targetFolder = folderId === "none" ? null : folderId;
    try {
      await api.updateLibraryBatch(ids.map((id) => ({ id, folderId: targetFolder })));
      const moved = new Set(ids);
      setLibrary((previous) => previous.map((card) => (moved.has(card.id) ? { ...card, folderId: targetFolder } : card)));
      pushToast(t("toast.cardsMoved"), "success");
      return true;
    } catch (error) {
      pushToast(t("err.moveCards", { message: error.message }), "error");
      return false;
    }
  };

  const handleBatchDeleteCards = async (ids) => {
    const confirmed = await confirmAction(
      t("confirm.deleteCards", { count: ids.length }),
      t("common.delete")
    );
    if (!confirmed) return false;
    try {
      await api.deleteCards(ids);
      await reload();
      pushToast(t("toast.cardsDeleted"), "success");
      return true;
    } catch (error) {
      pushToast(t("err.deleteCards", { message: error.message }), "error");
      return false;
    }
  };

  const handleEditCardDetails = (card) => {
    setEditingCard(card);
    setEditingCardForm({
      name: card.name || "",
      language: card.language || "-",
      cardUrl: card.cardUrl || "",
      lowPrice: card.lowPrice,
      condition: card.condition || "-",
      description: card.description || "",
      folderId: card.folderId || null,
      imagePath: card.imagePath || "",
    });
  };

  const handleDownloadCardImage = async (imagePath, cardName) => {
    if (!imagePath) return;
    try {
      const blob = await api.downloadImage(imagePath);
      const safeName = (cardName || "carta").trim().replace(/[^a-zA-Z0-9_-]/g, "_");
      const extension = imagePath.split(".").pop()?.split("?")[0] || "jpg";
      downloadBlob(blob, `${safeName}.${extension}`);
    } catch (error) {
      pushToast(t("err.downloadImage", { message: error.message }), "error");
    }
  };

  const handleDetailImageSelect = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !file.type.startsWith("image/")) return;
    setIsSavingCard(true);
    try {
      const updatedCard = await api.updateCardImage(editingCard.id, file);
      setEditingCardForm((previous) => ({ ...previous, imagePath: updatedCard.imagePath }));
      upsertCards(updatedCard);
    } catch (error) {
      pushToast(t("err.replaceImage", { message: error.message }), "error");
    } finally {
      setIsSavingCard(false);
    }
  };

  const handleDetailDragOver = (event) => {
    event.preventDefault();
    setDragOverDetail(true);
  };

  const handleDetailDragLeave = () => {
    setDragOverDetail(false);
  };

  const handleDetailImageDrop = async (event) => {
    event.preventDefault();
    setDragOverDetail(false);
    const file = event.dataTransfer.files?.[0];
    if (!file || !file.type.startsWith("image/")) return;
    setIsSavingCard(true);
    try {
      const updatedCard = await api.updateCardImage(editingCard.id, file);
      setEditingCardForm((previous) => ({ ...previous, imagePath: updatedCard.imagePath }));
      upsertCards(updatedCard);
    } catch (error) {
      pushToast(t("err.replaceImage", { message: error.message }), "error");
    } finally {
      setIsSavingCard(false);
    }
  };

  const handleSaveCardDetails = async (event) => {
    if (event) event.preventDefault();
    if (!editingCard) return;
    const online = isOnlineCard(editingCard);
    const cardUrl = editingCardForm.cardUrl.trim();
    if (online && cardUrl && !isValidHttpUrl(cardUrl)) {
      pushToast(t("pocket.invalidUrl"), "error");
      return;
    }
    setIsSavingCard(true);
    try {
      const saved = await api.updateLibraryCard(editingCard.id, {
        name: editingCardForm.name,
        language: editingCardForm.language || "-",
        folderId: editingCardForm.folderId || null,
        description: editingCardForm.description || "",
        condition: editingCardForm.condition || "-",
        // The backend rejects link and price on local photos.
        ...(online && {
          cardUrl: cardUrl || null,
          lowPrice: editingCardForm.lowPrice !== "" && editingCardForm.lowPrice !== null
            ? parseFloat(editingCardForm.lowPrice)
            : null,
        }),
      });
      setEditingCard(null);
      upsertCards(saved);
      pushToast(t("toast.detailsSaved"), "success");
    } catch (error) {
      pushToast(t("err.saveCard", { message: error.message }), "error");
    } finally {
      setIsSavingCard(false);
    }
  };

  function resolveUploadFolder() {
    return uploadFolderId(showLibraryModal || pickTarget ? selectedModalFolder : selectedSidebarFolder);
  }

  async function handleUploadMultiple(fileList) {
    const files = Array.from(fileList || []).filter((file) => file.type.startsWith("image/"));
    if (files.length === 0) return;
    try {
      const cards = await api.uploadFiles(files, resolveUploadFolder());
      upsertCards(cards);
      pushToast(t("toast.cardsUploaded", { count: cards.length }), "success");
    } catch (error) {
      pushToast(t("err.uploadCards", { message: error.message }), "error");
    }
  }

  async function handleDeleteCard(cardId) {
    const card = libraryById.get(cardId);
    const confirmed = await confirmAction(t("confirm.deleteCard", { name: card?.name || "" }), t("common.delete"));
    if (!confirmed) return;
    try {
      await api.deleteCard(cardId);
      await reload();
      pushToast(t("toast.cardDeleted"), "success");
    } catch (error) {
      pushToast(t("err.deleteCard", { message: error.message }), "error");
    }
  }

  // Card drag from library
  function onLibraryDragStart(e, cardId) {
    e.dataTransfer.setData("text/plain", JSON.stringify({ from: "library", cardId }));
    e.dataTransfer.effectAllowed = "copy";
  }

  // Card drag from pocket
  function onPocketDragStart(e, pageId, slotIdx, cardId) {
    e.dataTransfer.setData("text/plain", JSON.stringify({ from: "pocket", pageId, slotIdx, cardId }));
    e.dataTransfer.effectAllowed = "move";
  }

  function handlePocketClick(page, slotIdx, hasCard) {
    if (pdfState.isGenerating) return;
    const pocket = { pageId: page.id, pageNum: page.pageNumber, slotIdx };
    // Empty pocket: choose the card from the library; filled pocket: crop/span/link editor.
    if (hasCard) setSelectedPocket(pocket);
    else setPickTarget(pocket);
  }

  // Stable identities for memoized PagePanel / LibrarySidebar / LibraryCard.
  const stable = {
    updateSlots: useEvent(handleUpdateSlots),
    updateSlotsBatch: useEvent(handleUpdateSlotsBatch),
    deletePage: useEvent(handleDeletePage),
    pocketDragStart: useEvent(onPocketDragStart),
    pocketClick: useEvent(handlePocketClick),
    editCard: useEvent(handleEditCardDetails),
    removeCard: useEvent(handleRemoveCard),
    deleteCard: useEvent(handleDeleteCard),
    libraryDragStart: useEvent(onLibraryDragStart),
    upload: useEvent(handleUploadMultiple),
    pick: useEvent(placeInPocket),
    togglePricing: useEvent(() => setPricingActive((value) => !value)),
    toggleRightSidebar: useEvent(() => setShowRightSidebar((value) => !value)),
    openManage: useEvent(() => setShowLibraryModal(true)),
    openSearch: useEvent(() => setShowSearchModal(true)),
  };

  // --- Render ---
  if (loading) {
    return <div className="app" style={{ alignItems: "center", justifyContent: "center" }}><p style={{ color: "var(--text-3)" }}>Caricamento...</p></div>;
  }
  if (loadError) {
    return (
      <div className="app" style={{ alignItems: "center", justifyContent: "center", gap: "12px" }}>
        <p style={{ color: "var(--danger)" }}>{t("app.loadError", { message: loadError })}</p>
        <button className="btn btn-primary" onClick={() => { setLoading(true); reload(); }}>{t("common.retry")}</button>
      </div>
    );
  }

  return (
    <div className={"app" + (showShelf ? " shelf-mode" : "")}>
      {/* Undo Notification Banner */}
      {showUndoBanner && undoDetails && (
        <div className="undo-banner">
          <div className="undo-banner-text">
            <IconUndo />
            <span>{t("import.done", { binders: undoDetails.addedBindersCount, cards: undoDetails.addedCardsCount })}</span>
          </div>
          <div className="undo-banner-actions">
            <button className="btn-undo" onClick={handleUndoImport}>{t("import.undo")}</button>
            <button className="btn-undo-dismiss" onClick={handleDismissUndo} title={t("common.close")}>&times;</button>
          </div>
        </div>
      )}

      {showShelf ? (
        <Shelf
          shelves={shelves}
          binders={binders}
          animate={animations}
          onOpen={openBinder}
          onCreate={openCreateBinder}
          onPrepare={prepareBinder}
          onAddShelf={handleAddShelf}
          onRenameShelf={handleRenameShelf}
          onDeleteShelf={handleDeleteShelf}
          onMoveBinder={handleMoveBinder}
          onOpenLibrary={() => setShowLibraryModal(true)}
          onOpenSettings={() => setShowSettings(true)}
          onAbout={() => setShowAbout(true)}
        />
      ) : (
        <>
      {/* Dynamic Antigravity Space Background */}
      <div className="antigravity-bg">
        <div className="space-dust" />
        <div className="glow-blob blob-1" />
        <div className="glow-blob blob-2" />
        <div className="glow-blob blob-3" />
        <div className="glow-blob blob-4" />
        <div className="interactive-glow" ref={glowRef} />
      </div>

      {/* === Sidebar === */}
      <div className={"sidebar" + (showLeftSidebar ? "" : " collapsed")}>
        <div className="sidebar-header">
          <div className="sidebar-logo-container">
            <div className="sidebar-logo" onClick={() => setShowAbout(true)} title={t("app.about")} style={{ cursor: "pointer" }}>
              <img src="/logo-mark.png" alt="Grideko" className="brand-mark" />
              <span>Grideko</span>
            </div>
            {showLeftSidebar && (
              <button className="sidebar-toggle-btn" onClick={() => setShowLeftSidebar(false)} title={t("sidebar.collapse")} aria-label={t("sidebar.collapse")}>
                <IconChevL />
              </button>
            )}
          </div>
        </div>
        {/* Minimized: a navigation rail with the main actions as icons. */}
        {!showLeftSidebar && (
          <nav className="sidebar-rail" aria-label={t("sidebar.quickActions")}>
            <button type="button" className="rail-btn" onClick={() => setShowLeftSidebar(true)} title={t("sidebar.expand")} aria-label={t("sidebar.expand")}>
              <IconChevR />
            </button>
            <button type="button" className="rail-btn" onClick={() => openCreateBinder()} title={t("create.title")} aria-label={t("create.title")}>
              <IconPlus />
            </button>
            <button type="button" className="rail-btn rail-btn-bottom" onClick={() => setShowSettings(true)} title={t("settings.title")} aria-label={t("settings.title")}>
              <IconSettings />
            </button>
          </nav>
        )}
        <div className="sidebar-body">
          <div className="section-label">
            {t("sidebar.binders")}
            <button className="btn btn-sm" onClick={() => openCreateBinder()}>
              <IconPlus /> {t("shelf.new")}
            </button>
          </div>
          <BinderList
            binders={binders}
            shelves={shelves}
            activeId={activeId}
            onOpen={openBinder}
            onDuplicate={handleDuplicateBinder}
            onRename={handleRenameBinder}
            onMove={handleMoveBinder}
            onDelete={handleDeleteBinder}
          />
        </div>

        {showLeftSidebar && (
          <div className="sidebar-footer">
            <button type="button" className="sidebar-settings-btn" onClick={() => setShowSettings(true)}>
              <IconSettings /> {t("settings.title")}
            </button>
          </div>
        )}
      </div>

      {/* === Workspace === */}
      <div className="workspace">
        {binder ? (
          <>
            <div className="workspace-header">
              <div style={{ display: "flex", alignItems: "center" }}>
                <button className="btn btn-icon shelf-back-btn" onClick={() => setShowShelf(true)} title={t("app.backToShelf")} aria-label={t("app.backToShelf")}>
                  <IconShelf />
                </button>
                <span className="workspace-title">{binder.name}</span>
                <span className="workspace-meta">{t("app.binderMeta", { cols: binder.cols, rows: binder.rows, pages: pages.length })}</span>
                {deletedPagesStack.some(item => item.binderId === binder.id) && (
                  <button 
                    className="btn btn-icon" 
                    onClick={handleUndoDeletePage}
                    style={{ 
                      marginLeft: "12px", 
                      width: "28px", 
                      height: "28px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center"
                    }}
                    title={t("app.undoDeletePage")}
                  >
                    <IconUndo />
                  </button>
                )}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                
                {/* Valore Album Counter Badge */}
                <div className="value-counter" style={{ 
                  fontSize: "11px", 
                  fontWeight: "700", 
                  background: pricingActive ? "color-mix(in srgb, var(--accent) 12%, transparent)" : "rgba(255, 255, 255, 0.05)", 
                  border: pricingActive ? "1px solid color-mix(in srgb, var(--accent) 25%, transparent)" : "1px solid rgba(255, 255, 255, 0.1)", 
                  color: pricingActive ? "var(--accent)" : "var(--text-3)", 
                  padding: "0 12px", 
                  borderRadius: "99px",
                  height: "28px",
                  display: "flex",
                  alignItems: "center"
                }}>
                  {t("price.estimatedValue")}: {pricingActive ? formatEuro(binderValue) : t("price.off")}
                </div>

                {/* Pricing Radio Buttons (Off / On) */}
                <div className="pricing-radio-group" style={{ 
                  display: "flex", 
                  alignItems: "center", 
                  gap: "10px", 
                  background: "rgba(255, 255, 255, 0.04)", 
                  padding: "0 12px", 
                  borderRadius: "99px", 
                  border: "1px solid rgba(255, 255, 255, 0.08)",
                  height: "28px"
                }}>
                  <span style={{ fontSize: "11px", fontWeight: "600", color: "var(--text-3)" }}>{t("app.prices")}</span>
                  <label style={{ display: "flex", alignItems: "center", gap: "3px", fontSize: "11px", cursor: "pointer", color: "var(--text-1)" }}>
                    <input 
                      type="radio" 
                      name="pricingActive" 
                      checked={!pricingActive} 
                      onChange={() => setPricingActive(false)} 
                      style={{ accentColor: "var(--accent)", margin: 0 }} 
                    /> Off
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: "3px", fontSize: "11px", cursor: "pointer", color: "var(--text-1)" }}>
                    <input 
                      type="radio" 
                      name="pricingActive" 
                      checked={pricingActive} 
                      onChange={() => setPricingActive(true)} 
                      style={{ accentColor: "var(--accent)", margin: 0 }} 
                    /> On
                  </label>
                </div>

                {/* Price refresh through the public card APIs */}
                <button
                  className="btn btn-sm btn-accent"
                  style={{ display: "flex", alignItems: "center", height: "28px", gap: "6px", fontWeight: "600" }}
                  onClick={handleRefreshPrices}
                  disabled={refreshingPrices || !binder || pages.length === 0}
                  title={t("app.refreshPricesHint")}
                >
                  <IconRefresh /> {t("app.refreshPrices")}
                </button>

                {/* Share Binder Button */}
                <button 
                  className="btn btn-sm"
                  style={{ display: "flex", alignItems: "center", height: "28px", gap: "4px" }}
                  onClick={handleSharePdf}
                  disabled={pages.length === 0 || pdfState.isGenerating}
                  title={t("app.shareHint")}
                >
                  <IconShare /> {t("app.share")}
                </button>

                {/* Zoom Popover Toggle */}
                <div className="header-popover-wrapper" style={{ position: "relative" }}>
                  <button 
                    className={"btn btn-icon" + (activePopover === "zoom" ? " active" : "")} 
                    style={{ width: "28px", height: "28px" }}
                    onClick={() => setActivePopover(activePopover === "zoom" ? null : "zoom")}
                    title={t("app.zoom")}
                  >
                    <IconZoom />
                  </button>
                  {activePopover === "zoom" && (
                    <div className="header-popover">
                      <div className="popover-title">{t("app.zoomTitle")}</div>
                      <div style={{ display: "flex", alignItems: "center", gap: "8px", justifyContent: "space-between", marginBottom: "4px" }}>
                        <button 
                          className="btn btn-sm" 
                          style={{ padding: "3px 8px" }}
                          onClick={() => setZoom(prev => Math.max(0.4, parseFloat((prev - 0.1).toFixed(1))))}
                        >
                          -
                        </button>
                        <span style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-1)", minWidth: "36px", textAlign: "center" }}>
                          {Math.round(zoom * 100)}%
                        </span>
                        <button 
                          className="btn btn-sm" 
                          style={{ padding: "3px 8px" }}
                          onClick={() => setZoom(prev => Math.min(1.8, parseFloat((prev + 0.1).toFixed(1))))}
                        >
                          +
                        </button>
                      </div>
                      <input 
                        type="range" 
                        min="0.4" 
                        max="1.8" 
                        step="0.1" 
                        value={zoom} 
                        onChange={(e) => setZoom(parseFloat(e.target.value))} 
                        style={{ width: "100%", accentColor: "var(--accent)", cursor: "pointer" }} 
                      />
                      <button 
                        className="btn btn-sm" 
                        style={{ width: "100%", justifyContent: "center", marginTop: "4px", padding: "4px 8px" }} 
                        onClick={() => { setZoom(1.0); setActivePopover(null); }}
                      >
                        Reset (100%)
                      </button>
                    </div>
                  )}
                </div>

                {/* Color Picker Popover Toggle */}
                <div className="header-popover-wrapper" style={{ position: "relative" }}>
                  <button 
                    className={"btn btn-icon" + (activePopover === "color" ? " active" : "")} 
                    style={{ width: "28px", height: "28px" }}
                    onClick={() => setActivePopover(activePopover === "color" ? null : "color")}
                    title={t("app.colors")}
                  >
                    <IconPalette />
                  </button>
                  {activePopover === "color" && (
                    <div className="header-popover" style={{ minWidth: "120px" }}>
                      <div className="popover-title">{t("app.cover")}</div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px", padding: "4px 0" }}>
                        {COLOR_PRESETS.map((p) => (
                          <button 
                            key={p.value} 
                            type="button"
                            className={"color-dot" + (binder.color === p.value ? " active" : "")} 
                            style={{ background: p.value, width: "22px", height: "22px", margin: "auto" }}
                            onClick={() => handleUpdateBinderColor(api.updateBinderColor(binder.id, p.value))}
                            title={t(p.name)}
                          />
                        ))}
                      </div>
                      <div className="popover-title">{t("app.pockets")}</div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px", padding: "4px 0" }}>
                        {POCKET_COLOR_PRESETS.map((p) => (
                          <button
                            key={p.value}
                            type="button"
                            className={"color-dot" + (binder.pocketColor === p.value ? " active" : "")}
                            style={{ background: p.value, width: "22px", height: "22px", margin: "auto" }}
                            onClick={() => handleUpdateBinderColor(api.updatePocketColor(binder.id, p.value))}
                            title={t("app.pocketColor", { name: t(p.name) })}
                            aria-label={t("app.pocketColor", { name: t(p.name) })}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Add Page Button */}
                <button className="btn btn-sm btn-primary" onClick={handleAddPage}>
                  <IconPlus /> {t("app.page")}
                </button>
              </div>
            </div>
            <div ref={workspaceBodyRef} className="workspace-body" style={{ "--zoom": zoom, "--cols": binder.cols, "--rows": binder.rows }}>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                <div className="binder-scale-container">
                  <div className="binder-scale-content">
                    <div className="binder-frame" style={{ "--binder-color": binder.color, "--pocket-color": binder.pocketColor }}>
                      <div className="binder-texture-overlay" />
                      <div className="binder-zipper-teeth" />
                      <div className="binder-stitching" />
                      <div className="binder-zipper-puller" />
                      {renderPageOrPlaceholder(bgLeftPage)}
                      <div className="binder-spine" />
                      {renderPageOrPlaceholder(bgRightPage, true)}
                      {flipState.isFlipping && (
                        <div className={`flipping-page-wrapper flip-${flipState.direction}` + (flipState.running ? "" : " paused")} onAnimationEnd={handleFlipEnd}>
                          <div className="flipping-page-side flipping-page-front">
                            {renderPageOrPlaceholder(
                              flipState.direction === 'next' ? flipState.oldRightPage : flipState.oldLeftPage,
                              flipState.direction === 'next'
                            )}
                          </div>
                          <div className="flipping-page-side flipping-page-back">
                            {renderPageOrPlaceholder(
                              flipState.direction === 'next' ? flipState.newLeftPage : flipState.newRightPage,
                              flipState.direction === 'prev'
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                {/* Page navigation */}
                {pages.length > 0 && (
                  <div className="page-nav">
                    <button
                      className="btn btn-icon"
                      disabled={pageIdx <= 0 || flipState.isFlipping}
                      onClick={handlePrevPage}
                    >
                      <IconChevL />
                    </button>
                    <span className="page-nav-label">
                      {leftPage && rightPage ? (
                        t("nav.spread", { left: leftPage.pageNumber, right: rightPage.pageNumber })
                      ) : leftPage ? (
                        t("nav.page", { number: leftPage.pageNumber })
                      ) : rightPage ? (
                        t("nav.page", { number: rightPage.pageNumber })
                      ) : (
                        t("app.cover")
                      )} / {pages.length}
                    </span>
                    <button
                      className="btn btn-icon"
                      disabled={pageIdx + 1 >= totalSpreads || flipState.isFlipping}
                      onClick={handleNextPage}
                    >
                      <IconChevR />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </>
        ) : (
          <div className="workspace-body">
            <div className="empty">
              <div className="empty-title">{t("app.noBinderTitle")}</div>
              <div className="empty-desc">{t("app.noBinderDesc")}</div>
            </div>
          </div>
        )}
        <footer className="workspace-footer">
          <div className="footer-glow" />
          <span style={{ position: "relative", zIndex: 2 }}>
            &copy; {new Date().getFullYear()} - Powered by Alberto Provenzano
          </span>
        </footer>
      </div>

      {/* === Library Panel === */}
      <LibrarySidebar
        library={library}
        folders={folders}
        folder={selectedSidebarFolder}
        onFolderChange={setSelectedSidebarFolder}
        sort={librarySort}
        onSortChange={setLibrarySort}
        pricingActive={pricingActive}
        onTogglePricing={stable.togglePricing}
        collapsed={!showRightSidebar}
        onToggleCollapsed={stable.toggleRightSidebar}
        onOpenManage={stable.openManage}
        onOpenSearch={stable.openSearch}
        onUpload={stable.upload}
        onEdit={stable.editCard}
        onDelete={stable.deleteCard}
        onDragStart={stable.libraryDragStart}
      />
        </>
      )}

      {showAbout && <AboutModal onClose={() => setShowAbout(false)} />}

      {showSettings && (
        <SettingsModal
          onClose={() => setShowSettings(false)}
          theme={theme}
          onThemeChange={changeTheme}
          shelfOnStart={shelfOnStart}
          onShelfOnStartChange={setShelfOnStart}
          animations={animations}
          onAnimationsChange={setAnimations}
          onExport={() => { setShowSettings(false); handleExportBackup(); }}
          onImport={(event) => { setShowSettings(false); handleImportBackup(event); }}
          recentlyDeleted={recentlyDeleted}
          onRestore={handleRestoreBinder}
          onPermanentDelete={handlePermanentlyDeleteBinder}
        />
      )}

      {/* === Modal === */}
      {showModal && <CreateModal onClose={() => setShowModal(false)} onCreate={handleCreateBinder} />}

      {/* === Selective Export Modal === */}
      {showExportModal && (
        <div className="liquid-glass-backdrop" onClick={() => setShowExportModal(false)}>
          <div className="liquid-glass-modal" style={{ maxWidth: "550px", height: "auto", maxHeight: "90vh" }} onClick={(e) => e.stopPropagation()}>
            <div className="liquid-glass-header">
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <IconDownload />
                <h2>{t("export.title")}</h2>
              </div>
              <button 
                className="liquid-glass-close-btn" 
                onClick={() => setShowExportModal(false)}
                title={t("common.close")}
              >
                &times;
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "16px", margin: "10px 0" }}>
              <p style={{ fontSize: "13px", color: "var(--text-2)", lineHeight: "1.4" }}>
                {t("export.intro")}
              </p>

              <div className="option-card-grid">
                <div 
                  className={`option-card ${exportType === "all" ? "active" : ""}`}
                  onClick={() => setExportType("all")}
                >
                  <span className="option-card-title">{t("export.all")}</span>
                  <span className="option-card-desc">{t("export.allDesc")}</span>
                </div>
                <div 
                  className={`option-card ${exportType === "selected" ? "active" : ""}`}
                  onClick={() => setExportType("selected")}
                >
                  <span className="option-card-title">{t("export.select")}</span>
                  <span className="option-card-desc">{t("export.selectDesc")}</span>
                </div>
              </div>

              {exportType === "selected" && (
                <div className="selection-container">
                  <div className="selection-header">
                    <span style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", color: "var(--text-3)" }}>
                      {t("export.list", { selected: selectedExportBinders.size, total: binders.length })}
                    </span>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button 
                        className="btn-text" 
                        style={{ fontSize: "11px", background: "none", border: "none", color: "var(--accent-text || var(--accent))", cursor: "pointer" }}
                        onClick={() => setSelectedExportBinders(new Set(binders.map(b => b.id)))}
                      >
                        {t("common.selectAll")}
                      </button>
                      <button 
                        className="btn-text" 
                        style={{ fontSize: "11px", background: "none", border: "none", color: "var(--text-3)", cursor: "pointer" }}
                        onClick={() => setSelectedExportBinders(new Set())}
                      >
                        {t("common.deselectAll")}
                      </button>
                    </div>
                  </div>
                  <div className="selection-list">
                    {binders.length === 0 ? (
                      <div className="selection-empty">{t("export.empty")}</div>
                    ) : (
                      binders.map(b => {
                        const isChecked = selectedExportBinders.has(b.id);
                        return (
                          <div 
                            key={b.id} 
                            className="selection-row"
                            onClick={() => {
                              const next = new Set(selectedExportBinders);
                              if (next.has(b.id)) {
                                next.delete(b.id);
                              } else {
                                next.add(b.id);
                              }
                              setSelectedExportBinders(next);
                            }}
                          >
                            <div className="selection-row-left">
                              <input 
                                type="checkbox" 
                                checked={isChecked}
                                onChange={() => {}} // Gestito da onClick
                                style={{ pointerEvents: "none" }}
                              />
                              <span className="selection-row-name">{b.name}</span>
                            </div>
                            <span className="selection-row-count">
                              {b.pages ? b.pages.reduce((acc, p) => acc + (p.slots ? Object.values(p.slots).filter(Boolean).length : 0), 0) : 0} {t("app.cards")}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="modal-actions" style={{ marginTop: "12px" }}>
              <button className="btn btn-secondary" onClick={() => setShowExportModal(false)}>
                {t("common.cancel")}
              </button>
              <button 
                className="btn btn-primary" 
                onClick={executeExportBackup}
                disabled={exporting || (exportType === "selected" && selectedExportBinders.size === 0)}
              >
                <IconDownload /> {exporting ? t("export.running") : t("export.start")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* === Selective Import Preview Modal === */}
      {showImportPreviewModal && importPreviewData && (
        <div className="liquid-glass-backdrop" onClick={() => setShowImportPreviewModal(false)}>
          <div className="liquid-glass-modal" style={{ maxWidth: "550px", height: "auto", maxHeight: "90vh" }} onClick={(e) => e.stopPropagation()}>
            <div className="liquid-glass-header">
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <IconUpload />
                <h2>{t("import.title")}</h2>
              </div>
              <button 
                className="liquid-glass-close-btn" 
                onClick={() => setShowImportPreviewModal(false)}
                title={t("common.close")}
              >
                &times;
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "16px", margin: "10px 0" }}>
              <p style={{ fontSize: "13px", color: "var(--text-2)", lineHeight: "1.4" }}>
                {t("import.intro", { cards: importPreviewData.totalCards })}
              </p>

              <div className="option-card-grid">
                <div 
                  className={`option-card ${importType === "all" ? "active" : ""}`}
                  onClick={() => setImportType("all")}
                >
                  <span className="option-card-title">{t("import.all")}</span>
                  <span className="option-card-desc">{t("import.allDesc", { binders: importPreviewData.binders.length, cards: importPreviewData.totalCards })}</span>
                </div>
                <div 
                  className={`option-card ${importType === "selected" ? "active" : ""}`}
                  onClick={() => setImportType("selected")}
                >
                  <span className="option-card-title">{t("export.select")}</span>
                  <span className="option-card-desc">{t("import.selectDesc")}</span>
                </div>
              </div>

              {importType === "selected" && (
                <div className="selection-container">
                  <div className="selection-header">
                    <span style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", color: "var(--text-3)" }}>
                      {t("import.list", { selected: selectedImportBinders.size, total: importPreviewData.binders.length })}
                    </span>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button 
                        className="btn-text" 
                        style={{ fontSize: "11px", background: "none", border: "none", color: "var(--accent-text || var(--accent))", cursor: "pointer" }}
                        onClick={() => setSelectedImportBinders(new Set(importPreviewData.binders.map(b => b.id)))}
                      >
                        {t("common.selectAll")}
                      </button>
                      <button 
                        className="btn-text" 
                        style={{ fontSize: "11px", background: "none", border: "none", color: "var(--text-3)", cursor: "pointer" }}
                        onClick={() => setSelectedImportBinders(new Set())}
                      >
                        {t("common.deselectAll")}
                      </button>
                    </div>
                  </div>
                  <div className="selection-list">
                    {importPreviewData.binders.length === 0 ? (
                      <div className="selection-empty">{t("import.empty")}</div>
                    ) : (
                      importPreviewData.binders.map(b => {
                        const isChecked = selectedImportBinders.has(b.id);
                        return (
                          <div 
                            key={b.id} 
                            className="selection-row"
                            onClick={() => {
                              const next = new Set(selectedImportBinders);
                              if (next.has(b.id)) {
                                next.delete(b.id);
                              } else {
                                next.add(b.id);
                              }
                              setSelectedImportBinders(next);
                            }}
                          >
                            <div className="selection-row-left">
                              <input 
                                type="checkbox" 
                                checked={isChecked}
                                onChange={() => {}} // Gestito da onClick
                                style={{ pointerEvents: "none" }}
                              />
                              <span className="selection-row-name">{b.name}</span>
                            </div>
                            <span className="selection-row-count">{b.cardsCount} {t("app.cards")}</span>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="modal-actions" style={{ marginTop: "12px" }}>
              <button className="btn btn-secondary" onClick={() => setShowImportPreviewModal(false)}>
                {t("common.cancel")}
              </button>
              <button 
                className="btn btn-primary" 
                onClick={executeImportBackup}
                disabled={importType === "selected" && selectedImportBinders.size === 0}
              >
                {t("import.confirm", { count: importType === "selected" ? selectedImportBinders.size : importPreviewData.binders.length })}
              </button>
            </div>
          </div>
        </div>
      )}


      {showSearchModal && (
        <SearchModal
          query={searchQuery}
          game={searchGame}
          language={searchLanguage}
          results={searchResults}
          loading={searchLoading}
          error={searchError}
          downloadingIds={downloadingIds}
          addedCardIds={addedCardIds}
          title={pickTarget ? t("pick.searchTitle", { page: pickTarget.pageNum }) : null}
          actionLabel={(card) => t(pickTarget ? "card.putInPocket" : "search.addToLibrary", { name: card.name })}
          onQueryChange={setSearchQuery}
          onGameChange={(game, language) => { setSearchGame(game); setSearchLanguage(language); setSearchResults([]); }}
          onLanguageChange={setSearchLanguage}
          onSearch={handleSearchOnline}
          loadSets={api.listSets}
          onClose={closeSearch}
          onAdd={handleDownloadOnlineCard}
        />
      )}

      {/* === Pocket Selection Modal === */}
      {selectedPocket && (
        <PocketModal
          pocket={selectedPocket}
          binder={binder}
          libraryById={libraryById}
          onClose={() => setSelectedPocket(null)}
          onUpdateSlots={handleUpdateSlots}
          onUploadFile={api.uploadFile}
          onCardUpdated={upsertCards}
          onError={(message) => pushToast(message, "error")}
        />
      )}

      {/* === PDF Generation Progress Modal === */}
      {pdfState.isGenerating && (
        <div className="modal-backdrop" style={{ zIndex: 999 }}>
          <div className="modal" style={{ maxWidth: "340px", width: "100%", padding: "28px", display: "flex", flexDirection: "column", gap: "16px" }}>
            <h3 style={{ margin: 0, fontSize: "16px", fontWeight: "600", color: "var(--text-1)" }}>{t("pdf.title")}</h3>
            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <div className="pdf-spinner" />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: "13px", fontWeight: "500", color: "var(--text-1)" }}>
                  {t("pdf.generating")}
                </div>
                <div style={{ fontSize: "11px", color: "var(--text-3)", marginTop: "2px" }}>
                  {t("pdf.pageOf", { page: pdfState.progress, total: pdfState.total })}
                </div>
              </div>
            </div>
            <div style={{ background: "var(--line)", borderRadius: "4px", height: "8px", overflow: "hidden" }}>
              <div 
                style={{ 
                  background: "var(--accent)", 
                  height: "100%", 
                  width: `${(pdfState.progress / pdfState.total) * 100}%`,
                  transition: "width 0.2s ease"
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* === Library dialog (management, or picker for an empty pocket) === */}
      {(showLibraryModal || pickTarget) && (
        <LibraryModal
          library={library}
          folders={folders}
          folder={selectedModalFolder}
          onFolderChange={setSelectedModalFolder}
          sort={librarySort}
          onSortChange={setLibrarySort}
          pricingActive={pricingActive}
          onPricingChange={setPricingActive}
          pickLabel={pickTarget ? t("pick.libraryTitle", { page: pickTarget.pageNum }) : null}
          onPick={stable.pick}
          onSearchOnline={openPickerSearch}
          onClose={() => { setShowLibraryModal(false); setPickTarget(null); }}
          onCreateFolder={handleCreateFolderPrompt}
          onRenameFolder={handleRenameFolderPrompt}
          onDeleteFolder={handleDeleteFolderConfirm}
          onBatchMove={handleBatchMoveCards}
          onBatchDelete={handleBatchDeleteCards}
          onUpload={stable.upload}
          onEdit={stable.editCard}
          onDelete={stable.deleteCard}
        />
      )}

      {editingCard && (
        <EditCardModal
          editingCard={editingCard}
          form={editingCardForm}
          setForm={setEditingCardForm}
          folders={folders}
          isSaving={isSavingCard}
          dragOver={dragOverDetail}
          fileInputRef={detailFileRef}
          onClose={() => setEditingCard(null)}
          onSave={handleSaveCardDetails}
          onImageSelect={handleDetailImageSelect}
          onDragOver={handleDetailDragOver}
          onDragLeave={handleDetailDragLeave}
          onDrop={handleDetailImageDrop}
          onDownloadImage={handleDownloadCardImage}
        />
      )}

      {/* === Toast Notifications === */}
      <div className="toast-container" role="status" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={"toast toast-" + toast.type}>
            <span>{toast.message}</span>
            {toast.action && (
              <button className="toast-action" onClick={() => { toast.action.run(); dismissToast(toast.id); }}>{toast.action.label}</button>
            )}
            <button className="toast-close" onClick={() => dismissToast(toast.id)} title={t("common.close")}>&times;</button>
          </div>
        ))}
      </div>

      {/* === Confirm Dialog === */}
      {confirmDialog && (
        <div className="liquid-glass-backdrop" style={{ zIndex: 2000 }} onClick={() => { confirmDialog.resolve(false); setConfirmDialog(null); }}>
          <div className="liquid-glass-modal compact" role="alertdialog" aria-modal="true" aria-label={t("common.confirm")} onClick={(e) => e.stopPropagation()}>
            <div className="liquid-glass-header">
              <h2>{t("common.confirm")}</h2>
            </div>
            <p style={{ fontSize: "13px", color: "var(--text-2)", lineHeight: "1.5", margin: 0 }}>{confirmDialog.message}</p>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => { confirmDialog.resolve(false); setConfirmDialog(null); }}>{t("common.cancel")}</button>
              <button className="btn btn-primary" style={{ background: "var(--danger)", borderColor: "var(--danger)" }} onClick={() => { confirmDialog.resolve(true); setConfirmDialog(null); }}>{confirmDialog.confirmLabel}</button>
            </div>
          </div>
        </div>
      )}

      {/* === Prompt Dialog === */}
      {promptDialog && (
        <div className="liquid-glass-backdrop" style={{ zIndex: 2000 }} onClick={() => { promptDialog.resolve(null); setPromptDialog(null); }}>
          <div className="liquid-glass-modal compact" role="dialog" aria-modal="true" aria-label={promptDialog.title} onClick={(e) => e.stopPropagation()}>
            <div className="liquid-glass-header">
              <h2>{promptDialog.title}</h2>
            </div>
            <input
              type="text"
              className="detail-input"
              placeholder={promptDialog.placeholder}
              defaultValue={promptDialog.initialValue}
              autoFocus
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  promptDialog.resolve(e.target.value);
                  setPromptDialog(null);
                }
              }}
            />
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => { promptDialog.resolve(null); setPromptDialog(null); }}>{t("common.cancel")}</button>
              <button className="btn btn-primary" onClick={(e) => { const input = e.currentTarget.closest(".liquid-glass-modal").querySelector("input"); promptDialog.resolve(input.value); setPromptDialog(null); }}>{t("common.confirm")}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
