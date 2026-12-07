import { useEffect, useRef, useState } from "react";

/**
 * "⋯" menu button with a small action list (WAI-ARIA menu button): opening focuses the first action, arrows move
 * between actions, Escape closes and returns focus, and leaving with Tab or a click outside closes it.
 * Actions: [{ label, onClick, danger? }].
 */
export default function ActionMenu({ label, actions }) {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    if (open) listRef.current.querySelector("[role='menuitem']").focus();
  }, [open]);

  function handleKeyDown(event) {
    if (!open) return;
    if (event.key === "Escape") {
      event.stopPropagation(); // Only the menu closes, not the dialog or view behind it.
      setOpen(false);
      buttonRef.current.focus();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const items = [...listRef.current.querySelectorAll("[role='menuitem']")];
      const step = event.key === "ArrowDown" ? 1 : -1;
      items[(items.indexOf(document.activeElement) + step + items.length) % items.length].focus();
    }
  }

  return (
    <div
      className="action-menu"
      onClick={(event) => event.stopPropagation()}
      onKeyDown={handleKeyDown}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    >
      <button ref={buttonRef} type="button" className="action-menu-btn" aria-label={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        ⋯
      </button>
      {open && (
        <div ref={listRef} className="action-menu-list" role="menu">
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
