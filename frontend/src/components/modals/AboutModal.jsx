import { t } from "../../i18n/index.js";
/** App information: license, data sources and trademark disclaimer. */
export default function AboutModal({ onClose }) {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal about-modal" onClick={(event) => event.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="about-title">
        <img src="/logo.jpg" alt="" className="about-logo" />
        <h3 id="about-title">Grideko</h3>
        <p>{t("about.intro")}</p>
        <p>{t("about.sources")}</p>
        <p>{t("about.updates")}</p>
        <p className="about-disclaimer">{t("about.disclaimer")}</p>
        <p className="about-disclaimer">{t("about.license")}</p>
        <p className="about-disclaimer">{t("about.credit")}</p>
        <div className="modal-actions">
          <button type="button" className="btn btn-accent" onClick={onClose}>{t("common.close")}</button>
        </div>
      </div>
    </div>
  );
}
