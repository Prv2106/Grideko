import { useEffect, useRef, useState } from "react";
import { api } from "../api/client.js";
import { cardPrice, isOnlineCard, isValidHttpUrl, priceLabel, thumbUrl } from "../utils/cards.js";
import { t } from "../i18n/index.js";
import VisualCropper from "./VisualCropper.jsx";

export default function PocketModal({ pocket, binder, libraryById, onClose, onUpdateSlots, onUploadFile, onCardUpdated, onError }) {
  const fileInputRef = useRef(null);
  // Slider edits are saved shortly after the last change (mouse, touch or keyboard);
  // a pending save is flushed when the dialog closes.
  const pendingCropSave = useRef(null);
  const cropSaveTimer = useRef(0);
  useEffect(() => () => {
    clearTimeout(cropSaveTimer.current);
    pendingCropSave.current?.();
  }, []);
  const page = binder.pages.find((p) => p.id === pocket.pageId);
  const slotVal = page ? page.slots[String(pocket.slotIdx)] : null;

  // Resolve current slot info
  let currentCardId = null;
  let spanC = 1;
  let spanR = 1;
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;
  let rotate = 0;
  if (slotVal) {
    if (typeof slotVal === "string") {
      currentCardId = slotVal;
    } else {
      currentCardId = slotVal.cardId || null;
      spanC = slotVal.spanC || 1;
      spanR = slotVal.spanR || 1;
      scale = parseFloat(slotVal.scale) || 1;
      offsetX = parseFloat(slotVal.offsetX) || 0;
      offsetY = parseFloat(slotVal.offsetY) || 0;
      rotate = parseFloat(slotVal.rotate) || 0;
    }
  }

  const [localScale, setLocalScale] = useState(scale);
  const [localOffsetX, setLocalOffsetX] = useState(offsetX);
  const [localOffsetY, setLocalOffsetY] = useState(offsetY);
  const [localRotate, setLocalRotate] = useState(rotate);

  useEffect(() => {
    setLocalScale(scale);
    setLocalOffsetX(offsetX);
    setLocalOffsetY(offsetY);
    setLocalRotate(rotate);
  }, [scale, offsetX, offsetY, rotate]);

  const currentCard = currentCardId ? libraryById.get(currentCardId) : null;
  const [showCropper, setShowCropper] = useState(false);

  const [localCardUrl, setLocalCardUrl] = useState(currentCard?.cardUrl || "");
  const [localPrice, setLocalPrice] = useState(currentCard?.lowPrice !== null && currentCard?.lowPrice !== undefined ? String(currentCard.lowPrice) : "");
  const [isSavingLink, setIsSavingLink] = useState(false);
  const [linkError, setLinkError] = useState("");

  useEffect(() => {
    setLocalCardUrl(currentCard?.cardUrl || "");
    setLocalPrice(currentCard?.lowPrice !== null && currentCard?.lowPrice !== undefined ? String(currentCard.lowPrice) : "");
  }, [currentCard]);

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

  function saveCrop(newScale, newX, newY, newRotate) {
    // Updater form: reads the latest slots even when called after the dialog closed.
    onUpdateSlots(pocket.pageId, (slots) => {
      const currentValue = slots[String(pocket.slotIdx)];
      const cardId = typeof currentValue === "object" ? currentValue?.cardId : currentValue;
      if (!cardId) return null;
      return {
        ...slots,
        [pocket.slotIdx]: {
          ...(typeof currentValue === "object" ? currentValue : {}),
          cardId,
          spanC,
          spanR,
          scale: newScale,
          offsetX: newX,
          offsetY: newY,
          rotate: newRotate,
        },
      };
    });
  }

  const handleSliderChange = (type, val) => {
    const next = { scale: localScale, offsetX: localOffsetX, offsetY: localOffsetY, rotate: localRotate, [type]: val };
    setLocalScale(next.scale);
    setLocalOffsetX(next.offsetX);
    setLocalOffsetY(next.offsetY);
    setLocalRotate(next.rotate);
    clearTimeout(cropSaveTimer.current);
    pendingCropSave.current = () => {
      pendingCropSave.current = null;
      saveCrop(next.scale, next.offsetX, next.offsetY, next.rotate);
    };
    cropSaveTimer.current = setTimeout(() => pendingCropSave.current?.(), 250);
  };

  function handleResetCrop() {
    clearTimeout(cropSaveTimer.current);
    pendingCropSave.current = null;
    setLocalScale(1);
    setLocalOffsetX(0);
    setLocalOffsetY(0);
    setLocalRotate(0);
    saveCrop(1, 0, 0, 0);
  }

  async function handleVisualCropSave(croppedFile) {
    if (!currentCard) return;
    setShowCropper(false);
    try {
      const updatedCard = await api.updateCardImage(currentCard.id, croppedFile);
      onCardUpdated(updatedCard);
      const newSlots = { ...page.slots };
      const currentValue = newSlots[String(pocket.slotIdx)];
      newSlots[String(pocket.slotIdx)] = {
        ...(typeof currentValue === "object" ? currentValue : {}),
        cardId: updatedCard.id,
        spanC: typeof currentValue === "object" ? (currentValue.spanC || 1) : 1,
        spanR: typeof currentValue === "object" ? (currentValue.spanR || 1) : 1,
        scale: 1,
        offsetX: 0,
        offsetY: 0,
        rotate: 0,
      };
      await onUpdateSlots(pocket.pageId, newSlots);
      onClose();
    } catch (error) {
      onError?.(t("pocket.replaceFailed", { message: error.message }));
    }
  }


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

  async function handleDirectUpload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !file.type.startsWith("image/")) return;
    try {
      const card = await onUploadFile(file);
      onCardUpdated(card);
      const newSlots = { ...page.slots };
      const currentValue = newSlots[String(pocket.slotIdx)];
      newSlots[String(pocket.slotIdx)] = currentValue && typeof currentValue === "object"
        ? { ...currentValue, cardId: card.id }
        : card.id;
      await onUpdateSlots(pocket.pageId, newSlots);
      onClose();
    } catch (error) {
      onError?.(t("pocket.uploadFailed", { message: error.message }));
    }
  }

  // Unsaved link/price edits survive an accidental click outside the dialog.
  const savedPrice = currentCard?.lowPrice !== null && currentCard?.lowPrice !== undefined ? String(currentCard.lowPrice) : "";
  const isDirty = Boolean(currentCard) && (localCardUrl !== (currentCard.cardUrl || "") || localPrice !== savedPrice);

  return (
    <div className="liquid-glass-backdrop" onClick={() => { if (!isDirty) onClose(); }}>
      <div className="liquid-glass-modal" role="dialog" aria-modal="true" aria-label={t("pocket.manage")} style={{ maxWidth: "640px", height: "auto", maxHeight: "90vh" }} onClick={(e) => e.stopPropagation()}>
        <div className="liquid-glass-header">
          <h2>{t("pocket.title", { page: pocket.pageNum, row: row + 1, col: col + 1 })}</h2>
          <button className="liquid-glass-close-btn" onClick={onClose} title={t("common.close")} aria-label={t("common.close")}>&times;</button>
        </div>
        
        <div className="liquid-pocket-body" style={{ display: "block", overflow: "hidden" }}>
          {/* Scrollable Controls Container */}
          <div className="liquid-pocket-left" style={{ paddingRight: "4px", overflowY: "auto", maxHeight: "calc(90vh - 140px)" }}>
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
                      style={{ 
                        transform: `scale(${localScale}) translate(${localOffsetX}%, ${localOffsetY}%) rotate(${localRotate}deg)`,
                        transition: "none"
                      }} 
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
                      onChange={handleDirectUpload} 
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
                </div>
              </div>

              {/* Right Side: Options & Sliders */}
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

                    {/* Sliders */}
                    <div style={{ background: "var(--bg-raised)", padding: "var(--space-3)", borderRadius: "var(--radius-m)", border: "1px solid var(--line)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", gap: "8px" }}>
                        <button 
                          type="button" 
                          className="btn btn-sm" 
                          style={{ fontSize: "11px", padding: "5px 10px", flex: 1, justifyContent: "center" }}
                          onClick={() => setShowCropper(true)}
                        >
                          {t("pocket.visualCrop")}
                        </button>
                        <button 
                          type="button" 
                          className="btn btn-sm" 
                          style={{ padding: "5px 10px", fontSize: "11px" }}
                          onClick={handleResetCrop}
                        >
                          {t("pocket.resetCrop")}
                        </button>
                      </div>
                      
                      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                        <div>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "var(--text-2)", marginBottom: "3px" }}>
                            <span>{t("pocket.zoom", { value: Math.round(localScale * 100) })}</span>
                          </div>
                          <input 
                            type="range"
                            aria-label={t("pocket.zoom", { value: Math.round(localScale * 100) })} 
                            min="1" 
                            max="3" 
                            step="0.05" 
                            value={localScale} 
                            onChange={(e) => handleSliderChange("scale", parseFloat(e.target.value))}
                            style={{ width: "100%", accentColor: "var(--accent)" }} 
                          />
                        </div>

                        <div>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "var(--text-2)", marginBottom: "3px" }}>
                            <span>{t("pocket.moveX", { value: Math.round(localOffsetX) })}</span>
                          </div>
                          <input 
                            type="range"
                            aria-label={t("pocket.moveX", { value: Math.round(localOffsetX) })} 
                            min="-100" 
                            max="100" 
                            step="1" 
                            value={localOffsetX} 
                            onChange={(e) => handleSliderChange("offsetX", parseFloat(e.target.value))}
                            style={{ width: "100%", accentColor: "var(--accent)" }} 
                          />
                        </div>

                        <div>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "var(--text-2)", marginBottom: "3px" }}>
                            <span>{t("pocket.moveY", { value: Math.round(localOffsetY) })}</span>
                          </div>
                          <input 
                            type="range"
                            aria-label={t("pocket.moveY", { value: Math.round(localOffsetY) })} 
                            min="-100" 
                            max="100" 
                            step="1" 
                            value={localOffsetY} 
                            onChange={(e) => handleSliderChange("offsetY", parseFloat(e.target.value))}
                            style={{ width: "100%", accentColor: "var(--accent)" }} 
                          />
                        </div>

                        <div>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "var(--text-2)", marginBottom: "3px" }}>
                            <span>{t("pocket.rotation", { value: Math.round(localRotate) })}</span>
                          </div>
                          <input 
                            type="range"
                            aria-label={t("pocket.rotation", { value: Math.round(localRotate) })} 
                            min="-180" 
                            max="180" 
                            step="1" 
                            value={localRotate} 
                            onChange={(e) => handleSliderChange("rotate", parseFloat(e.target.value))}
                            style={{ width: "100%", accentColor: "var(--accent)" }} 
                          />
                        </div>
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
                              {isSavingLink ? t("crop.saving") : t("pocket.saveData")}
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

        <div className="liquid-glass-pocket-footer" style={{ display: "flex", justifyContent: "flex-end", marginTop: "12px" }}>
          <button type="button" className="btn btn-primary" onClick={onClose} style={{ padding: "8px 24px", fontSize: "12px" }}>{t("common.close")}</button>
        </div>
      </div>

      {showCropper && currentCard && (
        <VisualCropper
          imagePath={currentCard.imagePath}
          onClose={() => setShowCropper(false)}
          onSave={handleVisualCropSave}
        />
      )}
    </div>
  );
}
