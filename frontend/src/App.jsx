import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { api } from "./api/client.js";
import PagePanel from "./components/PagePanel.jsx";
import CreateModal from "./components/CreateModal.jsx";
import PocketModal from "./components/PocketModal.jsx";
import SearchModal from "./components/modals/SearchModal.jsx";
import AboutModal from "./components/modals/AboutModal.jsx";
import EditCardModal from "./components/modals/EditCardModal.jsx";
import { COLOR_PRESETS } from "./data/color-presets.js";
import { cardPrice, isValidHttpUrl, sumCardPrices } from "./utils/cards.js";
import {
  IconChevL,
  IconChevR,
  IconCopy,
  IconDownload,
  IconEdit,
  IconFolder,
  IconFolderOpen,
  IconGlobe,
  IconLibrary,
  IconMoon,
  IconPalette,
  IconPlus,
  IconRefresh,
  IconRestore,
  IconSearch,
  IconShare,
  IconSun,
  IconTrash,
  IconUndo,
  IconUpload,
  IconZoom,
} from "./components/icons.jsx";
import { parseSlotInfo } from "./utils/slots.js";
import { buildBinderPdf } from "./utils/pdf.js";
import { sortCards } from "./utils/sort.js";
import { downloadBlob } from "./utils/download.js";

