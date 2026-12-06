import ActionMenu from "./ActionMenu.jsx";
import { t } from "../i18n/index.js";

/** Sidebar binder list: color dot, name and page count; actions live behind "⋯". */
export default function BinderList({ binders, shelves, activeId, onOpen, onDuplicate, onRename, onMove, onDelete }) {
  if (binders.length === 0) {
    return (
      <div className="empty">
        <div className="empty-title">{t("binders.emptyTitle")}</div>
        <div className="empty-desc">{t("binders.emptyDesc")}</div>
      </div>
    );
  }
  return (
    <ul className="binder-list">
      {binders.map((binder) => (
        <li key={binder.id} className={"binder-row" + (activeId === binder.id ? " active" : "")}>
          <button type="button" className="binder-row-main" onClick={() => onOpen(binder.id)}>
            <span className="binder-dot" style={{ background: binder.color }} />
            <span className="binder-row-name">{binder.name}</span>
            <span className="binder-row-meta">{t("binders.pageCount", { count: binder.pages.length })}</span>
          </button>
          <ActionMenu
            label={t("binders.actions", { name: binder.name })}
            actions={[
              { label: t("common.duplicate"), onClick: () => onDuplicate(binder) },
              { label: t("common.rename"), onClick: () => onRename(binder) },
              ...shelves
                .filter((shelf) => shelf.id !== binder.shelfId)
                .map((shelf) => ({ label: t("binders.moveTo", { name: shelf.name }), onClick: () => onMove(binder.id, shelf.id) })),
              { label: t("common.delete"), danger: true, onClick: () => onDelete(binder.id) },
            ]}
          />
        </li>
      ))}
    </ul>
  );
}
