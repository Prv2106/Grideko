import { useState } from "react";
import { COLOR_PRESETS, POCKET_COLOR_PRESETS } from "../data/color-presets.js";
import { t } from "../i18n/index.js";

const PRESETS = [
  { label: "3x3", rows: 3, cols: 3 },
  { label: "3x4", rows: 4, cols: 3 },
  { label: "4x4", rows: 4, cols: 4 },
  { label: "2x2", rows: 2, cols: 2 },
  { label: "1x1", rows: 1, cols: 1 },
];

function ColorField({ label, presets, value, onChange }) {
  return (
    <div className="field">
      <label>{label}</label>
      <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "6px" }}>
        {presets.map((item) => (
          <button
            type="button"
            key={item.value}
            className={"grid-preset" + (value === item.value ? " active" : "")}
            style={{ display: "flex", alignItems: "center", gap: "6px", padding: "6px 10px" }}
            onClick={() => onChange(item.value)}
          >
            <span
              style={{
                width: "10px",
                height: "10px",
                borderRadius: "50%",
                background: item.value,
                display: "inline-block",
                border: "1px solid var(--line-strong)",
              }}
            />
            {t(item.name)}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Binder creation dialog with preset and custom grid layouts. */
export default function CreateModal({ onClose, onCreate }) {
  const [name, setName] = useState("");
  const [preset, setPreset] = useState("3x3");
  const [customRows, setCustomRows] = useState(3);
  const [customCols, setCustomCols] = useState(3);
  const [color, setColor] = useState(COLOR_PRESETS[0].value);
  const [pocketColor, setPocketColor] = useState(POCKET_COLOR_PRESETS[0].value);
  const [submitting, setSubmitting] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName || submitting) return;
    const { rows, cols } = preset === "custom"
      ? { rows: customRows, cols: customCols }
      : PRESETS.find((item) => item.label === preset);
    // Blocks double submits that would create duplicate binders.
    setSubmitting(true);
    try {
      await onCreate(trimmedName, rows, cols, color, pocketColor);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal" role="dialog" aria-modal="true" aria-labelledby="create-title" onClick={(event) => event.stopPropagation()} onSubmit={submit}>
        <h3 id="create-title">{t("create.title")}</h3>
        <div className="field">
          <label htmlFor="binder-name">{t("create.name")}</label>
          <input id="binder-name" value={name} onChange={(event) => setName(event.target.value)} placeholder={t("create.namePlaceholder")} autoFocus required />
        </div>
        <div className="field">
          <label>{t("create.layout")}</label>
          <div className="grid-presets">
            {PRESETS.map((item) => (
              <button
                type="button"
                key={item.label}
                className={"grid-preset" + (preset === item.label ? " active" : "")}
                onClick={() => setPreset(item.label)}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              className={"grid-preset" + (preset === "custom" ? " active" : "")}
              onClick={() => setPreset("custom")}
            >
              {t("create.custom")}
            </button>
          </div>
        </div>
        {preset === "custom" && (
          <div style={{ display: "flex", gap: 12 }}>
            <div className="field" style={{ flex: 1 }}>
              <label htmlFor="binder-columns">{t("create.columns")}</label>
              <input id="binder-columns" type="number" min="1" max="10" value={customCols} onChange={(event) => setCustomCols(parseInt(event.target.value, 10) || 1)} />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label htmlFor="binder-rows">{t("create.rows")}</label>
              <input id="binder-rows" type="number" min="1" max="10" value={customRows} onChange={(event) => setCustomRows(parseInt(event.target.value, 10) || 1)} />
            </div>
          </div>
        )}
        <ColorField label={t("create.coverColor")} presets={COLOR_PRESETS} value={color} onChange={setColor} />
        <ColorField label={t("create.pocketColor")} presets={POCKET_COLOR_PRESETS} value={pocketColor} onChange={setPocketColor} />
        <div className="modal-actions" style={{ marginTop: "24px" }}>
          <button type="button" className="btn" onClick={onClose}>{t("common.cancel")}</button>
          <button type="submit" className="btn btn-primary" disabled={submitting}>{submitting ? t("create.creating") : t("create.submit")}</button>
        </div>
      </form>
    </div>
  );
}