// ===== Main App =====
export default function App() {
  const [binders, setBindersState] = useState([]);
  const [library, setLibrary] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [pageIdx, setPageIdx] = useState(0);
  const [flipState, setFlipState] = useState({
    isFlipping: false,
    direction: null,
    oldLeftPage: null,
    oldRightPage: null,
    newLeftPage: null,
    newRightPage: null,
  });
  const [showModal, setShowModal] = useState(false);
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
  const [showLeftSidebar, setShowLeftSidebar] = useState(true);
  const [showRightSidebar, setShowRightSidebar] = useState(true);
  const [recentlyDeleted, setRecentlyDeleted] = useState([]);
  const [deletedPagesStack, setDeletedPagesStack] = useState([]);
  const [theme, setTheme] = useState(() => localStorage.getItem("theme") || "dark");
  const [pricingActive, setPricingActive] = useState(false);
  const [toasts, setToasts] = useState([]);
  const [librarySort, setLibrarySort] = useState("recent");
  const [folders, setFolders] = useState([]);
  const [showLibraryModal, setShowLibraryModal] = useState(false);
  const [selectedSidebarFolder, setSelectedSidebarFolder] = useState("all");
  const [sidebarSearchQuery, setSidebarSearchQuery] = useState("");
  const [selectedModalFolder, setSelectedModalFolder] = useState("all");
  const [librarySearchQuery, setLibrarySearchQuery] = useState("");
  const [selectedCardsInModal, setSelectedCardsInModal] = useState(new Set());
  const [editingCard, setEditingCard] = useState(null);
  const [editingCardForm, setEditingCardForm] = useState({ name: "", language: "-", cardUrl: "", lowPrice: null, condition: "-", description: "", folderId: null, imagePath: "" });
  const [isSavingCard, setIsSavingCard] = useState(false);
  const [dragOverDetail, setDragOverDetail] = useState(false);
  const [showSearchModal, setShowSearchModal] = useState(false);
  const [linkingCard, setLinkingCard] = useState(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchGame, setSearchGame] = useState("pokemon");
  const [searchLanguage, setSearchLanguage] = useState("it");
  const [refreshingPrices, setRefreshingPrices] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [downloadingIds, setDownloadingIds] = useState(new Set());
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

  const addedCardIds = useMemo(() => {
    return new Set(library.map((card) => card.externalId ? `${card.game}:${card.externalId}` : card.id).filter(Boolean));
  }, [library]);
  const libraryById = useMemo(() => new Map(library.map((card) => [card.id, card])), [library]);




  const fileRef = useRef(null);
  const modalFileRef = useRef(null);
  const detailFileRef = useRef(null);
  const backupFileRef = useRef(null);
  const bindersRef = useRef([]);
  const toastCounterRef = useRef(0);
  const slotsSaveChain = useRef(Promise.resolve());

  // Keeps refs and state aligned so rapid slot edits never read stale binders.
  const setBinders = useCallback((valueOrUpdater) => {
    const next = typeof valueOrUpdater === "function"
      ? valueOrUpdater(bindersRef.current)
      : valueOrUpdater;
    bindersRef.current = next;
    setBindersState(next);
  }, []);

  const reload = useCallback(async (selectId) => {
    try {
      const data = await api.getState();
      setBinders(data.binders ?? []);
      setLibrary(data.library ?? []);
      setRecentlyDeleted(data.recentlyDeleted ?? []);
      setFolders(data.folders ?? []);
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
  const pushToast = useCallback((message, type = "info") => {
    toastCounterRef.current += 1;
    const id = toastCounterRef.current;
    setToasts((previous) => [...previous, { id, message, type }]);
    setTimeout(() => {
      setToasts((previous) => previous.filter((toast) => toast.id !== id));
    }, 3200);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Promise-based confirm dialog (replaces native confirm())
  const [confirmDialog, setConfirmDialog] = useState(null);
  const confirmAction = useCallback((message, confirmLabel = "Conferma") => {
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
    showSearchModal,
    showLibraryModal,
    confirmDialog,
    promptDialog,
    setConfirmDialog,
    setPromptDialog,
    setShowSearchModal,
    setLinkingCard,
    setSelectedPocket,
    setEditingCard,
    setShowModal,
    setShowExportModal,
    setShowImportPreviewModal,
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
        actions.setLinkingCard(null);
        actions.setSelectedPocket(null);
        actions.setEditingCard(null);
        actions.setShowModal(false);
        actions.setShowExportModal(false);
        actions.setShowImportPreviewModal(false);
        actions.setActivePopover(null);
      }
      if (isTyping) return;
      if (event.key === "ArrowLeft" && !actions.showSearchModal && !actions.showLibraryModal) {
        actions.handlePrevPage();
      } else if (event.key === "ArrowRight" && !actions.showSearchModal && !actions.showLibraryModal) {
        actions.handleNextPage();
      }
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

  // Theme synchronization
  useEffect(() => {
    if (theme === "light") {
      document.body.classList.add("light");
    } else {
      document.body.classList.remove("light");
    }
  }, [theme]);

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
        document.documentElement.style.setProperty("--mouse-x", `${pointerX}px`);
        document.documentElement.style.setProperty("--mouse-y", `${pointerY}px`);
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
              await reload();
            } catch (err) {
              console.error(err);
              pushToast("Errore nella sostituzione dell'immagine da appunti", "error");
            } finally {
              setIsSavingCard(false);
            }
            break;
          }

          const reader = new FileReader();
          reader.onload = async (event) => {
            const activeFolderId = showLibraryModal
              ? (selectedModalFolder !== "all" && selectedModalFolder !== "none" ? selectedModalFolder : null)
              : (selectedSidebarFolder !== "all" && selectedSidebarFolder !== "none" ? selectedSidebarFolder : null);
            try {
              await api.pasteImage(event.target.result, "Carta Incollata", activeFolderId);
              await reload();
            } catch (error) {
              pushToast("Errore nel salvataggio dell'immagine: " + error.message, "error");
            }
          };
          reader.onerror = () => pushToast("Impossibile leggere l'immagine dagli appunti", "error");
          reader.readAsDataURL(file);
          break;
        }
      }
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [reload, showLibraryModal, selectedModalFolder, selectedSidebarFolder, editingCard, pushToast]);

  const handleSearchOnline = async (event, overrideQuery) => {
    if (event) event.preventDefault();
    const query = (overrideQuery || searchQuery).trim();
    if (!query) return;
    setSearchLoading(true);
    setSearchError("");
    setSearchResults([]);
    try {
      const payload = await api.searchCards(searchGame, query, searchLanguage);
      setSearchResults(payload.data ?? []);
      if ((payload.data ?? []).length === 0) setSearchError("Nessuna carta trovata con questi criteri.");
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
      const activeFolderId = showLibraryModal
        ? (selectedModalFolder !== "all" && selectedModalFolder !== "none" ? selectedModalFolder : null)
        : (selectedSidebarFolder !== "all" && selectedSidebarFolder !== "none" ? selectedSidebarFolder : null);

      await api.addOnlineCard({
        game: onlineCard.game,
        externalId: onlineCard.externalId,
        language: onlineCard.language,
        imageUrl: onlineCard.imageUrl,
        name: onlineCard.name,
        cardUrl: onlineCard.cardUrl,
        folderId: activeFolderId,
      });
      await reload();
    } catch (err) {
      console.error(err);
      pushToast("Errore durante l'aggiunta della carta: " + err.message, "error");
    } finally {
      setDownloadingIds(prev => {
        const next = new Set(prev);
        next.delete(cardId);
        return next;
      });
    }
  };

  const openLinkSearch = () => {
    setLinkingCard(editingCard);
    setSearchQuery(editingCard.name);
    setShowSearchModal(true);
    handleSearchOnline(null, editingCard.name);
  };

  const closeSearch = () => {
    setShowSearchModal(false);
    setLinkingCard(null);
  };

  const handleLinkOnlineCard = async (onlineCard) => {
    try {
      const updated = await api.linkCard(linkingCard.id, {
        game: onlineCard.game,
        externalId: onlineCard.externalId,
        language: onlineCard.language,
      });
      setEditingCard(updated);
      closeSearch();
      await reload();
      pushToast(`"${updated.name}" collegata a ${onlineCard.name}: il prezzo si aggiornerà con "Aggiorna Prezzi".`, "success");
    } catch (error) {
      pushToast("Errore durante il collegamento: " + error.message, "error");
    }
  };

  const binder = binders.find((b) => b.id === activeId) || null;
  const pages = binder?.pages || [];

  const handleRefreshPrices = async () => {
    if (!binder) return;
    setRefreshingPrices(true);
    try {
      const result = await api.refreshPrices(binder.id);
      await reload();
      setPricingActive(true);
      const parts = [`${result.updated} prezzi aggiornati`];
      if (result.missing > 0) parts.push(`${result.missing} senza prezzo disponibile`);
      if (result.unlinked > 0) parts.push(`${result.unlinked} con prezzo manuale`);
      pushToast(parts.join(", ") + ".", result.updated > 0 ? "success" : "warning");
    } catch (error) {
      pushToast("Aggiornamento prezzi non riuscito: " + error.message, "error");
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

  function handleNextPage() {
    if (pageIdx + 1 >= totalSpreads || flipState.isFlipping) return;

    const oldLeft = leftPage;
    const oldRight = rightPage;
    const nextIdx = pageIdx + 1;
    const nextLeftIdx = 2 * nextIdx - 1;
    const newLeft = nextLeftIdx >= 0 ? pages[nextLeftIdx] : null;
    const newRight = pages[2 * nextIdx] || null;

    setFlipState({
      isFlipping: true,
      direction: 'next',
      oldLeftPage: oldLeft,
      oldRightPage: oldRight,
      newLeftPage: newLeft,
      newRightPage: newRight,
    });

    setPageIdx(nextIdx);

    setTimeout(() => {
      setFlipState(prev => ({ ...prev, isFlipping: false }));
    }, 600);
  };

  function handlePrevPage() {
    if (pageIdx <= 0 || flipState.isFlipping) return;

    const oldLeft = leftPage;
    const oldRight = rightPage;
    const prevIdx = pageIdx - 1;
    const prevLeftIdx = 2 * prevIdx - 1;
    const newLeft = prevLeftIdx >= 0 ? pages[prevLeftIdx] : null;
    const newRight = pages[2 * prevIdx] || null;

    setFlipState({
      isFlipping: true,
      direction: 'prev',
      oldLeftPage: oldLeft,
      oldRightPage: oldRight,
      newLeftPage: newLeft,
      newRightPage: newRight,
    });

    setPageIdx(prevIdx);

    setTimeout(() => {
      setFlipState(prev => ({ ...prev, isFlipping: false }));
    }, 600);
  };

  const renderPageOrPlaceholder = (page, isRightPlaceholder = false) => {
    if (page) {
      return (
        <PagePanel
          binder={binder}
          page={page}
          libraryById={libraryById}
          onUpdateSlots={handleUpdateSlots}
          onUpdateSlotsBatch={handleUpdateSlotsBatch}
          onDeletePage={handleDeletePage}
          onDragStart={onPocketDragStart}
          showDelete={pages.length > 1 && !pdfState.isGenerating}
          onPocketClick={(slotIdx) => {
            if (pdfState.isGenerating) return;
            setSelectedPocket({ pageId: page.id, pageNum: page.pageNumber, slotIdx });
          }}
          onPocketDoubleClick={handleEditCardDetails}
          pricingActive={pricingActive}
        />
      );
    } else {
      if (isRightPlaceholder) {
        return (
          <div className="page-placeholder inside-cover">
            {!pdfState.isGenerating && (
              <button className="btn" onClick={handleAddPage}>
                <IconPlus /> Nuova Pagina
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
        binder, pages, libraryById, theme, pricingActive,
        onProgress: (progress) => setPdfState((prev) => ({ ...prev, progress })),
      });
      const safeName = (binder.name || "album").replace(/[^a-z0-9_-]+/gi, "_");
      doc.save(`${safeName}-Grideko.pdf`);
    } catch (err) {
      console.error("PDF generation failed:", err);
      pushToast("Errore nella creazione del PDF: " + err.message, "error");
    } finally {
      setPdfState({
        isGenerating: false,
        progress: 0,
        total: 0,
      });
    }
  };

  // --- Handlers ---
  async function handleCreateBinder(name, rows, cols, color) {
    try {
      const created = await api.createBinder(name, rows, cols, color);
      setActiveId(created.id);
      setPageIdx(0);
      await reload(created.id);
      setShowModal(false);
    } catch (error) {
      pushToast("Errore nella creazione del raccoglitore: " + error.message, "error");
    }
  }

  async function handleUpdateBinderColor(binderId, color) {
    try {
      const updated = await api.updateBinderColor(binderId, color);
      setBinders((previous) => previous.map((item) => (item.id === binderId ? updated : item)));
    } catch (error) {
      pushToast("Errore nell'aggiornamento del colore: " + error.message, "error");
    }
  }

  async function handleDeleteBinder(id) {
    const target = bindersRef.current.find((item) => item.id === id);
    const confirmed = await confirmAction(`Sei sicuro di voler eliminare il raccoglitore "${target?.name || ""}"? Potrai ripristinarlo dalla sezione "Eliminati di Recente".`, "Elimina");
    if (!confirmed) return;
    try {
      await api.deleteBinder(id);
      if (activeId === id) {
        setActiveId(null);
        setPageIdx(0);
      }
      await reload();
      pushToast("Raccoglitore eliminato", "success");
    } catch (error) {
      pushToast("Errore nell'eliminazione del raccoglitore: " + error.message, "error");
    }
  }

  async function handleRenameBinder(binder) {
    const name = await promptText("Rinomina Raccoglitore", binder.name, "Nuovo nome");
    if (!name || !name.trim() || name.trim() === binder.name) return;
    try {
      const updated = await api.renameBinder(binder.id, name.trim());
      setBinders((previous) => previous.map((item) => (item.id === binder.id ? updated : item)));
      pushToast("Raccoglitore rinominato", "success");
    } catch (error) {
      pushToast("Errore nel rinominare il raccoglitore: " + error.message, "error");
    }
  }

  async function handleDuplicateBinder(binder) {
    try {
      const duplicate = await api.duplicateBinder(binder.id);
      await reload(duplicate.id);
      setPageIdx(0);
      pushToast("Raccoglitore duplicato", "success");
    } catch (error) {
      pushToast("Errore nella duplicazione del raccoglitore: " + error.message, "error");
    }
  }

  async function handleRestoreBinder(id) {
    try {
      const restored = await api.restoreBinder(id);
      await reload(restored.id);
    } catch (error) {
      pushToast("Errore nel ripristino del raccoglitore: " + error.message, "error");
    }
  }

  async function handlePermanentlyDeleteBinder(id) {
    try {
      await api.permanentlyDeleteBinder(id);
      await reload();
    } catch (error) {
      pushToast("Errore nell'eliminazione definitiva: " + error.message, "error");
    }
  }

  function handleExportBackup() {
    setSelectedExportBinders(new Set(binders.map((item) => item.id)));
    setExportType("all");
    setShowExportModal(true);
  }

  async function executeExportBackup() {
    try {
      if (exportType === "selected" && selectedExportBinders.size === 0) {
        pushToast("Seleziona almeno un album da esportare.", "error");
        return;
      }
      const blob = await api.exportBackup(
        exportType === "selected" ? [...selectedExportBinders] : null
      );
      downloadBlob(blob, `tcg_binder_backup_${new Date().toISOString().slice(0, 10)}.zip`);
      setShowExportModal(false);
    } catch (error) {
      pushToast("Errore durante l'esportazione del backup: " + error.message, "error");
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
      pushToast("Errore durante l'analisi del file di backup: " + error.message, "error");
    }
  }

  async function executeImportBackup() {
    try {
      if (!importPreviewData?.importToken) {
        pushToast("Anteprima di importazione non valida. Ricarica il file.", "error");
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
      pushToast("Errore durante l'importazione del backup: " + error.message, "error");
    }
  }

  async function handleUndoImport() {
    try {
      await api.undoImport();
      pushToast("Importazione annullata con successo!", "success");
      setShowUndoBanner(false);
      setUndoDetails(null);
      await reload();
    } catch (error) {
      pushToast("Errore durante l'annullamento dell'importazione: " + error.message, "error");
    }
  }

  async function handleDismissUndo() {
    try {
      await api.clearUndo();
    } catch (error) {
      pushToast("Errore durante la rimozione del file di undo: " + error.message, "error");
    }
    setShowUndoBanner(false);
    setUndoDetails(null);
  }

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    localStorage.setItem("theme", next);
  }

  async function handleAddPage() {
    if (!binder) return;
    try {
      const updated = await api.addPage(binder.id);
      setBinders((previous) => previous.map((item) => (item.id === binder.id ? updated : item)));
      setPageIdx(Math.floor(updated.pages.length / 2));
    } catch (error) {
      pushToast("Errore nell'aggiunta della pagina: " + error.message, "error");
    }
  }

  async function handleDeletePage(pageId) {
    const currentBinder = bindersRef.current.find((item) => item.id === binder?.id);
    if (!currentBinder) return;
    const pageToDelete = currentBinder.pages.find((page) => page.id === pageId);
    if (!pageToDelete) return;

    const hasCards = Object.values(pageToDelete.slots).some((value) => parseSlotInfo(value)?.cardId);
    if (hasCards) {
      const confirmed = await confirmAction("Questa pagina contiene delle carte. Sei sicuro di volerla eliminare?", "Elimina");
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
      pushToast("Errore durante l'eliminazione della pagina: " + error.message, "error");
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
      pushToast("Errore durante il ripristino della pagina: " + error.message, "error");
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
        pushToast("Errore nel salvataggio delle tasche: " + error.message, "error");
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
        pushToast("Errore nel salvataggio delle pagine: " + error.message, "error");
        return reload();
      });
  }

  const handleCreateFolderPrompt = async () => {
    const name = await promptText("Nuova Cartella", "", "Inserisci il nome della cartella");
    if (!name || !name.trim()) return;
    try {
      await api.createFolder(name.trim());
      await reload();
      pushToast("Cartella creata", "success");
    } catch (e) {
      pushToast("Errore nella creazione della cartella: " + e.message, "error");
    }
  };

  const handleRenameFolderPrompt = async (folder) => {
    const name = await promptText("Rinomina Cartella", folder.name, "Nuovo nome");
    if (!name || !name.trim() || name.trim() === folder.name) return;
    try {
      await api.renameFolder(folder.id, name.trim());
      await reload();
      pushToast("Cartella rinominata", "success");
    } catch (e) {
      pushToast("Errore nel rinominare la cartella: " + e.message, "error");
    }
  };

  const handleDeleteFolderConfirm = async (folderId) => {
    const ok = await confirmAction("Sei sicuro di voler eliminare questa cartella? Le carte contenute NON verranno eliminate.", "Elimina");
    if (!ok) return;
    try {
      await api.deleteFolder(folderId);
      if (selectedModalFolder === folderId) setSelectedModalFolder("all");
      if (selectedSidebarFolder === folderId) setSelectedSidebarFolder("all");
      await reload();
      pushToast("Cartella eliminata", "success");
    } catch (e) {
      pushToast("Errore nell'eliminazione della cartella: " + e.message, "error");
    }
  };

  const filteredSidebarCards = useMemo(() => {
    let filtered = library.filter((card) => {
      if (selectedSidebarFolder === "all") return true;
      if (selectedSidebarFolder === "none") return !card.folderId;
      return card.folderId === selectedSidebarFolder;
    });
    const query = sidebarSearchQuery.trim().toLowerCase();
    if (query) filtered = filtered.filter((card) => card.name?.toLowerCase().includes(query));
    return sortCards(filtered, librarySort);
  }, [library, selectedSidebarFolder, sidebarSearchQuery, librarySort]);

  const filteredModalCards = useMemo(() => {
    let filtered = library.filter((card) => {
      if (selectedModalFolder === "all") return true;
      if (selectedModalFolder === "none") return !card.folderId;
      return card.folderId === selectedModalFolder;
    });
    const query = librarySearchQuery.trim().toLowerCase();
    if (query) filtered = filtered.filter((card) => card.name?.toLowerCase().includes(query));
    return sortCards(filtered, librarySort);
  }, [library, selectedModalFolder, librarySearchQuery, librarySort]);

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

  const folderCounts = useMemo(() => {
    const counts = new Map();
    let unfiled = 0;
    for (const card of library) {
      if (card.folderId) counts.set(card.folderId, (counts.get(card.folderId) ?? 0) + 1);
      else unfiled += 1;
    }
    return { counts, unfiled };
  }, [library]);

  const libraryValueAll = useMemo(() => sumCardPrices(library), [library]);
  const libraryValueSidebar = useMemo(() => sumCardPrices(filteredSidebarCards), [filteredSidebarCards]);
  const libraryValueModal = useMemo(() => sumCardPrices(filteredModalCards), [filteredModalCards]);

  const handleBatchMoveCards = async (folderId) => {
    const targetFolder = folderId === "none" ? null : folderId;
    const updates = [...selectedCardsInModal].map((id) => ({ id, folderId: targetFolder }));
    try {
      await api.updateLibraryBatch(updates);
      setSelectedCardsInModal(new Set());
      await reload();
      pushToast("Carte spostate", "success");
    } catch (error) {
      pushToast("Errore nello spostamento delle carte: " + error.message, "error");
    }
  };

  const handleBatchDeleteCards = async () => {
    const confirmed = await confirmAction(
      `Sei sicuro di voler eliminare ${selectedCardsInModal.size} carte dalla libreria? Verranno rimosse anche da tutte le tasche.`,
      "Elimina"
    );
    if (!confirmed) return;
    try {
      await api.deleteCards([...selectedCardsInModal]);
      setSelectedCardsInModal(new Set());
      await reload();
      pushToast("Carte eliminate", "success");
    } catch (error) {
      pushToast("Errore nell'eliminazione delle carte: " + error.message, "error");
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
      pushToast("Errore durante lo scaricamento dell'immagine: " + error.message, "error");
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
      await reload();
    } catch (error) {
      pushToast("Errore nella sostituzione dell'immagine: " + error.message, "error");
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
      await reload();
    } catch (error) {
      pushToast("Errore nella sostituzione dell'immagine: " + error.message, "error");
    } finally {
      setIsSavingCard(false);
    }
  };

  const handleSaveCardDetails = async (event) => {
    if (event) event.preventDefault();
    if (!editingCard) return;
    const cardUrl = editingCardForm.cardUrl.trim();
    if (cardUrl && !isValidHttpUrl(cardUrl)) {
      pushToast("Inserisci un URL http o https valido", "error");
      return;
    }
    setIsSavingCard(true);
    try {
      await api.updateLibraryCard(editingCard.id, {
        name: editingCardForm.name,
        cardUrl: cardUrl || null,
        language: editingCardForm.language || "-",
        folderId: editingCardForm.folderId || null,
        description: editingCardForm.description || "",
        lowPrice: editingCardForm.lowPrice !== "" && editingCardForm.lowPrice !== null
          ? parseFloat(editingCardForm.lowPrice)
          : null,
        condition: editingCardForm.condition || "-",
      });
      setEditingCard(null);
      await reload();
      pushToast("Dettagli salvati", "success");
    } catch (error) {
      pushToast("Errore nel salvataggio dei dettagli della carta: " + error.message, "error");
    } finally {
      setIsSavingCard(false);
    }
  };

  function resolveUploadFolder(folderId) {
    if (folderId !== undefined) return folderId;
    const selected = showLibraryModal ? selectedModalFolder : selectedSidebarFolder;
    return selected !== "all" && selected !== "none" ? selected : null;
  }

  async function handleUploadMultiple(fileList, folderId) {
    const files = Array.from(fileList || []).filter((file) => file.type.startsWith("image/"));
    if (files.length === 0) return;
    try {
      const cards = await api.uploadFiles(files, resolveUploadFolder(folderId));
      await reload();
      pushToast(`${cards.length} carte caricate`, "success");
    } catch (error) {
      pushToast("Errore nel caricamento delle carte: " + error.message, "error");
    }
  }

  async function handleDeleteCard(cardId) {
    const card = libraryById.get(cardId);
    const confirmed = await confirmAction(`Eliminare la carta "${card?.name || ""}"? Verrà rimossa anche da tutte le tasche.`, "Elimina");
    if (!confirmed) return;
    try {
      await api.deleteCard(cardId);
      await reload();
      pushToast("Carta eliminata", "success");
    } catch (error) {
      pushToast("Errore nell'eliminazione della carta: " + error.message, "error");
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

  // --- Render ---
  if (loading) {
    return <div className="app" style={{ alignItems: "center", justifyContent: "center" }}><p style={{ color: "var(--text-3)" }}>Caricamento...</p></div>;
  }
  if (loadError) {
    return (
      <div className="app" style={{ alignItems: "center", justifyContent: "center", gap: "12px" }}>
        <p style={{ color: "var(--danger)" }}>Impossibile caricare i dati: {loadError}</p>
        <button className="btn btn-primary" onClick={() => { setLoading(true); reload(); }}>Riprova</button>
      </div>
    );
  }

  return (
    <div className="app">
      {/* Undo Notification Banner */}
      {showUndoBanner && undoDetails && (
        <div className="undo-banner">
          <div className="undo-banner-text">
            <IconUndo />
            <span>Importazione completata! Aggiunti {undoDetails.addedBindersCount} album e {undoDetails.addedCardsCount} carte.</span>
          </div>
          <div className="undo-banner-actions">
            <button className="btn-undo" onClick={handleUndoImport}>Annulla (Undo)</button>
            <button className="btn-undo-dismiss" onClick={handleDismissUndo} title="Chiudi">&times;</button>
          </div>
        </div>
      )}

      {/* Dynamic Antigravity Space Background */}
      <div className="antigravity-bg">
        <div className="space-dust" />
        <div className="glow-blob blob-1" />
        <div className="glow-blob blob-2" />
        <div className="glow-blob blob-3" />
        <div className="glow-blob blob-4" />
        <div className="interactive-glow" />
      </div>

      {/* === Sidebar === */}
      <div className={"sidebar" + (showLeftSidebar ? "" : " collapsed")}>
        <div className="sidebar-header">
          <div className="sidebar-logo-container">
            <div className="sidebar-logo" onClick={() => setShowAbout(true)} title="Informazioni su Grideko" style={{ cursor: "pointer" }}>
              <img 
                src="/logo.jpg" 
                alt="Grideko" 
                style={{ 
                  width: "24px", 
                  height: "24px", 
                  borderRadius: "50%", 
                  marginRight: "6px", 
                  objectFit: "cover" 
                }} 
              />
              <span>Grideko</span>
            </div>
            <button 
              className="sidebar-toggle-btn" 
              onClick={() => setShowLeftSidebar(!showLeftSidebar)}
              title={showLeftSidebar ? "Riduci sidebar" : "Espandi sidebar"}
            >
              {showLeftSidebar ? <IconChevL /> : <IconChevR />}
            </button>
          </div>
        </div>
        <div className="sidebar-body">
          <div className="section-label">
            Raccoglitori
            <button className="btn btn-sm" onClick={() => setShowModal(true)}>
              <IconPlus /> Nuovo
            </button>
          </div>
          <div className="binder-list">
            {binders.length === 0 && (
              <div className="empty">
                <div className="empty-title">Nessun raccoglitore</div>
                <div className="empty-desc">Crea il tuo primo raccoglitore per iniziare.</div>
              </div>
            )}
            {binders.map((b) => (
              <div
                key={b.id}
                className={"binder-item" + (activeId === b.id ? " active" : "")}
                onClick={() => { setActiveId(b.id); setPageIdx(0); }}
              >
                <div style={{ minWidth: 0 }}>
                  <div className="binder-item-name">{b.name}</div>
                  <div className="binder-item-meta">{b.cols}x{b.rows} - {b.pages.length} pag.</div>
                </div>
                <div className="binder-item-actions" onClick={(ev) => ev.stopPropagation()}>
                  <button
                    className="binder-item-del"
                    onClick={() => handleDuplicateBinder(b)}
                    title="Duplica"
                  >
                    <IconCopy />
                  </button>
                  <button
                    className="binder-item-del"
                    onClick={() => handleRenameBinder(b)}
                    title="Rinomina"
                  >
                    <IconEdit />
                  </button>
                  <button
                    className="binder-item-del"
                    onClick={() => handleDeleteBinder(b.id)}
                    title="Elimina"
                  >
                    <IconTrash />
                  </button>
                </div>
              </div>
            ))}
          </div>

          {/* Recently Deleted section */}
          {recentlyDeleted.length > 0 && (
            <div style={{ marginTop: "24px" }}>
              <div className="section-label">Eliminati di Recente</div>
              <div className="deleted-list">
                {recentlyDeleted.map((b) => (
                  <div key={b.id} className="deleted-item">
                    <div style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1 }}>
                      <div className="deleted-item-name" title={b.name}>{b.name}</div>
                      <div className="deleted-item-meta">
                        {b.cols}x{b.rows} - {b.deletedAt ? new Date(b.deletedAt).toLocaleDateString("it-IT", { hour: "2-digit", minute: "2-digit" }) : ""}
                      </div>
                    </div>
                    <div className="deleted-item-actions">
                      <button 
                        className="btn-restore" 
                        onClick={() => handleRestoreBinder(b.id)}
                        title="Ripristina raccoglitore"
                      >
                        <IconRestore />
                      </button>
                      <button 
                        className="btn-perm-delete" 
                        onClick={() => handlePermanentlyDeleteBinder(b.id)}
                        title="Elimina definitivamente"
                      >
                        <IconTrash />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
          {/* Gestione Dati section */}
          <div style={{ marginTop: "24px", paddingTop: "16px", borderTop: "1px solid var(--border)" }}>
            <div className="section-label">Gestione Dati</div>
            <div style={{ display: "flex", gap: "8px" }}>
              <button 
                className="btn btn-sm" 
                style={{ flex: 1, justifyContent: "center", gap: "4px" }}
                onClick={handleExportBackup}
                title="Esporta tutti i dati in un file ZIP"
              >
                <IconDownload /> Esporta
              </button>
              <button 
                className="btn btn-sm" 
                style={{ flex: 1, justifyContent: "center", gap: "4px" }}
                onClick={() => backupFileRef.current?.click()}
                title="Importa dati da un file di backup ZIP"
              >
                <IconUpload /> Importa
              </button>
            </div>
            <input 
              type="file" 
              ref={backupFileRef} 
              style={{ display: "none" }} 
              accept=".zip" 
              onChange={handleImportBackup} 
            />
          </div>
        </div>

        {/* Sidebar Footer with Theme Toggle */}
        <div className="sidebar-footer">
          <span style={{ fontSize: "11px", fontWeight: "500", color: "var(--text-2)" }}>Tema</span>
          <button 
            className="theme-toggle-btn" 
            onClick={toggleTheme}
            title={theme === "dark" ? "Passa al tema chiaro" : "Passa al tema scuro"}
          >
            {theme === "dark" ? <IconSun /> : <IconMoon />}
          </button>
        </div>
      </div>

      {/* === Workspace === */}
      <div className="workspace">
        {binder ? (
          <>
            <div className="workspace-header">
              <div style={{ display: "flex", alignItems: "center" }}>
                <span className="workspace-title">{binder.name}</span>
                <span className="workspace-meta">{binder.cols}x{binder.rows} - {pages.length} pagine</span>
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
                    title="Annulla eliminazione pagina"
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
                  background: pricingActive ? "rgba(59, 130, 246, 0.12)" : "rgba(255, 255, 255, 0.05)", 
                  border: pricingActive ? "1px solid rgba(59, 130, 246, 0.25)" : "1px solid rgba(255, 255, 255, 0.1)", 
                  color: pricingActive ? "var(--accent)" : "var(--text-3)", 
                  padding: "0 12px", 
                  borderRadius: "99px",
                  height: "28px",
                  display: "flex",
                  alignItems: "center"
                }}>
                  Valore Stimato: {pricingActive ? `${binderValue.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €` : "disattivato"}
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
                  <span style={{ fontSize: "11px", fontWeight: "600", color: "var(--text-3)" }}>Prezzi:</span>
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
                  title="Aggiorna i prezzi delle carte aggiunte dalla ricerca online"
                >
                  <IconRefresh /> Aggiorna Prezzi
                </button>

                {/* Share Binder Button */}
                <button 
                  className="btn btn-sm"
                  style={{ display: "flex", alignItems: "center", height: "28px", gap: "4px" }}
                  onClick={handleSharePdf}
                  disabled={pages.length === 0 || pdfState.isGenerating}
                  title="Condividi album come PDF"
                >
                  <IconShare /> Condividi
                </button>

                {/* Zoom Popover Toggle */}
                <div className="header-popover-wrapper" style={{ position: "relative" }}>
                  <button 
                    className={"btn btn-icon" + (activePopover === "zoom" ? " active" : "")} 
                    style={{ width: "28px", height: "28px" }}
                    onClick={() => setActivePopover(activePopover === "zoom" ? null : "zoom")}
                    title="Regola Zoom"
                  >
                    <IconZoom />
                  </button>
                  {activePopover === "zoom" && (
                    <div className="header-popover">
                      <div className="popover-title">Zoom Album</div>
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
                    title="Colore Copertina"
                  >
                    <IconPalette />
                  </button>
                  {activePopover === "color" && (
                    <div className="header-popover" style={{ minWidth: "120px" }}>
                      <div className="popover-title">Copertina</div>
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "8px", padding: "4px 0" }}>
                        {COLOR_PRESETS.map((p) => (
                          <button 
                            key={p.value} 
                            type="button"
                            className={"color-dot" + ((binder.color || "#0a0a0c") === p.value ? " active" : "")} 
                            style={{ background: p.value, width: "22px", height: "22px", margin: "auto" }}
                            onClick={() => handleUpdateBinderColor(binder.id, p.value)}
                            title={p.name}
                          />
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* Add Page Button */}
                <button className="btn btn-sm btn-primary" onClick={handleAddPage}>
                  <IconPlus /> Pagina
                </button>
              </div>
            </div>
            <div className="workspace-body" style={{ "--zoom": zoom, "--cols": binder.cols, "--rows": binder.rows }}>
              <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
                <div className="binder-scale-container">
                  <div className="binder-scale-content">
                    <div className="binder-frame" style={{ "--binder-color": binder.color || "#0f0f11" }}>
                      <div className="binder-texture-overlay" />
                      <div className="binder-zipper-teeth" />
                      <div className="binder-stitching" />
                      <div className="binder-zipper-puller" />
                      {renderPageOrPlaceholder(bgLeftPage)}
                      <div className="binder-spine" />
                      {renderPageOrPlaceholder(bgRightPage, true)}
                      {flipState.isFlipping && (
                        <div className={`flipping-page-wrapper flip-${flipState.direction}`}>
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
                        `Pag. ${leftPage.pageNumber} - ${rightPage.pageNumber}`
                      ) : leftPage ? (
                        `Pag. ${leftPage.pageNumber}`
                      ) : rightPage ? (
                        `Pag. ${rightPage.pageNumber}`
                      ) : (
                        "Copertina"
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
              <div className="empty-title">Seleziona o crea un raccoglitore</div>
              <div className="empty-desc">Usa il pannello laterale per iniziare.</div>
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
      <div className={"library-panel" + (showRightSidebar ? "" : " collapsed")}>
        <div className="library-header">
          <div className="library-header-container">
            <div className="library-title-container">
              <IconLibrary /> <span>Libreria Carte</span>
            </div>
            <button 
              className="sidebar-toggle-btn" 
              onClick={() => setShowRightSidebar(!showRightSidebar)}
              title={showRightSidebar ? "Riduci libreria" : "Espandi libreria"}
            >
              {showRightSidebar ? <IconChevR /> : <IconChevL />}
            </button>
          </div>
        </div>
        <div className="library-body">
          {showRightSidebar && (
            <div className="library-controls">
              {/* Search bar */}
              <div className="library-search-wrapper">
                <IconSearch />
                <input
                  type="text"
                  className="library-search-input"
                  placeholder="Cerca nella libreria..."
                  value={sidebarSearchQuery}
                  onChange={e => setSidebarSearchQuery(e.target.value)}
                />
                {sidebarSearchQuery && (
                  <button 
                    className="library-search-clear" 
                    onClick={() => setSidebarSearchQuery("")}
                    title="Cancella ricerca"
                  >
                    &times;
                  </button>
                )}
              </div>

              {/* Action buttons */}
              <div className="library-actions-row">
                <button 
                  className="library-action-btn library-action-btn-primary" 
                  onClick={() => setShowLibraryModal(true)}
                >
                  <IconLibrary /> Gestisci
                </button>
                <button 
                  className="library-action-btn" 
                  onClick={() => setShowSearchModal(true)}
                  title="Cerca Online"
                >
                  <IconGlobe /> Online
                </button>
              </div>

              {/* Folder filter + Pricing toggle row */}
              <div className="library-filter-row">
                <select
                  className="library-folder-select"
                  value={selectedSidebarFolder}
                  onChange={e => setSelectedSidebarFolder(e.target.value)}
                >
                  <option value="all">Tutte le carte</option>
                  <option value="none">Senza cartella</option>
                  {folders.map(f => (
                    <option key={f.id} value={f.id}>{f.name}</option>
                  ))}
                </select>
                <select
                  className="library-folder-select"
                  value={librarySort}
                  onChange={e => setLibrarySort(e.target.value)}
                  title="Ordina carte"
                >
                  <option value="recent">Più recenti</option>
                  <option value="name">Nome (A-Z)</option>
                  <option value="priceDesc">Prezzo (alto)</option>
                  <option value="priceAsc">Prezzo (basso)</option>
                </select>
                <div className="library-pricing-toggle">
                  <span className="library-pricing-label">€</span>
                  <button
                    className={"library-pricing-btn" + (pricingActive ? " active" : "")}
                    onClick={() => setPricingActive(!pricingActive)}
                    title={pricingActive ? "Nascondi prezzi" : "Mostra prezzi"}
                  >
                    {pricingActive ? "On" : "Off"}
                  </button>
                </div>
              </div>

              {/* Value summary (compact) */}
              {pricingActive && (
                <div className="library-value-summary">
                  <div className="library-value-row">
                    <span>Totale</span>
                    <span className="library-value-amount">
                      {libraryValueAll.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                    </span>
                  </div>
                  {selectedSidebarFolder !== "all" && (
                    <div className="library-value-row">
                      <span>Filtrato</span>
                      <span className="library-value-amount library-value-accent">
                        {libraryValueSidebar.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* Card count */}
              <div className="library-card-count">
                {filteredSidebarCards.length} {filteredSidebarCards.length === 1 ? "carta" : "carte"}
              </div>
            </div>
          )}

          {showRightSidebar && (
            <div
              className={"dropzone"}
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add("active"); }}
              onDragLeave={(e) => e.currentTarget.classList.remove("active")}
              onDrop={(e) => {
                e.preventDefault();
                e.currentTarget.classList.remove("active");
                if (e.dataTransfer.files?.length) handleUploadMultiple(e.dataTransfer.files);
              }}
              style={{ margin: "0 0 10px 0" }}
            >
              <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { if (e.target.files?.length) handleUploadMultiple(e.target.files); e.target.value = ""; }} />
              <IconUpload />
              <div className="dropzone-label">Trascina o clicca per caricare</div>
              <div className="dropzone-sub">Supporta più immagini e Ctrl+V / Cmd+V</div>
            </div>
          )}

          <div className="card-grid">
            {filteredSidebarCards.map((card) => (
              <div
                key={card.id}
                className="card-thumb"
                draggable
                onDragStart={(e) => onLibraryDragStart(e, card.id)}
                onClick={() => {
                  if (card.cardUrl) {
                    if (isValidHttpUrl(card.cardUrl)) window.open(card.cardUrl, "_blank", "noopener,noreferrer");
                  }
                }}
                style={{ cursor: card.cardUrl ? "pointer" : "grab" }}
              >
                <img src={card.imagePath} alt={card.name} loading="lazy" />
                
                {/* Card name overlay at bottom */}
                <div className="card-thumb-name">{card.name}</div>

                {/* Actions overlay at the top, visible on hover */}
                <div className="card-thumb-top-actions" onClick={e => e.stopPropagation()}>
                  <button 
                    onClick={() => handleEditCardDetails(card)} 
                    className="card-action-btn-mini"
                    title="Dettagli"
                  >
                    Info
                  </button>
                  <button 
                    onClick={() => handleDeleteCard(card.id)} 
                    className="card-action-btn-mini-danger"
                    title="Elimina"
                  >
                    Elimina
                  </button>
                </div>

                {pricingActive && (
                  <div className="card-thumb-price-badge">
                    {cardPrice(card) !== null ? `${cardPrice(card).toFixed(2)} €` : "..."}
                  </div>
                )}
                {pricingActive && card.language && card.language !== "-" && (
                  <div className="card-thumb-lang-badge">
                    {card.language}
                  </div>
                )}
              </div>
            ))}
          </div>
          {filteredSidebarCards.length === 0 && (
            <div className="empty" style={{ padding: "24px 8px" }}>
              <div className="empty-desc">{sidebarSearchQuery.trim() ? "Nessuna carta trovata per questa ricerca." : "Nessuna carta in questa visualizzazione. Carica delle immagini o seleziona un'altra cartella."}</div>
            </div>
          )}
        </div>
      </div>

      {showAbout && <AboutModal onClose={() => setShowAbout(false)} />}

      {/* === Modal === */}
      {showModal && <CreateModal onClose={() => setShowModal(false)} onCreate={handleCreateBinder} />}

      {/* === Selective Export Modal === */}
      {showExportModal && (
        <div className="liquid-glass-backdrop" onClick={() => setShowExportModal(false)}>
          <div className="liquid-glass-modal" style={{ maxWidth: "550px", height: "auto", maxHeight: "90vh" }} onClick={(e) => e.stopPropagation()}>
            <div className="liquid-glass-header">
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <IconDownload />
                <h2>Esporta Dati</h2>
              </div>
              <button 
                className="liquid-glass-close-btn" 
                onClick={() => setShowExportModal(false)}
                title="Chiudi"
              >
                &times;
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "16px", margin: "10px 0" }}>
              <p style={{ fontSize: "13px", color: "var(--text-2)", lineHeight: "1.4" }}>
                Scegli se esportare l'intera collezione o se selezionare album specifici da salvare in un file ZIP.
              </p>

              <div className="option-card-grid">
                <div 
                  className={`option-card ${exportType === "all" ? "active" : ""}`}
                  onClick={() => setExportType("all")}
                >
                  <span className="option-card-title">Intera Collezione</span>
                  <span className="option-card-desc">Esporta tutti i raccoglitori, le carte, le cartelle e i file multimediali associati.</span>
                </div>
                <div 
                  className={`option-card ${exportType === "selected" ? "active" : ""}`}
                  onClick={() => setExportType("selected")}
                >
                  <span className="option-card-title">Seleziona Album</span>
                  <span className="option-card-desc">Scegli quali raccoglitori includere nell'esportazione. Le carte non collegate verranno escluse.</span>
                </div>
              </div>

              {exportType === "selected" && (
                <div className="selection-container">
                  <div className="selection-header">
                    <span style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", color: "var(--text-3)" }}>
                      Elenco Album ({selectedExportBinders.size}/{binders.length})
                    </span>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button 
                        className="btn-text" 
                        style={{ fontSize: "11px", background: "none", border: "none", color: "var(--accent-text || #6366f1)", cursor: "pointer" }}
                        onClick={() => setSelectedExportBinders(new Set(binders.map(b => b.id)))}
                      >
                        Seleziona Tutti
                      </button>
                      <button 
                        className="btn-text" 
                        style={{ fontSize: "11px", background: "none", border: "none", color: "var(--text-3)", cursor: "pointer" }}
                        onClick={() => setSelectedExportBinders(new Set())}
                      >
                        Deseleziona Tutti
                      </button>
                    </div>
                  </div>
                  <div className="selection-list">
                    {binders.length === 0 ? (
                      <div className="selection-empty">Nessun album disponibile.</div>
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
                              {b.pages ? b.pages.reduce((acc, p) => acc + (p.slots ? Object.values(p.slots).filter(Boolean).length : 0), 0) : 0} carte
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
                Annulla
              </button>
              <button 
                className="btn btn-primary" 
                onClick={executeExportBackup}
                disabled={exportType === "selected" && selectedExportBinders.size === 0}
              >
                <IconDownload /> Avvia Esportazione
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
                <h2>Anteprima Importazione</h2>
              </div>
              <button 
                className="liquid-glass-close-btn" 
                onClick={() => setShowImportPreviewModal(false)}
                title="Chiudi"
              >
                &times;
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "16px", margin: "10px 0" }}>
              <p style={{ fontSize: "13px", color: "var(--text-2)", lineHeight: "1.4" }}>
                Il file di backup contiene un totale di <strong>{importPreviewData.totalCards}</strong> carte nella libreria. 
                Scegli se importare tutto o se selezionare album specifici. L'importazione estenderà i dati correnti senza sovrascriverli.
              </p>

              <div className="option-card-grid">
                <div 
                  className={`option-card ${importType === "all" ? "active" : ""}`}
                  onClick={() => setImportType("all")}
                >
                  <span className="option-card-title">Importa Tutto</span>
                  <span className="option-card-desc">Importa l'intera collezione ({importPreviewData.binders.length} album e {importPreviewData.totalCards} carte).</span>
                </div>
                <div 
                  className={`option-card ${importType === "selected" ? "active" : ""}`}
                  onClick={() => setImportType("selected")}
                >
                  <span className="option-card-title">Seleziona Album</span>
                  <span className="option-card-desc">Scegli quali raccoglitori del backup vuoi importare nel database locale.</span>
                </div>
              </div>

              {importType === "selected" && (
                <div className="selection-container">
                  <div className="selection-header">
                    <span style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", color: "var(--text-3)" }}>
                      Album da importare ({selectedImportBinders.size}/{importPreviewData.binders.length})
                    </span>
                    <div style={{ display: "flex", gap: "8px" }}>
                      <button 
                        className="btn-text" 
                        style={{ fontSize: "11px", background: "none", border: "none", color: "var(--accent-text || #6366f1)", cursor: "pointer" }}
                        onClick={() => setSelectedImportBinders(new Set(importPreviewData.binders.map(b => b.id)))}
                      >
                        Seleziona Tutti
                      </button>
                      <button 
                        className="btn-text" 
                        style={{ fontSize: "11px", background: "none", border: "none", color: "var(--text-3)", cursor: "pointer" }}
                        onClick={() => setSelectedImportBinders(new Set())}
                      >
                        Deseleziona Tutti
                      </button>
                    </div>
                  </div>
                  <div className="selection-list">
                    {importPreviewData.binders.length === 0 ? (
                      <div className="selection-empty">Nessun album trovato nel backup.</div>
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
                            <span className="selection-row-count">{b.cardsCount} carte</span>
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
                Annulla
              </button>
              <button 
                className="btn btn-primary" 
                onClick={executeImportBackup}
                disabled={importType === "selected" && selectedImportBinders.size === 0}
              >
                Conferma Importazione (Aggiungi {importType === "selected" ? selectedImportBinders.size : importPreviewData.binders.length} album)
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
          addedCardIds={linkingCard ? new Set() : addedCardIds}
          linkingName={linkingCard?.name ?? null}
          onQueryChange={setSearchQuery}
          onGameChange={(game, language) => { setSearchGame(game); setSearchLanguage(language); setSearchResults([]); }}
          onLanguageChange={setSearchLanguage}
          onSearch={handleSearchOnline}
          onClose={closeSearch}
          onAdd={linkingCard ? handleLinkOnlineCard : handleDownloadOnlineCard}
        />
      )}

      {/* === Pocket Selection Modal === */}
      {selectedPocket && (
        <PocketModal
          pocket={selectedPocket}
          binder={binder}
          libraryById={libraryById}
          folders={folders}
          onClose={() => setSelectedPocket(null)}
          onUpdateSlots={handleUpdateSlots}
          onUploadFile={api.uploadFile}
          reloadState={() => reload()}
          onError={(message) => pushToast(message, "error")}
        />
      )}

      {/* === PDF Generation Progress Modal === */}
      {pdfState.isGenerating && (
        <div className="modal-backdrop" style={{ zIndex: 999 }}>
          <div className="modal" style={{ maxWidth: "340px", width: "100%", padding: "28px", display: "flex", flexDirection: "column", gap: "16px" }}>
            <h3 style={{ margin: 0, fontSize: "16px", fontWeight: "600", color: "var(--text)" }}>Esportazione PDF</h3>
            <div style={{ display: "flex", alignItems: "center", gap: "16px" }}>
              <div className="pdf-spinner" />
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: "13px", fontWeight: "500", color: "var(--text)" }}>
                  Generazione album in corso...
                </div>
                <div style={{ fontSize: "11px", color: "var(--text-3)", marginTop: "2px" }}>
                  Pagina {pdfState.progress} di {pdfState.total}
                </div>
              </div>
            </div>
            <div style={{ background: "var(--border)", borderRadius: "4px", height: "8px", overflow: "hidden" }}>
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

      {/* === Liquid Glass Library Modal === */}
      {showLibraryModal && (
        <div className="liquid-glass-backdrop" onClick={(e) => { if (e.target === e.currentTarget) setShowLibraryModal(false); }}>
          <div className="liquid-glass-modal" style={{ maxWidth: "1100px", width: "95vw", height: "85vh", maxHeight: "800px", display: "flex", flexDirection: "column" }}>
            <div className="liquid-glass-header">
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <IconLibrary />
                <h2>Gestione Libreria Carte</h2>
              </div>
              <button 
                className="liquid-glass-close-btn" 
                onClick={() => setShowLibraryModal(false)}
                title="Chiudi"
              >
                &times;
              </button>
            </div>
            
            <div style={{ display: "flex", flex: 1, overflow: "hidden", minHeight: 0 }}>
              {/* Modal Left Sidebar: Folders */}
              <div style={{
                width: "220px",
                borderRight: "1px solid rgba(255, 255, 255, 0.08)",
                paddingRight: "16px",
                display: "flex",
                flexDirection: "column",
                gap: "12px",
                overflowY: "auto",
                minWidth: "180px"
              }}>
                <div style={{ fontSize: "11px", fontWeight: "700", textTransform: "uppercase", letterSpacing: "0.5px", color: "var(--text-3)" }}>
                  Cartelle
                </div>
                
                {/* Standard Views */}
                <div style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
                  <button 
                    className={`folder-item-btn ${selectedModalFolder === "all" ? "active" : ""}`}
                    onClick={() => setSelectedModalFolder("all")}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      padding: "8px 12px",
                      borderRadius: "8px",
                      border: "none",
                      background: selectedModalFolder === "all" ? "rgba(255,255,255,0.08)" : "transparent",
                      color: selectedModalFolder === "all" ? "var(--text-1)" : "var(--text-2)",
                      cursor: "pointer",
                      textAlign: "left",
                      fontSize: "12.5px"
                    }}
                  >
                    <IconFolderOpen /> Tutte le carte ({library.length})
                  </button>
                  <button 
                    className={`folder-item-btn ${selectedModalFolder === "none" ? "active" : ""}`}
                    onClick={() => setSelectedModalFolder("none")}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      padding: "8px 12px",
                      borderRadius: "8px",
                      border: "none",
                      background: selectedModalFolder === "none" ? "rgba(255,255,255,0.08)" : "transparent",
                      color: selectedModalFolder === "none" ? "var(--text-1)" : "var(--text-2)",
                      cursor: "pointer",
                      textAlign: "left",
                      fontSize: "12.5px"
                    }}
                  >
                    <IconFolder /> Senza Cartella ({folderCounts.unfiled})
                  </button>
                </div>
                
                <hr style={{ border: "none", borderTop: "1px solid rgba(255, 255, 255, 0.08)", margin: "4px 0" }} />
                
                {/* Custom Folders */}
                <div style={{ display: "flex", flexDirection: "column", gap: "4px", flex: 1 }}>
                  {folders.map(f => {
                    const count = folderCounts.counts.get(f.id) ?? 0;
                    return (
                      <div 
                        key={f.id}
                        className={`folder-item-row ${selectedModalFolder === f.id ? "active" : ""}`}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "4px 8px 4px 12px",
                          borderRadius: "8px",
                          background: selectedModalFolder === f.id ? "rgba(255,255,255,0.08)" : "transparent",
                        }}
                      >
                        <button
                          onClick={() => setSelectedModalFolder(f.id)}
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            border: "none",
                            background: "transparent",
                            color: selectedModalFolder === f.id ? "var(--text-1)" : "var(--text-2)",
                            cursor: "pointer",
                            textAlign: "left",
                            fontSize: "12.5px",
                            flex: 1,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                            padding: "4px 0"
                          }}
                        >
                          <IconFolder /> {f.name} ({count})
                        </button>
                        
                        <div className="folder-actions" style={{ display: "flex", gap: "2px" }}>
                          <button 
                            onClick={(e) => { e.stopPropagation(); handleRenameFolderPrompt(f); }}
                            style={{ background: "transparent", border: "none", color: "var(--text-3)", cursor: "pointer", padding: "4px", fontSize: "11px" }}
                            title="Rinomina"
                          >
                            ✏️
                          </button>
                          <button 
                            onClick={(e) => { e.stopPropagation(); handleDeleteFolderConfirm(f.id); }}
                            style={{ background: "transparent", border: "none", color: "var(--danger)", cursor: "pointer", padding: "4px", fontSize: "11px" }}
                            title="Elimina cartella"
                          >
                            🗑️
                          </button>
                        </div>
                      </div>
                    );
                  })}
                  {folders.length === 0 && (
                    <div style={{ fontSize: "11px", color: "var(--text-3)", textAlign: "center", padding: "12px 0", fontStyle: "italic" }}>
                      Nessuna cartella creata
                    </div>
                  )}
                </div>
                
                {/* Valore Folder counter */}
                <div style={{
                  padding: "12px",
                  borderRadius: "10px",
                  background: "rgba(255,255,255,0.02)",
                  border: "1px solid rgba(255,255,255,0.06)",
                  display: "flex",
                  flexDirection: "column",
                  gap: "8px",
                  marginTop: "auto"
                }}>
                  <div style={{ 
                    display: "flex", 
                    justifyContent: "space-between", 
                    alignItems: "center",
                    borderBottom: "1px dashed rgba(255, 255, 255, 0.06)",
                    paddingBottom: "6px"
                  }}>
                    <div style={{ fontSize: "10px", fontWeight: "600", textTransform: "uppercase", color: "var(--text-3)", letterSpacing: "0.5px" }}>
                      Valore Stimato
                    </div>
                    <div style={{ display: "flex", gap: "8px", fontSize: "11px" }}>
                      <label style={{ display: "flex", alignItems: "center", gap: "3px", cursor: "pointer", color: "var(--text-1)" }}>
                        <input 
                          type="radio" 
                          name="modalPricingActive" 
                          checked={!pricingActive} 
                          onChange={() => setPricingActive(false)} 
                          style={{ accentColor: "var(--accent)", margin: 0 }} 
                        /> Off
                      </label>
                      <label style={{ display: "flex", alignItems: "center", gap: "3px", cursor: "pointer", color: "var(--text-1)" }}>
                        <input 
                          type="radio" 
                          name="modalPricingActive" 
                          checked={pricingActive} 
                          onChange={() => setPricingActive(true)} 
                          style={{ accentColor: "var(--accent)", margin: 0 }} 
                        /> On
                      </label>
                    </div>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "var(--text-2)" }}>
                      <span>Libreria Totale:</span>
                      <span style={{ fontWeight: "700", color: "var(--text-1)" }}>
                        {pricingActive ? `${libraryValueAll.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €` : "disattivato"}
                      </span>
                    </div>
                    {selectedModalFolder !== "all" && (
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "var(--text-2)" }}>
                        <span>Cartella corr.:</span>
                        <span style={{ fontWeight: "700", color: "var(--accent)" }}>
                          {pricingActive ? `${libraryValueModal.toLocaleString("it-IT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €` : "disattivato"}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Create Folder Button */}
                <button 
                  onClick={handleCreateFolderPrompt}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: "6px",
                    padding: "8px 12px",
                    borderRadius: "8px",
                    background: "rgba(59, 130, 246, 0.1)",
                    border: "1px solid rgba(59, 130, 246, 0.2)",
                    color: "var(--accent)",
                    cursor: "pointer",
                    fontSize: "12px",
                    fontWeight: "600",
                    marginTop: "8px"
                  }}
                >
                  <IconPlus /> Nuova Cartella
                </button>
              </div>
              
              {/* Modal Right Main Area: Cards Grid */}
              <div style={{
                flex: 1,
                paddingLeft: "20px",
                display: "flex",
                flexDirection: "column",
                gap: "16px",
                overflow: "hidden"
              }}>
                {/* Top Action Bar */}
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: "10px" }}>
                  {/* Search inside library */}
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", flex: 1, maxWidth: "320px" }}>
                    <input 
                      type="text" 
                      placeholder="Cerca nella tua libreria..."
                      value={librarySearchQuery}
                      onChange={e => setLibrarySearchQuery(e.target.value)}
                      style={{
                        width: "100%",
                        padding: "6px 12px",
                        borderRadius: "8px",
                        border: "1px solid rgba(255, 255, 255, 0.08)",
                        background: "rgba(255, 255, 255, 0.04)",
                        color: "var(--text-1)",
                        fontSize: "12px"
                      }}
                    />
                  </div>
                  
                  {/* Selection Action / Sposta & Elimina */}
                  <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                    {selectedCardsInModal.size > 0 && (
                      <>
                        <span style={{ fontSize: "11px", color: "var(--text-2)", marginRight: "4px" }}>
                          {selectedCardsInModal.size} selezionate:
                        </span>
                        <select 
                          onChange={(e) => {
                            if (e.target.value !== "") {
                              handleBatchMoveCards(e.target.value);
                              e.target.value = "";
                            }
                          }}
                          style={{
                            padding: "6px 12px",
                            borderRadius: "8px",
                            border: "1px solid rgba(255, 255, 255, 0.08)",
                            background: "rgba(255, 255, 255, 0.04)",
                            color: "var(--text-1)",
                            fontSize: "12px",
                            cursor: "pointer"
                          }}
                        >
                          <option value="" style={{ background: "#18181b" }}>Sposta in...</option>
                          <option value="none" style={{ background: "#18181b" }}>Nessuna Cartella</option>
                          {folders.map(f => (
                            <option key={f.id} value={f.id} style={{ background: "#18181b" }}>{f.name}</option>
                          ))}
                        </select>
                        <button 
                          onClick={handleBatchDeleteCards}
                          style={{
                            padding: "6px 12px",
                            borderRadius: "8px",
                            background: "rgba(239, 68, 68, 0.1)",
                            border: "1px solid rgba(239, 68, 68, 0.2)",
                            color: "#ef4444",
                            cursor: "pointer",
                            fontSize: "12px",
                            fontWeight: "600"
                          }}
                        >
                          Elimina
                        </button>
                        <button 
                          onClick={() => setSelectedCardsInModal(new Set())}
                          style={{
                            padding: "6px 12px",
                            borderRadius: "8px",
                            background: "rgba(255, 255, 255, 0.05)",
                            border: "1px solid rgba(255, 255, 255, 0.1)",
                            color: "var(--text-2)",
                            cursor: "pointer",
                            fontSize: "12px"
                          }}
                        >
                          Deseleziona
                        </button>
                      </>
                    )}
                    
                    {/* Add Cards directly */}
                    <button 
                      onClick={() => modalFileRef.current?.click()}
                      style={{
                        padding: "6px 12px",
                        borderRadius: "8px",
                        background: "var(--accent)",
                        border: "none",
                        color: "#fff",
                        cursor: "pointer",
                        fontSize: "12px",
                        fontWeight: "600",
                        display: "flex",
                        alignItems: "center",
                        gap: "4px"
                      }}
                    >
                      <IconPlus /> Carica Immagine
                    </button>
                    <input 
                      ref={modalFileRef} 
                      type="file" 
                      accept="image/*" 
                      multiple
                      hidden 
                      onChange={(e) => { 
                        if (e.target.files?.length) handleUploadMultiple(e.target.files);
                        e.target.value = ""; 
                      }} 
                    />
                  </div>
                </div>
                
                {/* Cards Grid with Drag & Drop to Upload */}
                <div 
                  className="modal-card-grid-container"
                  onDragOver={(e) => { e.preventDefault(); e.currentTarget.classList.add("dragover"); }}
                  onDragLeave={(e) => e.currentTarget.classList.remove("dragover")}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.currentTarget.classList.remove("dragover");
                    if (e.dataTransfer.files?.length) handleUploadMultiple(e.dataTransfer.files);
                  }}
                  style={{
                    flex: 1,
                    overflowY: "auto",
                    border: "2px dashed rgba(255, 255, 255, 0.05)",
                    borderRadius: "12px",
                    padding: "16px",
                    background: "rgba(255, 255, 255, 0.01)",
                    display: "flex",
                    flexDirection: "column",
                    position: "relative"
                  }}
                >
                  {/* Grid of filtered cards */}
                  <div style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(130px, 1fr))",
                    gap: "16px"
                  }}>
                    {filteredModalCards.map(card => {
                      const isSelected = selectedCardsInModal.has(card.id);
                      return (
                        <div 
                          key={card.id}
                          className="modal-card-thumb-wrapper"
                          style={{
                            position: "relative",
                            aspectRatio: "2/3",
                            borderRadius: "10px",
                            overflow: "hidden",
                            border: isSelected ? "2px solid var(--accent)" : "1px solid rgba(255,255,255,0.08)",
                            background: "rgba(0,0,0,0.2)",
                            cursor: card.cardUrl ? "pointer" : "default",
                            transition: "all 0.2s"
                          }}
                          onClick={() => {
                            if (card.cardUrl) {
                              if (isValidHttpUrl(card.cardUrl)) window.open(card.cardUrl, "_blank", "noopener,noreferrer");
                            }
                          }}
                        >
                          <img 
                            src={card.imagePath} 
                            alt={card.name} 
                            style={{ width: "100%", height: "100%", objectFit: "cover" }} 
                            loading="lazy"
                          />
                          
                          {/* Folder Name Badge */}
                          {card.folderId && (
                            <div style={{
                              position: "absolute",
                              top: "6px",
                              left: "6px",
                              background: "rgba(0,0,0,0.65)",
                              backdropFilter: "blur(4px)",
                              padding: "2px 6px",
                              borderRadius: "4px",
                              fontSize: "8.5px",
                              color: "var(--accent)",
                              fontWeight: "600",
                              maxWidth: "80%",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                              border: "1px solid rgba(59,130,246,0.3)",
                              zIndex: 8
                            }}>
                              📁 {folders.find(f => f.id === card.folderId)?.name || "Cartella"}
                            </div>
                          )}
                          
                          {/* Checkbox Overlay */}
                          <div 
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedCardsInModal(prev => {
                                const next = new Set(prev);
                                if (next.has(card.id)) next.delete(card.id);
                                else next.add(card.id);
                                return next;
                              });
                            }}
                            style={{
                              position: "absolute",
                              top: "6px",
                              right: "6px",
                              width: "22px",
                              height: "22px",
                              borderRadius: "4px",
                              border: "1.5px solid #fff",
                              background: isSelected ? "var(--accent)" : "rgba(0,0,0,0.6)",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              color: "#fff",
                              fontSize: "12px",
                              fontWeight: "bold",
                              zIndex: 15,
                              cursor: "pointer"
                            }}
                          >
                            {isSelected && "✓"}
                          </div>
                          
                          {/* Price & Language Badges in Modal Grid */}
                          {pricingActive && (
                            <div 
                              style={{
                                position: "absolute",
                                bottom: "6px",
                                right: "6px",
                                background: "rgba(59, 130, 246, 0.95)",
                                padding: "2px 5px",
                                borderRadius: "4px",
                                fontSize: "8.5px",
                                color: "#fff",
                                fontWeight: "bold",
                                pointerEvents: "none",
                                boxShadow: "0 2px 5px rgba(0,0,0,0.5)",
                                zIndex: 5
                              }}
                            >
                              {cardPrice(card) !== null ? `${cardPrice(card).toFixed(2)} €` : "..."}
                            </div>
                          )}
                          {pricingActive && card.language && card.language !== "-" && (
                            <div 
                              style={{
                                position: "absolute",
                                bottom: "6px",
                                left: "6px",
                                background: "rgba(0, 0, 0, 0.75)",
                                padding: "2px 5px",
                                borderRadius: "4px",
                                fontSize: "8.5px",
                                color: "#fff",
                                fontWeight: "bold",
                                pointerEvents: "none",
                                boxShadow: "0 2px 5px rgba(0,0,0,0.5)",
                                zIndex: 5
                              }}
                            >
                              {card.language}
                            </div>
                          )}

                          {/* Hover Overlay with Edit Details & Delete Buttons at the TOP */}
                          <div 
                            className="card-hover-actions"
                            style={{
                              position: "absolute",
                              top: 0,
                              left: 0,
                              right: 0,
                              background: "linear-gradient(to bottom, rgba(0,0,0,0.95), transparent)",
                              padding: "36px 8px 16px 8px",
                              display: "flex",
                              gap: "4px",
                              transition: "opacity 0.2s",
                              zIndex: 10
                            }}
                            onClick={e => e.stopPropagation()}
                          >
                            <button 
                              onClick={() => handleEditCardDetails(card)}
                              style={{
                                flex: 1,
                                background: "rgba(255,255,255,0.15)",
                                border: "none",
                                borderRadius: "4px",
                                color: "#fff",
                                fontSize: "9px",
                                padding: "3px 0",
                                cursor: "pointer",
                                fontWeight: "600"
                              }}
                            >
                              Dettagli
                            </button>
                            <button 
                              onClick={() => handleDeleteCard(card.id)}
                              style={{
                                background: "rgba(239,68,68,0.25)",
                                border: "none",
                                borderRadius: "4px",
                                color: "#ef4444",
                                fontSize: "9px",
                                padding: "3px 6px",
                                cursor: "pointer",
                                fontWeight: "600"
                              }}
                            >
                              Elimina
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  
                  {filteredModalCards.length === 0 && (
                    <div style={{ margin: "auto", color: "var(--text-3)", textAlign: "center", padding: "40px" }}>
                      <div style={{ fontSize: "24px", marginBottom: "8px" }}>📂</div>
                      <div style={{ fontSize: "13px" }}>Nessuna carta trovata in questa visualizzazione.</div>
                      <div style={{ fontSize: "11px", marginTop: "4px" }}>Carica dei file trascinandoli qui, oppure cambia cartella.</div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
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
          onLinkOnline={openLinkSearch}
        />
      )}

      {/* === Toast Notifications === */}
      <div className="toast-container">
        {toasts.map((t) => (
          <div key={t.id} className={"toast toast-" + t.type}>
            <span>{t.message}</span>
            <button className="toast-close" onClick={() => dismissToast(t.id)} title="Chiudi">&times;</button>
          </div>
        ))}
      </div>

      {/* === Confirm Dialog === */}
      {confirmDialog && (
        <div className="liquid-glass-backdrop" style={{ zIndex: 2000 }} onClick={() => { confirmDialog.resolve(false); setConfirmDialog(null); }}>
          <div className="liquid-glass-modal" style={{ maxWidth: "400px" }} onClick={(e) => e.stopPropagation()}>
            <div className="liquid-glass-header">
              <h2>Conferma</h2>
            </div>
            <p style={{ fontSize: "13px", color: "var(--text-2)", lineHeight: "1.5", margin: "16px 0" }}>{confirmDialog.message}</p>
            <div className="modal-actions">
              <button className="btn btn-secondary" onClick={() => { confirmDialog.resolve(false); setConfirmDialog(null); }}>Annulla</button>
              <button className="btn btn-primary" style={{ background: "var(--danger)", borderColor: "var(--danger)" }} onClick={() => { confirmDialog.resolve(true); setConfirmDialog(null); }}>{confirmDialog.confirmLabel}</button>
            </div>
          </div>
        </div>
      )}

      {/* === Prompt Dialog === */}
      {promptDialog && (
        <div className="liquid-glass-backdrop" style={{ zIndex: 2000 }} onClick={() => { promptDialog.resolve(null); setPromptDialog(null); }}>
          <div className="liquid-glass-modal" style={{ maxWidth: "400px" }} onClick={(e) => e.stopPropagation()}>
            <div className="liquid-glass-header">
              <h2>{promptDialog.title}</h2>
            </div>
            <input
              type="text"
              className="detail-input"
              style={{ marginTop: "16px" }}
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
            <div className="modal-actions" style={{ marginTop: "16px" }}>
              <button className="btn btn-secondary" onClick={() => { promptDialog.resolve(null); setPromptDialog(null); }}>Annulla</button>
              <button className="btn btn-primary" onClick={(e) => { const input = e.currentTarget.closest(".liquid-glass-modal").querySelector("input"); promptDialog.resolve(input.value); setPromptDialog(null); }}>Conferma</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
