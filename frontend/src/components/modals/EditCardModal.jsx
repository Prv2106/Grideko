import { IconDownload, IconUpload } from "../icons.jsx";
import { isOnlineCard } from "../../utils/cards.js";
import { t } from "../../i18n/index.js";

/** Card detail editor with image replacement and metadata; link and price only for online cards. */
export default function EditCardModal({
  editingCard,
  form,
  setForm,
  folders,
  isSaving,
  dragOver,
  fileInputRef,
  onClose,
  onSave,
  onImageSelect,
  onDragOver,
  onDragLeave,
  onDrop,
  onDownloadImage,
}) {
  const online = isOnlineCard(editingCard);
  // A click outside never discards unsaved edits; the close button and Escape still do.
  const isDirty =
    form.name !== (editingCard.name || "") ||
    form.cardUrl !== (editingCard.cardUrl || "") ||
    String(form.lowPrice ?? "") !== String(editingCard.lowPrice ?? "") ||
    form.language !== (editingCard.language || "-") ||
    form.condition !== (editingCard.condition || "-") ||
    form.description !== (editingCard.description || "") ||
    (form.folderId || null) !== (editingCard.folderId || null);
  return (
  <div className="glass-backdrop" style={{ zIndex: 1100 }} onClick={() => { if (!isSaving && !isDirty) onClose(); }}>
    <div className="glass-modal" role="dialog" aria-modal="true" aria-label={t("cardEdit.title")} style={{ maxWidth: "720px", height: "80vh", maxHeight: "540px" }} onClick={e => e.stopPropagation()}>
      {isSaving && (
        <div className="detail-loading-overlay">
          <div className="glass-spinner-large"></div>
          <div style={{ color: "var(--text-1)", fontSize: "14px", fontWeight: "600" }}>{t("common.saving")}</div>
        </div>
      )}
      
      <div className="glass-header">
        <h2>{t("cardEdit.title")}</h2>
        <button className="glass-close-btn" disabled={isSaving} onClick={onClose}>&times;</button>
      </div>
      
      <div className="card-detail-layout">
        {/* Left Column: Image with replacement options */}
        <div className="card-detail-left">
          <div 
            className="detail-image-container"
            onClick={() => { if (!isSaving) fileInputRef.current?.click(); }}
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
          >
            <img src={form.imagePath || editingCard.imagePath} alt={form.name} />
            {!isSaving && (
              <div className="detail-image-overlay">
                <IconUpload />
                <div>{t("cardEdit.replaceImage")}</div>
              </div>
            )}
            {dragOver && (
              <div className="detail-drag-overlay">
                <IconUpload />
                <div>{t("cardEdit.dropToReplace")}</div>
              </div>
            )}
          </div>
          <input 
            ref={fileInputRef} 
            type="file" 
            accept="image/*" 
            hidden 
            onChange={onImageSelect} 
          />
          <div style={{ fontSize: "11px", color: "var(--text-3)", textAlign: "center", marginBottom: "8px" }}>
            {t("cardEdit.aspectHint")}
          </div>
          <button
            type="button"
            className="btn btn-sm"
            style={{ width: "100%", justifyContent: "center", gap: "6px", display: "flex", alignItems: "center" }}
            onClick={() => onDownloadImage(form.imagePath || editingCard.imagePath, form.name)}
          >
            <IconDownload /> {t("cardEdit.downloadImage")}
          </button>
        </div>

        {/* Right Column: Details forms */}
        <div className="card-detail-right">
          <form onSubmit={onSave} className="detail-form">
            <div className="detail-form-group full-width">
              <label className="detail-label" htmlFor="card-name">{t("cardEdit.name")}</label>
              <input 
                id="card-name"
                type="text"
                className="detail-input"
                value={form.name}
                onChange={e => setForm(prev => ({ ...prev, name: e.target.value }))}
                required
                disabled={isSaving}
              />
            </div>

            {online && (
              <div className="detail-form-group full-width">
                <label className="detail-label" htmlFor="card-url">{t("cardEdit.link")}</label>
                <input 
                  id="card-url"
                  type="url"
                  placeholder={t("pocket.linkPlaceholder")}
                  className="detail-input"
                  value={form.cardUrl || ""}
                  onChange={e => setForm(prev => ({ ...prev, cardUrl: e.target.value }))}
                  disabled={isSaving}
                />
              </div>
            )}

            <div className="detail-form-group full-width">
              <label className="detail-label" htmlFor="card-folder">{t("cardEdit.folder")}</label>
              <select 
                id="card-folder"
                className="detail-select"
                value={form.folderId || ""}
                onChange={e => setForm(prev => ({ ...prev, folderId: e.target.value || null }))}
                disabled={isSaving}
              >
                <option value="">{t("library.noFolder")}</option>
                {folders.map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>

            {/* Card Metadata (Editable) */}
            <div className="detail-form-row">
              <div className="detail-form-group">
                <label className="detail-label" htmlFor="card-condition">{t("cardEdit.condition")}</label>
                <select 
                  id="card-condition"
                  className="detail-select"
                  value={form.condition || "-"}
                  onChange={e => setForm(prev => ({ ...prev, condition: e.target.value }))}
                  disabled={isSaving}
                >
                  <option value="-">-</option>
                  <option value="Mint">Mint (M)</option>
                  <option value="NM">Near Mint (NM)</option>
                  <option value="ex">Excellent (EX)</option>
                  <option value="good">Good (GD)</option>
                  <option value="light played">Light Played (LP)</option>
                  <option value="played">Played (PL)</option>
                  <option value="poor">Poor (PO)</option>
                </select>
              </div>
              <div className="detail-form-group">
                <label className="detail-label" htmlFor="card-language">{t("cardEdit.language")}</label>
                <select 
                  id="card-language"
                  className="detail-select"
                  value={form.language || "-"}
                  onChange={e => setForm(prev => ({ ...prev, language: e.target.value }))}
                  disabled={isSaving}
                >
                  <option value="-">-</option>
                  <option value="EN">{t("lang.EN")}</option>
                  <option value="IT">{t("lang.IT")}</option>
                  <option value="ZH-TW">{t("lang.ZH-TW")}</option>
                  <option value="ZH-CN">{t("lang.ZH-CN")}</option>
                  <option value="JA">{t("lang.JA")}</option>
                  {/* Magic cards come in French and German too: without these the select lost their language. */}
                  <option value="FR">{t("lang.FR")}</option>
                  <option value="DE">{t("lang.DE")}</option>
                </select>
              </div>
            </div>

            {online && (
              <div className="detail-form-group full-width">
                <label className="detail-label" htmlFor="card-price">{t("cardEdit.price")}</label>
                <input 
                  id="card-price"
                  type="number"
                  step="0.01"
                  min="0"
                  className="detail-input"
                  placeholder="0.00"
                  value={form.lowPrice !== undefined && form.lowPrice !== null ? form.lowPrice : ""}
                  onChange={e => setForm(prev => ({ ...prev, lowPrice: e.target.value === "" ? null : parseFloat(e.target.value) }))}
                  disabled={isSaving}
                />
                <p className="settings-hint">{t("price.hint")} {t("price.editable")}</p>
              </div>
            )}

            <div className="detail-form-group full-width" style={{ flex: 1, minHeight: "80px" }}>
              <label className="detail-label" htmlFor="card-description">{t("cardEdit.notes")}</label>
              <textarea 
                id="card-description"
                className="detail-textarea"
                placeholder={t("cardEdit.notesPlaceholder")}
                value={form.description || ""}
                onChange={e => setForm(prev => ({ ...prev, description: e.target.value }))}
                style={{ height: "100%", minHeight: "60px", resize: "none" }}
                disabled={isSaving}
              />
            </div>

            <div style={{ display: "flex", gap: "10px", marginTop: "4px" }}>
              <button 
                type="button" 
                onClick={onClose}
                className="btn"
                style={{ flex: 1, padding: "10px", fontSize: "13px" }}
                disabled={isSaving}
              >
                {t("common.cancel")}
              </button>
              <button 
                type="submit"
                className="btn btn-primary"
                style={{ flex: 1, padding: "10px", fontSize: "13px" }}
                disabled={isSaving}
              >
                {t("common.save")}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  </div>
  );
}
