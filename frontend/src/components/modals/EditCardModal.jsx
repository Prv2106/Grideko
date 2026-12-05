import { IconDownload, IconUpload } from "../icons.jsx";

/** Card detail editor with image replacement, link, price and metadata fields. */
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
  onLinkOnline,
}) {
  return (
  <div className="liquid-glass-backdrop" style={{ zIndex: 1100 }} onClick={() => { if (!isSaving) onClose(); }}>
    <div className="liquid-glass-modal" style={{ maxWidth: "720px", height: "80vh", maxHeight: "540px" }} onClick={e => e.stopPropagation()}>
      {isSaving && (
        <div className="detail-loading-overlay">
          <div className="liquid-glass-spinner-large"></div>
          <div style={{ color: "var(--text-1)", fontSize: "14px", fontWeight: "600" }}>Salvataggio in corso...</div>
        </div>
      )}
      
      <div className="liquid-glass-header">
        <h2>Dettagli Carta</h2>
        <button className="liquid-glass-close-btn" disabled={isSaving} onClick={onClose}>&times;</button>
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
                <div>Clicca, trascina o incolla un'immagine per sostituirla</div>
              </div>
            )}
            {dragOver && (
              <div className="detail-drag-overlay">
                <IconUpload />
                <div>Rilascia per sostituire</div>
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
          <div style={{ fontSize: "10px", color: "var(--text-3)", textAlign: "center", marginBottom: "8px" }}>
            Dimensione consigliata: 2:3 rapporto d'aspetto
          </div>
          <button
            type="button"
            className="btn btn-sm"
            style={{ width: "100%", justifyContent: "center", gap: "6px", display: "flex", alignItems: "center" }}
            onClick={() => onDownloadImage(form.imagePath || editingCard.imagePath, form.name)}
          >
            <IconDownload /> Scarica Immagine
          </button>
        </div>

        {/* Right Column: Details forms */}
        <div className="card-detail-right">
          <form onSubmit={onSave} className="detail-form">
            <div className="detail-form-group full-width">
              <label className="detail-label" htmlFor="card-name">Nome Carta</label>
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

            <div className="detail-form-group full-width">
              <label className="detail-label" htmlFor="card-url">Link Carta</label>
              <input 
                id="card-url"
                type="url"
                placeholder="https://..."
                className="detail-input"
                value={form.cardUrl || ""}
                onChange={e => setForm(prev => ({ ...prev, cardUrl: e.target.value }))}
                disabled={isSaving}
              />
            </div>

            <div className="detail-form-group full-width">
              <span className="detail-label">Prezzo automatico</span>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "12px", color: "var(--text-2)" }}>
                <span style={{ flex: 1 }}>
                  {editingCard.externalId
                    ? `Collegata: ${editingCard.game} ${editingCard.externalId}`
                    : "Non collegata: il prezzo resta quello inserito a mano."}
                </span>
                <button type="button" className="btn" onClick={onLinkOnline} disabled={isSaving}>
                  {editingCard.externalId ? "Cambia collegamento" : "Collega a carta online"}
                </button>
              </div>
            </div>

            <div className="detail-form-group full-width">
              <label className="detail-label" htmlFor="card-folder">Cartella</label>
              <select 
                id="card-folder"
                className="detail-select"
                value={form.folderId || ""}
                onChange={e => setForm(prev => ({ ...prev, folderId: e.target.value || null }))}
                disabled={isSaving}
              >
                <option value="">Nessuna Cartella</option>
                {folders.map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>

            {/* Card Metadata (Editable) */}
            <div className="detail-form-row">
              <div className="detail-form-group">
                <label className="detail-label" htmlFor="card-condition">Condizione</label>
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
                <label className="detail-label" htmlFor="card-language">Lingua</label>
                <select 
                  id="card-language"
                  className="detail-select"
                  value={form.language || "-"}
                  onChange={e => setForm(prev => ({ ...prev, language: e.target.value }))}
                  disabled={isSaving}
                >
                  <option value="-">-</option>
                  <option value="EN">Inglese</option>
                  <option value="IT">Italiano</option>
                  <option value="ZH-CN">Cinese-s</option>
                  <option value="JA">Giapponese</option>
                </select>
              </div>
            </div>

            <div className="detail-form-group full-width">
              <label className="detail-label" htmlFor="card-price">Prezzo Minimo (€)</label>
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
            </div>

            <div className="detail-form-group full-width" style={{ flex: 1, minHeight: "80px" }}>
              <label className="detail-label" htmlFor="card-description">Descrizione / Note</label>
              <textarea 
                id="card-description"
                className="detail-textarea"
                placeholder="Scrivi qui delle note per questa carta che rimarranno salvate..."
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
                Annulla
              </button>
              <button 
                type="submit"
                className="btn btn-primary"
                style={{ flex: 1, padding: "10px", fontSize: "13px" }}
                disabled={isSaving}
              >
                Salva
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  </div>
  );
}
