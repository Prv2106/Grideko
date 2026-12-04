import { useState } from "react";
import { COLOR_PRESETS } from "../data/color-presets.js";

const PRESETS = [
  { label: "3x3", rows: 3, cols: 3 },
  { label: "3x4", rows: 4, cols: 3 },
  { label: "4x4", rows: 4, cols: 4 },
  { label: "2x2", rows: 2, cols: 2 },
  { label: "1x1", rows: 1, cols: 1 },
];

/** Binder creation dialog with preset and custom grid layouts. */
export default function CreateModal({ onClose, onCreate }) {
  const [name, setName] = useState("");
  const [preset, setPreset] = useState("3x3");
  const [customRows, setCustomRows] = useState(3);
  const [customCols, setCustomCols] = useState(3);
  const [color, setColor] = useState("#0f0f11");

  function submit(event) {
    event.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) return;
    if (preset === "custom") {
      onCreate(trimmedName, customRows, customCols, color);
      return;
    }
    const selected = PRESETS.find((item) => item.label === preset);
    onCreate(trimmedName, selected.rows, selected.cols, color);
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal" onClick={(event) => event.stopPropagation()} onSubmit={submit}>
        <h3>Nuovo Raccoglitore</h3>
        <div className="field">
          <label htmlFor="binder-name">Nome</label>
          <input id="binder-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="es. Collezione principale" autoFocus required />
        </div>
        <div className="field">
          <label>Layout pagina</label>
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
              Custom
            </button>
          </div>
        </div>
        {preset === "custom" && (
          <div style={{ display: "flex", gap: 12 }}>
            <div className="field" style={{ flex: 1 }}>
              <label htmlFor="binder-columns">Colonne</label>
              <input id="binder-columns" type="number" min="1" max="10" value={customCols} onChange={(event) => setCustomCols(parseInt(event.target.value, 10) || 1)} />
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label htmlFor="binder-rows">Righe</label>
              <input id="binder-rows" type="number" min="1" max="10" value={customRows} onChange={(event) => setCustomRows(parseInt(event.target.value, 10) || 1)} />
            </div>
          </div>
        )}
        <div className="field">
          <label>Colore Copertina</label>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "6px" }}>
            {COLOR_PRESETS.map((item) => (
              <button
                type="button"
                key={item.value}
                className={"grid-preset" + (color === item.value ? " active" : "")}
                style={{ display: "flex", alignItems: "center", gap: "6px", padding: "6px 10px" }}
                onClick={() => setColor(item.value)}
              >
                <span
                  style={{
                    width: "10px",
                    height: "10px",
                    borderRadius: "50%",
                    background: item.value,
                    display: "inline-block",
                    border: "1px solid rgba(255,255,255,0.1)",
                  }}
                />
                {item.name}
              </button>
            ))}
          </div>
        </div>
        <div className="modal-actions" style={{ marginTop: "24px" }}>
          <button type="button" className="btn" onClick={onClose}>Annulla</button>
          <button type="submit" className="btn btn-primary">Crea</button>
        </div>
      </form>
    </div>
  );
}
