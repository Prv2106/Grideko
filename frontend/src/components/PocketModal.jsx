import { useEffect, useRef, useState } from "react";
import { api } from "../api/client.js";
import { cardPrice, isValidHttpUrl } from "../utils/cards.js";
import VisualCropper from "./VisualCropper.jsx";

export default function PocketModal({ pocket, binder, libraryById, folders = [], onClose, onUpdateSlots, onUploadFile, reloadState, onError }) {
  const fileInputRef = useRef(null);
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
        setLinkError("Inserisci un URL http o https valido");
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
          setLinkError("Inserisci un prezzo valido");
          setIsSavingLink(false);
          return;
        }
        payload.lowPrice = parsedPrice;
      }
      
      await api.updateLibraryCard(currentCard.id, payload);
      await reloadState();
    } catch (err) {
      console.error("Failed to save card link:", err);
      setLinkError("Errore durante il salvataggio. Riprova.");
    } finally {
      setIsSavingLink(false);
    }
  }

  // Spans clamp calculations
  const col = pocket.slotIdx % binder.cols;
  const row = Math.floor(pocket.slotIdx / binder.cols);
  const maxC = binder.cols - col;
  const maxR = binder.rows - row;

  async function saveCrop(newScale, newX, newY, newRotate) {
    const newSlots = { ...page.slots };
    const currentValue = newSlots[String(pocket.slotIdx)];
    const cardId = typeof currentValue === "object" ? currentValue.cardId : (currentValue || null);
    if (!cardId) return;

    newSlots[String(pocket.slotIdx)] = {
      ...(typeof currentValue === "object" ? currentValue : {}),
      cardId,
      spanC,
      spanR,
      scale: newScale,
      offsetX: newX,
      offsetY: newY,
      rotate: newRotate,
    };
    try {
      await onUpdateSlots(pocket.pageId, newSlots);
    } catch (error) {
      onError?.("Errore nel salvataggio del ritaglio: " + error.message);
    }
  }

  const handleSliderChange = (type, val) => {
    if (type === "scale") setLocalScale(val);
    if (type === "offsetX") setLocalOffsetX(val);
    if (type === "offsetY") setLocalOffsetY(val);
    if (type === "rotate") setLocalRotate(val);
  };

  const handleSliderRelease = () => {
    saveCrop(localScale, localOffsetX, localOffsetY, localRotate);
  };

  async function handleResetCrop() {
    setLocalScale(1);
    setLocalOffsetX(0);
    setLocalOffsetY(0);
    setLocalRotate(0);
    await saveCrop(1, 0, 0, 0);
  }

  async function handleVisualCropSave(croppedDataUrl) {
    if (!currentCard) return;
    setShowCropper(false);
    try {
      const updatedCard = await api.replaceCardImage(currentCard.id, croppedDataUrl);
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
      await reloadState();
      onClose();
    } catch (error) {
      onError?.("Errore nella sostituzione dell'immagine: " + error.message);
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
      onError?.("Errore nel ridimensionamento della carta: " + error.message);
    }
  }

  async function handleRemove() {
    const newSlots = { ...page.slots };
    delete newSlots[String(pocket.slotIdx)];
    try {
      await onUpdateSlots(pocket.pageId, newSlots);
      onClose();
    } catch (error) {
      onError?.("Errore nella rimozione della carta: " + error.message);
    }
  }

  async function handleDirectUpload(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || !file.type.startsWith("image/")) return;
    try {
      const card = await onUploadFile(file);
      const newSlots = { ...page.slots };
      const currentValue = newSlots[String(pocket.slotIdx)];
      newSlots[String(pocket.slotIdx)] = currentValue && typeof currentValue === "object"
        ? { ...currentValue, cardId: card.id }
        : card.id;
      await onUpdateSlots(pocket.pageId, newSlots);
      await reloadState();
      onClose();
    } catch (error) {
      onError?.("Errore nel caricamento dell'immagine: " + error.message);
    }
  }

  return (
    <div className="liquid-glass-backdrop" onClick={onClose}>
      <div className="liquid-glass-modal" style={{ maxWidth: "640px", height: "auto", maxHeight: "90vh" }} onClick={(e) => e.stopPropagation()}>
        <div className="liquid-glass-header">
          <h2>Gestisci Tasca (Pag. {pocket.pageNum}, Riga {row + 1} Col {col + 1})</h2>
          <button className="liquid-glass-close-btn" onClick={onClose} title="Chiudi">&times;</button>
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
                      src={currentCard.imagePath} 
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
                    {currentCard ? currentCard.name : "Tasca vuota"}
                  </div>
                  
                  <div style={{ display: "flex", flexDirection: "column", gap: "8px", width: "100%" }}>
                    <input 
                      ref={fileInputRef} 
                      type="file" 
                      accept="image/*" 
                      style={{ display: "none" }} 
                      onChange={handleDirectUpload} 
                    />
                    <button className="btn btn-sm btn-primary" style={{ width: "100%", justifyContent: "center", fontSize: "11px", padding: "5px 12px" }} onClick={() => fileInputRef.current?.click()}>
                      Carica Immagine
                    </button>
                    {currentCard && (
                      <button className="btn btn-sm btn-danger" style={{ width: "100%", justifyContent: "center", fontSize: "11px", padding: "5px 12px", background: "rgba(239,68,68,0.15)", borderColor: "var(--danger)", color: "var(--danger)" }} onClick={handleRemove}>
                        Rimuovi Carta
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
                      <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-1)", display: "block", marginBottom: "6px" }}>Dimensioni Spanning (Card Art / Jumbo)</label>
                      <div style={{ display: "flex", gap: "6px" }}>
                        <button 
                          type="button" 
                          className={"grid-preset" + (spanC === 1 && spanR === 1 ? " active" : "")}
                          onClick={() => handleSetSpan(1, 1)}
                          style={{ flex: 1, fontSize: "10px", padding: "6px 4px", textAlign: "center" }}
                        >
                          1x1 (Normale)
                        </button>
                        <button 
                          type="button" 
                          disabled={maxC < 2}
                          className={"grid-preset" + (spanC === 2 && spanR === 1 ? " active" : "")}
                          onClick={() => handleSetSpan(2, 1)}
                          title={maxC < 2 ? "Spazio insufficiente a destra" : ""}
                          style={{ flex: 1, fontSize: "10px", padding: "6px 4px", textAlign: "center" }}
                        >
                          2x1 (Orizz.)
                        </button>
                        <button 
                          type="button" 
                          disabled={maxR < 2}
                          className={"grid-preset" + (spanC === 1 && spanR === 2 ? " active" : "")}
                          onClick={() => handleSetSpan(1, 2)}
                          title={maxR < 2 ? "Spazio insufficiente in basso" : ""}
                          style={{ flex: 1, fontSize: "10px", padding: "6px 4px", textAlign: "center" }}
                        >
                          1x2 (Vert.)
                        </button>
                        <button 
                          type="button" 
                          disabled={maxC < 2 || maxR < 2}
                          className={"grid-preset" + (spanC === 2 && spanR === 2 ? " active" : "")}
                          onClick={() => handleSetSpan(2, 2)}
                          title={maxC < 2 || maxR < 2 ? "Spazio insufficiente" : ""}
                          style={{ flex: 1, fontSize: "10px", padding: "6px 4px", textAlign: "center" }}
                        >
                          2x2 (Jumbo)
                        </button>
                      </div>
                    </div>

                    {/* Sliders */}
                    <div style={{ background: "rgba(255,255,255,0.02)", padding: "12px", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.04)" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px", gap: "8px" }}>
                        <button 
                          type="button" 
                          className="btn btn-sm btn-primary" 
                          style={{ fontSize: "11px", padding: "5px 10px", flex: 1, justifyContent: "center" }}
                          onClick={() => setShowCropper(true)}
                        >
                          Ritaglia Visivamente
                        </button>
                        <button 
                          type="button" 
                          className="btn btn-sm" 
                          style={{ padding: "5px 10px", fontSize: "11px" }}
                          onClick={handleResetCrop}
                        >
                          Reset Ritaglio
                        </button>
                      </div>
                      
                      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                        <div>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "var(--text-2)", marginBottom: "3px" }}>
                            <span>Zoom ({Math.round(localScale * 100)}%)</span>
                          </div>
                          <input 
                            type="range" 
                            min="1" 
                            max="3" 
                            step="0.05" 
                            value={localScale} 
                            onChange={(e) => handleSliderChange("scale", parseFloat(e.target.value))}
                            onMouseUp={handleSliderRelease}
                            onTouchEnd={handleSliderRelease}
                            style={{ width: "100%", accentColor: "var(--accent)" }} 
                          />
                        </div>

                        <div>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "var(--text-2)", marginBottom: "3px" }}>
                            <span>Sposta X ({Math.round(localOffsetX)}%)</span>
                          </div>
                          <input 
                            type="range" 
                            min="-100" 
                            max="100" 
                            step="1" 
                            value={localOffsetX} 
                            onChange={(e) => handleSliderChange("offsetX", parseFloat(e.target.value))}
                            onMouseUp={handleSliderRelease}
                            onTouchEnd={handleSliderRelease}
                            style={{ width: "100%", accentColor: "var(--accent)" }} 
                          />
                        </div>

                        <div>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "var(--text-2)", marginBottom: "3px" }}>
                            <span>Sposta Y ({Math.round(localOffsetY)}%)</span>
                          </div>
                          <input 
                            type="range" 
                            min="-100" 
                            max="100" 
                            step="1" 
                            value={localOffsetY} 
                            onChange={(e) => handleSliderChange("offsetY", parseFloat(e.target.value))}
                            onMouseUp={handleSliderRelease}
                            onTouchEnd={handleSliderRelease}
                            style={{ width: "100%", accentColor: "var(--accent)" }} 
                          />
                        </div>

                        <div>
                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "11px", color: "var(--text-2)", marginBottom: "3px" }}>
                            <span>Rotazione ({Math.round(localRotate)}°)</span>
                          </div>
                          <input 
                            type="range" 
                            min="-180" 
                            max="180" 
                            step="1" 
                            value={localRotate} 
                            onChange={(e) => handleSliderChange("rotate", parseFloat(e.target.value))}
                            onMouseUp={handleSliderRelease}
                            onTouchEnd={handleSliderRelease}
                            style={{ width: "100%", accentColor: "var(--accent)" }} 
                          />
                        </div>
                      </div>
                    </div>

                    {/* Card Link Section */}
                    <div style={{ background: "rgba(255,255,255,0.02)", padding: "12px", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.04)" }}>
                      <form onSubmit={handleSaveCardUrl} style={{ display: "flex", gap: "12px", flexDirection: "column" }}>
                        <div>
                          <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-1)", display: "block", marginBottom: "6px" }}>
                            Link Carta
                          </label>
                          <input 
                            type="text" 
                            placeholder="Incolla il link (es. https://...)"
                            value={localCardUrl}
                            onChange={(e) => setLocalCardUrl(e.target.value)}
                            style={{
                              width: "100%",
                              padding: "6px 10px",
                              borderRadius: "6px",
                              border: "1px solid var(--border)",
                              background: "var(--bg-base)",
                              color: "var(--text-1)",
                              fontSize: "12px",
                              boxSizing: "border-box"
                            }}
                            disabled={isSavingLink}
                          />
                        </div>

                        <div>
                          <label style={{ fontSize: "12px", fontWeight: "600", color: "var(--text-1)", display: "block", marginBottom: "6px" }}>
                            Prezzo Minimo (€)
                          </label>
                          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                            <input 
                              type="text" 
                              placeholder="Inserisci prezzo manualmente (es. 0.15)..."
                              value={localPrice}
                              onChange={(e) => setLocalPrice(e.target.value)}
                              style={{
                                flex: 1,
                                padding: "6px 10px",
                                borderRadius: "6px",
                                border: "1px solid var(--border)",
                                background: "var(--bg-base)",
                                color: "var(--text-1)",
                                fontSize: "12px"
                              }}
                              disabled={isSavingLink}
                            />
                            <button 
                              type="submit" 
                              className="btn btn-sm btn-primary"
                              style={{ padding: "6px 12px", fontSize: "11px", display: "flex", alignItems: "center", justifyContent: "center", minWidth: "100px" }}
                              disabled={isSavingLink}
                            >
                              {isSavingLink ? "Salvataggio..." : "Salva Dati"}
                            </button>
                          </div>
                          <div style={{ fontSize: "10px", color: "var(--text-3)", marginTop: "4px" }}>
                            Inserisci manualmente il prezzo minimo della carta.
                          </div>
                        </div>
                        
                        {linkError && (
                          <div style={{ fontSize: "11px", color: "var(--danger)", marginTop: "2px" }}>
                            {linkError}
                          </div>
                        )}
                        {cardPrice(currentCard) !== null && (
                          <div style={{ fontSize: "11px", color: "var(--accent)", fontWeight: "600", marginTop: "2px" }}>
                            Prezzo attuale salvato: {cardPrice(currentCard).toFixed(2)} €
                          </div>
                        )}
                      </form>
                    </div>
                  </>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", height: "100%", minHeight: "220px", color: "var(--text-3)", textAlign: "center", padding: "24px", background: "rgba(255,255,255,0.02)", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.04)" }}>
                    <div style={{ fontSize: "28px", marginBottom: "10px" }}>📷</div>
                    <div style={{ fontSize: "12px", fontWeight: "500", lineHeight: "1.5" }}>
                      Trascina una carta dalla libreria principale in questo slot dell'album, oppure carica un'immagine dal disco per personalizzare questa tasca.
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="liquid-glass-pocket-footer" style={{ display: "flex", justifyContent: "flex-end", marginTop: "12px" }}>
          <button type="button" className="btn btn-primary" onClick={onClose} style={{ padding: "8px 24px", fontSize: "12px" }}>Chiudi</button>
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
