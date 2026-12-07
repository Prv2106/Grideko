import { t } from "../i18n/index.js";

/** Checklist of binders for a selective backup export or import. `rows` are `{ id, name, cards }`; `selected` is a Set of ids. */
export default function BinderChecklist({ title, empty, rows, selected, onChange }) {
  function toggle(id) {
    const next = new Set(selected);
    if (!next.delete(id)) next.add(id);
    onChange(next);
  }

  return (
    <div className="selection-container">
      <div className="selection-header">
        <span className="selection-title">{title}</span>
        <div className="selection-actions">
          <button type="button" className="btn-text accent" onClick={() => onChange(new Set(rows.map((row) => row.id)))}>
            {t("common.selectAll")}
          </button>
          <button type="button" className="btn-text" onClick={() => onChange(new Set())}>{t("common.deselectAll")}</button>
        </div>
      </div>
      <div className="selection-list">
        {rows.length === 0 ? (
          <div className="selection-empty">{empty}</div>
        ) : rows.map((row) => (
          <div key={row.id} className="selection-row">
            <label className="selection-row-left">
              <input type="checkbox" checked={selected.has(row.id)} onChange={() => toggle(row.id)} />
              <span className="selection-row-name">{row.name}</span>
            </label>
            <span className="selection-row-count">{row.cards} {t("app.cards")}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
