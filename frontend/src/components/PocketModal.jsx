import { useEffect, useRef, useState } from "react";
import { api } from "../api/client.js";
import { cardPrice, isOnlineCard, isValidHttpUrl, priceLabel, thumbUrl } from "../utils/cards.js";
import { t } from "../i18n/index.js";
import { useEvent } from "../hooks/useEvent.js";
import { parseSlotInfo, slotImageTransform } from "../utils/slots.js";

export default function PocketModal({ pocket, binder, libraryById, onClose, onUpdateSlots, onUploadFile, onCardUpdated, onError }) {
  const fileInputRef = useRef(null);
  const page = binder.pages.find((p) => p.id === pocket.pageId);
  const slotInfo = page ? parseSlotInfo(page.slots[String(pocket.slotIdx)]) : null;
  const currentCardId = slotInfo?.cardId ?? null;
  const spanC = slotInfo?.spanC ?? 1;
  const spanR = slotInfo?.spanR ?? 1;

  const currentCard = currentCardId ? libraryById.get(currentCardId) : null;

  const [localCardUrl, setLocalCardUrl] = useState(currentCard?.cardUrl || "");
  const [localPrice, setLocalPrice] = useState(currentCard?.lowPrice !== null && currentCard?.lowPrice !== undefined ? String(currentCard.lowPrice) : "");
  const [isSavingLink, setIsSavingLink] = useState(false);
  const [linkError, setLinkError] = useState("");

  useEffect(() => {
    setLocalCardUrl(currentCard?.cardUrl || "");
    setLocalPrice(currentCard?.lowPrice !== null && currentCard?.lowPrice !== undefined ? String(currentCard.lowPrice) : "");
  }, [currentCard]);

  // A photo, picked or pasted, replaces the picture of the card in the pocket, which keeps its link and price
  // (a card the database had no picture for arrives with a placeholder); an empty pocket gets a new card.
  const placePhoto = useEvent(async (file) => {
    if (!file.type.startsWith("image/")) return;
    try {
      if (currentCard) {
        onCardUpdated(await api.updateCardImage(currentCard.id, file));
      } else {
        const card = await onUploadFile(file);
        onCardUpdated(card);
        await onUpdateSlots(pocket.pageId, { ...page.slots, [pocket.slotIdx]: card.id });
      }
      onClose();
    } catch (error) {
      onError?.(t("pocket.uploadFailed", { message: error.message }));
    }
  });

  // While this dialog is open, App leaves pasted images to it.
  useEffect(() => {
    function onPaste(event) {
      const file = [...(event.clipboardData?.items ?? [])].find((item) => item.type.startsWith("image/"))?.getAsFile();
      if (!file) return;
      event.preventDefault();
      placePhoto(file);
    }
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [placePhoto]);

  // A reload can remove the page while the dialog is open.
  if (!page) return null;

  async function handleSaveCardUrl(e) {
    e.preventDefault();
    if (!currentCard) return;

    setIsSavingLink(true);
    setLinkError("");

    try {
      const trimmedUrl = localCardUrl.trim();
      if (trimmedUrl && !isValidHttpUrl(trimmedUrl)) {
        setLinkError(t("pocket.invalidUrl"));
        setIsSavingLink(false);
        return;
      }
      
      const payload = {
        cardUrl: trimmedUrl || null
      };
      
      if (localPrice.trim() === "") {
        payload.lowPrice = null;
      } else {
        const parsedPrice = parseFloat(localPrice.replace(",", "."));
        if (isNaN(parsedPrice) || parsedPrice < 0) {
          setLinkError(t("pocket.invalidPrice"));
          setIsSavingLink(false);
          return;
        }
        payload.lowPrice = parsedPrice;
      }
      
      onCardUpdated(await api.updateLibraryCard(currentCard.id, payload));
    } catch (err) {
      console.error("Failed to save card link:", err);
      setLinkError(t("pocket.saveFailed"));
    } finally {
      setIsSavingLink(false);
    }
  }

  // Spans clamp calculations
  const col = pocket.slotIdx % binder.cols;
  const row = Math.floor(pocket.slotIdx / binder.cols);
  const maxC = binder.cols - col;
  const maxR = binder.rows - row;

  async function handleSetSpan(sC, sR) {
    const newSlots = { ...page.slots };
    const currentVal = newSlots[String(pocket.slotIdx)];
    const cardId = typeof currentVal === "object" ? currentVal.cardId : (currentVal || null);
    
    if (!cardId) return; // Cannot span an empty slot
    
    newSlots[String(pocket.slotIdx)] = {
      ...(typeof currentVal === "object" ? currentVal : {}),
      cardId,
      spanC: Math.min(sC, maxC),
      spanR: Math.min(sR, maxR),
      scale: typeof currentVal === "object" ? (currentVal.scale || 1) : 1,
      offsetX: typeof currentVal === "object" ? (currentVal.offsetX || 0) : 0,
      offsetY: typeof currentVal === "object" ? (currentVal.offsetY || 0) : 0,
      rotate: typeof currentVal === "object" ? (currentVal.rotate || 0) : 0,
    };
    try {
      await onUpdateSlots(pocket.pageId, newSlots);
    } catch (error) {
      onError?.(t("pocket.resizeFailed", { message: error.message }));
    }
  }

  async function handleRemove() {
    const newSlots = { ...page.slots };
    delete newSlots[String(pocket.slotIdx)];
    try {
      await onUpdateSlots(pocket.pageId, newSlots);
      onClose();
    } catch (error) {
      onError?.(t("pocket.removeFailed", { message: error.message }));
    }
  }

  // Unsaved link/price edits survive an accidental click outside the dialog.
  const savedPrice = currentCard?.lowPrice !== null && currentCard?.lowPrice !== undefined ? String(currentCard.lowPrice) : "";
  const isDirty = Boolean(currentCard) && (localCardUrl !== (currentCard.cardUrl || "") || localPrice !== savedPrice);

  return (
    <div className="glass-backdrop" onClick={() => { if (!isDirty) onClose(); }}>
      <div className="glass-modal" role="dialog" aria-modal="true" aria-label={t("pocket.manage")} style={{ maxWidth: "640px", height: "auto", maxHeight: "90vh" }} onClick={(e) => e.stopPropagation()}>
        <div className="glass-header">
          <h2>{t("pocket.title", { page: pocket.pageNum, row: row + 1, col: col + 1 })}</h2>
          <button className="glass-close-btn" onClick={onClose} title={t("common.close")} aria-label={t("common.close")}>&times;</button>
        </div>
        
        <div className="pocket-modal-body">
          <div className="pocket-modal-scroll">
            <div className="pocket-adjustments-layout">
              
              {/* Left Side: Large Card Preview */}
              <div style={{ display: "flex", flexDirection: "column", gap: "12px", alignItems: "center" }}>
                <div 
                  className={"pocket-preview-container" + (!currentCard ? " placeholder" : "")}
                  style={{
                    aspectRatio: `${spanC * 2.5} / ${spanR * 3.5}`,
                    maxHeight: "280px"
                  }}
                >
                  {currentCard ? (
                    <img 
                      src={thumbUrl(currentCard)} 
                      decoding="async"
                      style={{ transform: slotImageTransform(slotInfo) }}
                      alt={currentCard.name} 
                    />
                  ) : (
                    <span style={{ fontSize: "36px", color: "var(--text-3)", fontWeight: "300" }}>+</span>
                  )}
                </div>
                
                <div style={{ width: "100%", textAlign: "center" }}>
                  <div style={{ fontWeight: "700", fontSize: "14px", color: "var(--text-1)", marginBottom: "8px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {currentCard ? currentCard.name : t("pocket.empty")}
                  </div>
                  
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px", width: "100%" }}>
                    <input 
                      ref={fileInputRef} 
                      type="file" 
                      accept="image/*" 
                      style={{ display: "none" }} 
                      onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) placePhoto(file); }} 
                    />
                    <button className="btn btn-sm" style={{ width: "100%", justifyContent: "center", fontSize: "11px", padding: "5px 12px" }} onClick={() => fileInputRef.current?.click()}>
                      {t("libraryModal.uploadImage")}
                    </button>
                    {currentCard && (
                      <button className="btn btn-sm btn-danger" style={{ width: "100%", justifyContent: "center", fontSize: "11px", padding: "5px 12px", background: "color-mix(in srgb, var(--danger) 8%, transparent)", borderColor: "var(--danger)", color: "var(--danger)" }} onClick={handleRemove}>
                        {t("pocket.removeCard")}
                      </button>
                    )}
                  </div>
                  {currentCard && <p className="pocket-photo-hint">{t("pocket.photoHint")}</p>}
                </div>
              </div>

              {/* Right side: format, link and price */}
              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                {currentCard ? (
                  <>
                    {/* Card Spanning Options */}
                    <div className="field">
                      <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-1)", display: "block", marginBottom: "6px" }}>{t("pocket.span")}</label>
                      <div style={{ display: "flex", gap: "6px" }}>
                        <button 
                          type="button" 
                          className={"grid-preset" + (spanC === 1 && spanR === 1 ? " active" : "")}
                          onClick={() => handleSetSpan(1, 1)}
                          style={{ flex: 1, fontSize: "11px", padding: "6px 4px", textAlign: "center" }}
                        >
                          {t("pocket.span1x1")}
                        </button>
                        <button 
                          type="button" 
                          disabled={maxC < 2}
                          className={"grid-preset" + (spanC === 2 && spanR === 1 ? " active" : "")}
                          onClick={() => handleSetSpan(2, 1)}
                          title={maxC < 2 ? t("pocket.noRoomRight") : ""}
                          style={{ flex: 1, fontSize: "11px", padding: "6px 4px", textAlign: "center" }}
                        >
                          {t("pocket.span2x1")}
                        </button>
                        <button 
                          type="button" 
                          disabled={maxR < 2}
                          className={"grid-preset" + (spanC === 1 && spanR === 2 ? " active" : "")}
                          onClick={() => handleSetSpan(1, 2)}
                          title={maxR < 2 ? t("pocket.noRoomBelow") : ""}
                          style={{ flex: 1, fontSize: "11px", padding: "6px 4px", textAlign: "center" }}
                        >
                          {t("pocket.span1x2")}
                        </button>
                        <button 
                          type="button" 
                          disabled={maxC < 2 || maxR < 2}
                          className={"grid-preset" + (spanC === 2 && spanR === 2 ? " active" : "")}
                          onClick={() => handleSetSpan(2, 2)}
                          title={maxC < 2 || maxR < 2 ? t("pocket.noRoom") : ""}
                          style={{ flex: 1, fontSize: "11px", padding: "6px 4px", textAlign: "center" }}
                        >
                          {t("pocket.span2x2")}
                        </button>
                      </div>
                    </div>

                    {/* Link and price: online cards only, local photos are plain cardboard */}
                    {isOnlineCard(currentCard) && <div style={{ background: "var(--bg-raised)", padding: "var(--space-3)", borderRadius: "var(--radius-m)", border: "1px solid var(--line)" }}>
                      <form onSubmit={handleSaveCardUrl} style={{ display: "flex", gap: "12px", flexDirection: "column" }}>
                        <div>
                          <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-1)", display: "block", marginBottom: "6px" }}>
                            {t("cardEdit.link")}
                          </label>
                          <input 
                            type="text" 
                            placeholder={t("pocket.linkPlaceholder")}
                            value={localCardUrl}
                            onChange={(e) => setLocalCardUrl(e.target.value)}
                            style={{
                              width: "100%",
                              padding: "6px 10px",
                              borderRadius: "6px",
                              border: "1px solid var(--line)",
                              background: "var(--bg-app)",
                              color: "var(--text-1)",
                              fontSize: "12px",
                              boxSizing: "border-box"
                            }}
                            disabled={isSavingLink}
                          />
                        </div>

                        <div>
                          <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-1)", display: "block", marginBottom: "6px" }}>
                            {t("cardEdit.price")}
                          </label>
                          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                            <input 
                              type="text" 
                              placeholder={t("pocket.pricePlaceholder")}
                              value={localPrice}
                              onChange={(e) => setLocalPrice(e.target.value)}
                              style={{
                                flex: 1,
                                padding: "6px 10px",
                                borderRadius: "6px",
                                border: "1px solid var(--line)",
                                background: "var(--bg-app)",
                                color: "var(--text-1)",
                                fontSize: "12px"
                              }}
                              disabled={isSavingLink}
                            />
                            <button 
                              type="submit" 
                              className="btn btn-sm"
                              style={{ padding: "6px 12px", fontSize: "11px", display: "flex", alignItems: "center", justifyContent: "center", minWidth: "100px" }}
                              disabled={isSavingLink}
                            >
                              {isSavingLink ? t("pocket.saving") : t("pocket.saveData")}
                            </button>
                          </div>
                          <div style={{ fontSize: "11px", color: "var(--text-3)", marginTop: "4px" }}>
                            {t("price.hint")} {t("price.editable")}
                          </div>
                        </div>
                        
                        {linkError && (
                          <div style={{ fontSize: "11px", color: "var(--danger)", marginTop: "2px" }}>
                            {linkError}
                          </div>
                        )}
                        {cardPrice(currentCard) !== null && (
                          <div style={{ fontSize: "11px", color: "var(--accent)", fontWeight: "600", marginTop: "2px" }}>
                            {t("pocket.savedPrice", { price: priceLabel(currentCard) })}
                          </div>
                        )}
                      </form>
                    </div>}
                  </>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", minHeight: "220px", color: "var(--text-3)", textAlign: "center", padding: "24px", background: "var(--bg-raised)", borderRadius: "var(--radius-m)", border: "1px solid var(--line)" }}>
                    <div style={{ fontSize: "12px", fontWeight: "500", lineHeight: "1.5" }}>
                      {t("pocket.emptyHint")}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="glass-pocket-footer" style={{ display: "flex", justifyContent: "flex-end", marginTop: "12px" }}>
          <button type="button" className="btn btn-primary" onClick={onClose} style={{ padding: "8px 24px", fontSize: "12px" }}>{t("common.close")}</button>
        </div>
      </div>

    </div>
  );
}
