import { useState } from "react";
import { t } from "../i18n/index.js";

/** Launch notice: the app asks GitHub for new versions (ADR 0012). "Don't remind me" hides it for good. */
export default function UpdateNotice({ onClose, onOpenSettings }) {
  const [forget, setForget] = useState(false);
  const close = () => onClose(forget);
  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="update-notice-title" onClick={(event) => event.stopPropagation()}>
        <h3 id="update-notice-title">{t("update.noticeTitle")}</h3>
        <p>{t("update.noticeText")}</p>
        <label className="settings-toggle">
          <span>{t("update.dontRemind")}</span>
          <input type="checkbox" checked={forget} onChange={(event) => setForget(event.target.checked)} />
        </label>
        <div className="modal-actions">
          <button type="button" className="btn" onClick={() => { close(); onOpenSettings(); }}>{t("settings.title")}</button>
          <button type="button" className="btn btn-accent" onClick={close}>{t("common.close")}</button>
        </div>
      </div>
    </div>
  );
}
