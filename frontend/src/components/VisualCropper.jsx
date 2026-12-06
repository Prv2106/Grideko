import { useRef, useState } from "react";
import { t } from "../i18n/index.js";

export default function VisualCropper({ imagePath, onClose, onSave }) {
  const imgRef = useRef(null);
  const [imgLoaded, setImgLoaded] = useState(false);
  const [crop, setCrop] = useState({ x: 10, y: 10, w: 80, h: 80 }); 
  const [saving, setSaving] = useState(false);
  const aspect = 120 / 168; // exact pocket aspect ratio: 0.7142857...

  const handleImageLoad = () => {
    if (!imgRef.current) return;
    const rect = imgRef.current.getBoundingClientRect();
    
    // Set initial crop box centered with card aspect ratio
    const imgAspect = rect.width / rect.height;
    let w = 80;
    let h = (w * imgAspect) / aspect;
    if (h > 80) {
      h = 80;
      w = (h * aspect) / imgAspect;
    }
    setCrop({
      x: (100 - w) / 2,
      y: (100 - h) / 2,
      w,
      h,
    });
    setImgLoaded(true);
  };

  const handleStartDrag = (e, type) => {
    e.preventDefault();
    e.stopPropagation();
    
    const isTouch = e.type === "touchstart";
    const startX = isTouch ? e.touches[0].clientX : e.clientX;
    const startY = isTouch ? e.touches[0].clientY : e.clientY;
    
    const startCrop = { ...crop };
    const rect = imgRef.current.getBoundingClientRect();

    const handleMove = (moveEvent) => {
      const currentX = isTouch ? moveEvent.touches[0].clientX : moveEvent.clientX;
      const currentY = isTouch ? moveEvent.touches[0].clientY : moveEvent.clientY;
      
      const deltaX = ((currentX - startX) / rect.width) * 100;
      const deltaY = ((currentY - startY) / rect.height) * 100;

      let newCrop = { ...startCrop };

      if (type === "move") {
        newCrop.x = Math.max(0, Math.min(100 - newCrop.w, startCrop.x + deltaX));
        newCrop.y = Math.max(0, Math.min(100 - newCrop.h, startCrop.y + deltaY));
      } else {
        // Resize handle dragging
        if (type === "t") {
          // Top edge handle (resize y and h)
          let newH = Math.max(10, Math.min(startCrop.y + startCrop.h, startCrop.h - deltaY));
          newCrop.y = startCrop.y + startCrop.h - newH;
          newCrop.h = newH;
        } else if (type === "b") {
          // Bottom edge handle (resize h)
          let newH = Math.max(10, Math.min(100 - startCrop.y, startCrop.h + deltaY));
          newCrop.h = newH;
        } else if (type === "l") {
          // Left edge handle (resize x and w)
          let newW = Math.max(10, Math.min(startCrop.x + startCrop.w, startCrop.w - deltaX));
          newCrop.x = startCrop.x + startCrop.w - newW;
          newCrop.w = newW;
        } else if (type === "r") {
          // Right edge handle (resize w)
          let newW = Math.max(10, Math.min(100 - startCrop.x, startCrop.w + deltaX));
          newCrop.w = newW;
        } else {
          // Resize corners (maintain aspect ratio)
          const imgAspect = rect.width / rect.height;
          const aspectMultiplier = aspect / imgAspect; // how w changes relative to h
          
          if (type === "br") {
            // Bottom-Right handle
            let newW = Math.max(10, Math.min(100 - startCrop.x, startCrop.w + deltaX));
            let newH = newW / aspectMultiplier;
            if (startCrop.y + newH > 100) {
              newH = 100 - startCrop.y;
              newW = newH * aspectMultiplier;
            }
            newCrop.w = newW;
            newCrop.h = newH;
          } else if (type === "bl") {
            // Bottom-Left handle
            let newW = Math.max(10, Math.min(startCrop.x + startCrop.w, startCrop.w - deltaX));
            let newH = newW / aspectMultiplier;
            if (startCrop.y + newH > 100) {
              newH = 100 - startCrop.y;
              newW = newH * aspectMultiplier;
            }
            if (startCrop.x + startCrop.w - newW < 0) {
              newW = startCrop.x + startCrop.w;
              newH = newW / aspectMultiplier;
            }
            newCrop.x = startCrop.x + startCrop.w - newW;
            newCrop.w = newW;
            newCrop.h = newH;
          } else if (type === "tr") {
            // Top-Right handle
            let newW = Math.max(10, Math.min(100 - startCrop.x, startCrop.w + deltaX));
            let newH = newW / aspectMultiplier;
            if (startCrop.y + startCrop.h - newH < 0) {
              newH = startCrop.y + startCrop.h;
              newW = newH * aspectMultiplier;
            }
            newCrop.y = startCrop.y + startCrop.h - newH;
            newCrop.w = newW;
            newCrop.h = newH;
          } else if (type === "tl") {
            // Top-Left handle
            let newW = Math.max(10, Math.min(startCrop.x + startCrop.w, startCrop.w - deltaX));
            let newH = newW / aspectMultiplier;
            if (startCrop.y + startCrop.h - newH < 0) {
              newH = startCrop.y + startCrop.h;
              newW = newH * aspectMultiplier;
            }
            if (startCrop.x + startCrop.w - newW < 0) {
              newW = startCrop.x + startCrop.w;
              newH = newW / aspectMultiplier;
            }
            newCrop.x = startCrop.x + startCrop.w - newW;
            newCrop.y = startCrop.y + startCrop.h - newH;
            newCrop.w = newW;
            newCrop.h = newH;
          }
        }
      }

      setCrop(newCrop);
    };

    const handleEnd = () => {
      if (isTouch) {
        document.removeEventListener("touchmove", handleMove);
        document.removeEventListener("touchend", handleEnd);
      } else {
        document.removeEventListener("mousemove", handleMove);
        document.removeEventListener("mouseup", handleEnd);
      }
    };

    if (isTouch) {
      document.addEventListener("touchmove", handleMove, { passive: false });
      document.addEventListener("touchend", handleEnd);
    } else {
      document.addEventListener("mousemove", handleMove);
      document.addEventListener("mouseup", handleEnd);
    }
  };

  const handleSave = () => {
    const img = imgRef.current;
    if (!img) return;
    
    const canvas = document.createElement("canvas");
    
    // Calculate actual pixel crop coordinates
    const cropX = (crop.x / 100) * img.naturalWidth;
    const cropY = (crop.y / 100) * img.naturalHeight;
    const cropW = (crop.w / 100) * img.naturalWidth;
    const cropH = (crop.h / 100) * img.naturalHeight;
    
    canvas.width = cropW;
    canvas.height = cropH;
    
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    
    // Draw cropped region on canvas with rounded corners
    ctx.beginPath();
    const r = Math.min(cropW, cropH) * 0.035; // rounded corner radius
    ctx.moveTo(r, 0);
    ctx.lineTo(cropW - r, 0);
    ctx.quadraticCurveTo(cropW, 0, cropW, r);
    ctx.lineTo(cropW, cropH - r);
    ctx.quadraticCurveTo(cropW, cropH, cropW - r, cropH);
    ctx.lineTo(r, cropH);
    ctx.quadraticCurveTo(0, cropH, 0, cropH - r);
    ctx.lineTo(0, r);
    ctx.quadraticCurveTo(0, 0, r, 0);
    ctx.closePath();
    ctx.clip();
    
    ctx.drawImage(img, cropX, cropY, cropW, cropH, 0, 0, cropW, cropH);
    
    // PNG keeps the transparent rounded corners; toBlob avoids a multi-MB base64 string.
    setSaving(true);
    canvas.toBlob((blob) => {
      if (!blob) {
        setSaving(false);
        throw new Error("Canvas export failed");
      }
      onSave(new File([blob], "crop.png", { type: "image/png" }));
    }, "image/png");
  };

  return (
    <div className="modal-backdrop" style={{ zIndex: 1000, background: "rgba(8, 8, 12, 0.85)", backdropFilter: "blur(8px)" }}>
      <div className="modal" style={{ 
        maxWidth: "600px", 
        width: "95%", 
        height: "85vh", 
        display: "flex", 
        flexDirection: "column", 
        padding: "24px",
        background: "rgba(18, 18, 28, 0.95)",
        border: "1px solid rgba(255, 255, 255, 0.08)",
        borderRadius: "16px",
        boxShadow: "0 20px 40px rgba(0, 0, 0, 0.6)"
      }} onClick={(e) => e.stopPropagation()}>
        <h3 style={{ margin: "0 0 6px 0", color: "#fff" }}>{t("crop.title")}</h3>
        <div style={{ fontSize: "12px", color: "var(--text-3)", marginBottom: "16px" }}>
          {t("crop.hint")}
        </div>
        
        {/* Cropping Workspace */}
        <div style={{ 
          flex: 1, 
          position: "relative", 
          background: "#050508", 
          borderRadius: "12px", 
          overflow: "hidden", 
          display: "flex", 
          alignItems: "center", 
          justifyContent: "center", 
          border: "1px solid rgba(255, 255, 255, 0.05)",
          padding: "20px"
        }}>
          {/* Relative Image Wrapper that aligns crop overlay exactly on top of the image bounds */}
          <div style={{ 
            position: "relative", 
            display: "inline-flex",
            maxWidth: "100%", 
            maxHeight: "100%" 
          }}>
            <img
              ref={imgRef}
              src={imagePath}
              alt="To crop"
              onLoad={handleImageLoad}
              style={{ maxWidth: "100%", maxHeight: "100%", display: "block", userSelect: "none", pointerEvents: "none", borderRadius: "4px" }}
            />
            
            {imgLoaded && (
              <div style={{
                position: "absolute",
                left: 0,
                top: 0,
                width: "100%",
                height: "100%",
                pointerEvents: "none"
              }}>
                {/* Dimmed Background Overlay */}
                <div style={{ position: "absolute", left: 0, top: 0, width: "100%", height: `${crop.y}%`, background: "rgba(0,0,0,0.65)", pointerEvents: "none" }} />
                <div style={{ position: "absolute", left: 0, top: `${crop.y + crop.h}%`, width: "100%", height: `${100 - crop.y - crop.h}%`, background: "rgba(0,0,0,0.65)", pointerEvents: "none" }} />
                <div style={{ position: "absolute", left: 0, top: `${crop.y}%`, width: `${crop.x}%`, height: `${crop.h}%`, background: "rgba(0,0,0,0.65)", pointerEvents: "none" }} />
                <div style={{ position: "absolute", left: `${crop.x + crop.w}%`, top: `${crop.y}%`, width: `${100 - crop.x - crop.w}%`, height: `${crop.h}%`, background: "rgba(0,0,0,0.65)", pointerEvents: "none" }} />
                
                {/* Visual Crop Box */}
                <div 
                  style={{
                    position: "absolute",
                    left: `${crop.x}%`,
                    top: `${crop.y}%`,
                    width: `${crop.w}%`,
                    height: `${crop.h}%`,
                    border: "2px solid var(--accent)",
                    boxShadow: "0 0 16px color-mix(in srgb, var(--danger) 40%, transparent)",
                    cursor: "move",
                    pointerEvents: "auto",
                  }}
                  onMouseDown={(e) => handleStartDrag(e, "move")}
                  onTouchStart={(e) => handleStartDrag(e, "move")}
                >
                  {/* Grid Lines */}
                  <div style={{ position: "absolute", left: "33.33%", top: 0, width: "1px", height: "100%", borderLeft: "1px dashed rgba(255,255,255,0.25)" }} />
                  <div style={{ position: "absolute", left: "66.66%", top: 0, width: "1px", height: "100%", borderLeft: "1px dashed rgba(255,255,255,0.25)" }} />
                  <div style={{ position: "absolute", left: 0, top: "33.33%", width: "100%", height: "1px", borderTop: "1px dashed rgba(255,255,255,0.25)" }} />
                  <div style={{ position: "absolute", left: 0, top: "66.66%", width: "100%", height: "1px", borderTop: "1px dashed rgba(255,255,255,0.25)" }} />
                  
                  {/* Edge Drag handles */}
                  <div 
                    style={{ position: "absolute", left: "50%", top: "-5px", width: "24px", height: "10px", background: "#fff", border: "2px solid var(--accent)", borderRadius: "5px", transform: "translateX(-50%)", cursor: "ns-resize", boxShadow: "0 2px 4px rgba(0,0,0,0.3)", pointerEvents: "auto", zIndex: 10 }}
                    onMouseDown={(e) => handleStartDrag(e, "t")}
                    onTouchStart={(e) => handleStartDrag(e, "t")}
                  />
                  <div 
                    style={{ position: "absolute", left: "50%", bottom: "-5px", width: "24px", height: "10px", background: "#fff", border: "2px solid var(--accent)", borderRadius: "5px", transform: "translateX(-50%)", cursor: "ns-resize", boxShadow: "0 2px 4px rgba(0,0,0,0.3)", pointerEvents: "auto", zIndex: 10 }}
                    onMouseDown={(e) => handleStartDrag(e, "b")}
                    onTouchStart={(e) => handleStartDrag(e, "b")}
                  />
                  <div 
                    style={{ position: "absolute", left: "-5px", top: "50%", width: "10px", height: "24px", background: "#fff", border: "2px solid var(--accent)", borderRadius: "5px", transform: "translateY(-50%)", cursor: "ew-resize", boxShadow: "0 2px 4px rgba(0,0,0,0.3)", pointerEvents: "auto", zIndex: 10 }}
                    onMouseDown={(e) => handleStartDrag(e, "l")}
                    onTouchStart={(e) => handleStartDrag(e, "l")}
                  />
                  <div 
                    style={{ position: "absolute", right: "-5px", top: "50%", width: "10px", height: "24px", background: "#fff", border: "2px solid var(--accent)", borderRadius: "5px", transform: "translateY(-50%)", cursor: "ew-resize", boxShadow: "0 2px 4px rgba(0,0,0,0.3)", pointerEvents: "auto", zIndex: 10 }}
                    onMouseDown={(e) => handleStartDrag(e, "r")}
                    onTouchStart={(e) => handleStartDrag(e, "r")}
                  />

                  {/* Corner Drag handles */}
                  <div 
                    style={{ position: "absolute", left: "-8px", top: "-8px", width: "16px", height: "16px", background: "#fff", border: "2px solid var(--accent)", borderRadius: "50%", cursor: "nwse-resize", boxShadow: "0 2px 4px rgba(0,0,0,0.3)", zIndex: 11 }}
                    onMouseDown={(e) => handleStartDrag(e, "tl")}
                    onTouchStart={(e) => handleStartDrag(e, "tl")}
                  />
                  <div 
                    style={{ position: "absolute", right: "-8px", top: "-8px", width: "16px", height: "16px", background: "#fff", border: "2px solid var(--accent)", borderRadius: "50%", cursor: "nesw-resize", boxShadow: "0 2px 4px rgba(0,0,0,0.3)", zIndex: 11 }}
                    onMouseDown={(e) => handleStartDrag(e, "tr")}
                    onTouchStart={(e) => handleStartDrag(e, "tr")}
                  />
                  <div 
                    style={{ position: "absolute", left: "-8px", bottom: "-8px", width: "16px", height: "16px", background: "#fff", border: "2px solid var(--accent)", borderRadius: "50%", cursor: "nesw-resize", boxShadow: "0 2px 4px rgba(0,0,0,0.3)", zIndex: 11 }}
                    onMouseDown={(e) => handleStartDrag(e, "bl")}
                    onTouchStart={(e) => handleStartDrag(e, "bl")}
                  />
                  <div 
                    style={{ position: "absolute", right: "-8px", bottom: "-8px", width: "16px", height: "16px", background: "#fff", border: "2px solid var(--accent)", borderRadius: "50%", cursor: "nwse-resize", boxShadow: "0 2px 4px rgba(0,0,0,0.3)", zIndex: 11 }}
                    onMouseDown={(e) => handleStartDrag(e, "br")}
                    onTouchStart={(e) => handleStartDrag(e, "br")}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
        
        {/* Modal Actions */}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: "12px", marginTop: "20px" }}>
          <button type="button" className="btn" style={{ padding: "8px 18px", borderRadius: "8px" }} onClick={onClose}>{t("common.cancel")}</button>
          <button type="button" className="btn btn-primary" style={{ padding: "8px 18px", borderRadius: "8px" }} onClick={handleSave} disabled={saving}>{saving ? t("crop.saving") : t("crop.save")}</button>
        </div>
      </div>
    </div>
  );
}
