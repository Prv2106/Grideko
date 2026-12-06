import { useState } from "react";

/** "⋯" button with a small action list; closes when focus leaves it. Actions: [{ label, onClick, danger? }]. */
export default function ActionMenu({ label, actions }) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className="action-menu"
      onClick={(event) => event.stopPropagation()}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    >
      <button type="button" className="action-menu-btn" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        ⋯
      </button>
      {open && (
        <div className="action-menu-list" role="menu">
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              role="menuitem"
              className={action.danger ? "danger" : undefined}
              onClick={() => { setOpen(false); action.onClick(); }}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
