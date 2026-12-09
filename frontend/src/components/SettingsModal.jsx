import { useRef } from "react";
import { IconDownload, IconFeedback, IconRestore, IconTrash, IconUpload } from "./icons.jsx";
import { LANGUAGES, getLanguage, locale, setLanguage, t } from "../i18n/index.js";

function Toggle({ label, checked, onChange }) {
  return (
    <label className="settings-toggle">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
    </label>
  );
}

/** Settings dialog: appearance, backup and the recently deleted binders. */
export default function SettingsModal({
  onClose, theme, onThemeChange, shelfOnStart, onShelfOnStartChange, animations, onAnimationsChange, music, onMusicChange, updateCheck, onUpdateCheckChange,
  onExport, onImport, recentlyDeleted, onRestore, onPermanentDelete, onFeedback,
}) {
  const fileRef = useRef(null);
  return (
    <div className="glass-backdrop" onClick={onClose}>
      <div className="glass-modal compact settings-modal" role="dialog" aria-modal="true" aria-label={t("settings.title")} onClick={(event) => event.stopPropagation()}>
        <div className="glass-header">
          <h2>{t("settings.title")}</h2>
          <button className="glass-close-btn" onClick={onClose} aria-label={t("common.close")}>&times;</button>
        </div>

        <section className="settings-section">
          <h3>{t("settings.appearance")}</h3>
          <label className="settings-toggle">
            <span>{t("settings.language")}</span>
            <select className="library-folder-select settings-select" value={getLanguage()} onChange={(event) => setLanguage(event.target.value)} aria-label={t("settings.language")}>
              {Object.entries(LANGUAGES).map(([code, { label }]) => <option key={code} value={code}>{label}</option>)}
            </select>
          </label>
          <label className="settings-toggle">
            <span>{t("settings.theme")}</span>
            <select className="library-folder-select settings-select" value={theme} onChange={(event) => onThemeChange(event.target.value)} aria-label={t("settings.theme")}>
              {["system", "light", "dark"].map((value) => <option key={value} value={value}>{t(`settings.theme.${value}`)}</option>)}
            </select>
          </label>
          <Toggle label={t("settings.shelfOnStart")} checked={shelfOnStart} onChange={onShelfOnStartChange} />
          <Toggle label={t("settings.animations")} checked={animations} onChange={onAnimationsChange} />
          <Toggle label={t("settings.music")} checked={music} onChange={onMusicChange} />
        </section>

        <section className="settings-section">
          <h3>{t("settings.updates")}</h3>
          <p className="settings-hint">{t("settings.updatesHint")}</p>
          <Toggle label={t("settings.updateCheck")} checked={updateCheck} onChange={onUpdateCheckChange} />
        </section>

        <section className="settings-section">
          <h3>{t("settings.feedback")}</h3>
          <p className="settings-hint">{t("settings.feedbackHint")}</p>
          <div className="settings-buttons">
            <button type="button" className="btn btn-sm" onClick={onFeedback}><IconFeedback /> {t("feedback.title")}</button>
          </div>
        </section>

        <section className="settings-section">
          <h3>{t("settings.backup")}</h3>
          <p className="settings-hint">{t("settings.backupHint")}</p>
          <div className="settings-buttons">
            <button type="button" className="btn btn-sm" onClick={onExport}><IconDownload /> {t("settings.export")}</button>
            <button type="button" className="btn btn-sm" onClick={() => fileRef.current.click()}><IconUpload /> {t("settings.import")}</button>
          </div>
          <input ref={fileRef} type="file" accept=".zip" hidden data-testid="backup-input" onChange={onImport} />
        </section>

        <section className="settings-section">
          <h3>{t("settings.recentlyDeleted")}</h3>
          {recentlyDeleted.length === 0 ? (
            <p className="settings-hint">{t("settings.noneDeleted")}</p>
          ) : (
            <div className="deleted-list">
              {recentlyDeleted.map((binder) => (
                <div key={binder.id} className="deleted-item">
                  <div style={{ display: "flex", flexDirection: "column", minWidth: 0, flex: 1 }}>
                    <div className="deleted-item-name" title={binder.name}>{binder.name}</div>
                    <div className="deleted-item-meta">
                      {binder.cols}x{binder.rows} - {new Date(binder.deletedAt).toLocaleDateString(locale(), { hour: "2-digit", minute: "2-digit" })}
                    </div>
                  </div>
                  <div className="deleted-item-actions">
                    <button className="btn-restore" onClick={() => onRestore(binder.id)} title={t("settings.restoreTitle")} aria-label={t("settings.restore", { name: binder.name })}>
                      <IconRestore />
                    </button>
                    <button className="btn-perm-delete" onClick={() => onPermanentDelete(binder.id)} title={t("settings.deleteForeverTitle")} aria-label={t("settings.deleteForever", { name: binder.name })}>
                      <IconTrash />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
