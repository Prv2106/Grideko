import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { IconLibrary, IconPlus, IconSettings } from "./icons.jsx";
import ActionMenu from "./ActionMenu.jsx";
import { useEvent } from "../hooks/useEvent.js";
import { t } from "../i18n/index.js";

const SPINES_PER_SHELF = 8;
const BINDER_MIME = "application/x-grideko-binder";
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";

// Dust in the lamp light: [x % across the cone, size px, duration s, delay s, drift px]. Fixed, so renders are stable.
const DUST = Array.from({ length: 18 }, (_, i) => [
  8 + ((i * 37) % 84), 2 + (i % 3), 16 + ((i * 7) % 12), -((i * 5.3) % 24), ((i % 5) - 2) * 14,
]);

// Spine thickness follows the page count, like a real binder.
function spineWidth(binder) {
  return 46 + Math.min(binder.pages.length, 40) * 0.6;
}

/**
 * The binder pulled off the shelf: it grows from the spine into a centered cover,
 * the zipper runs along the edge and the cover swings open. Only transform and
 * opacity animate, so the compositor does the work and layout never runs.
 */
function OpeningBinder({ binder, from, onDone }) {
  const rootRef = useRef(null);
  const dimRef = useRef(null);
  const spineRef = useRef(null);
  const pullerRef = useRef(null);
  const coverRef = useRef(null);
  // Stable, so parent re-renders during the animation do not restart it.
  const done = useEvent(onDone);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const to = root.getBoundingClientRect();
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    const sx = from.width / to.width;
    const sy = from.height / to.height;
    let cancelled = false;

    async function run() {
      // The room dissolves into the app background while the binder comes out, so the switch to the binder view has no jump.
      dimRef.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1100, easing: "ease-in-out", fill: "forwards" });
      const grow = root.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})` },
        { transform: `translate(${dx * 0.7}px, ${dy * 0.7 - 24}px) scale(${sx * 1.6}, ${sy * 1.08})`, offset: 0.3 },
        { transform: "none" },
      ], { duration: 620, easing: EASE_OUT, fill: "forwards" });
      spineRef.current.animate([{ opacity: 1 }, { opacity: 1, offset: 0.3 }, { opacity: 0 }], { duration: 620, fill: "forwards" });
      await grow.finished;
      await pullerRef.current.animate(
        [{ transform: "translateY(0)" }, { transform: `translateY(${to.height - 28}px)` }],
        { duration: 300, easing: "ease-in-out", fill: "forwards" }
      ).finished;
      await coverRef.current.animate(
        [{ transform: "rotateY(0deg)", opacity: 1 }, { transform: "rotateY(-115deg)", opacity: 0 }],
        { duration: 340, easing: "ease-in", fill: "forwards" }
      ).finished;
      if (!cancelled) done();
    }
    run();
    return () => { cancelled = true; };
  }, [from, done]);

  return (
    <div className="shelf-opening-backdrop">
      <div ref={dimRef} className="shelf-opening-dim" />
      <div ref={rootRef} className="shelf-opening" style={{ "--binder-color": binder.color }}>
        <div className="shelf-opening-lining" />
        <div ref={coverRef} className="shelf-opening-cover">
          <div className="binder-texture-overlay" />
        </div>
        <div ref={pullerRef} className="shelf-opening-puller" />
        <div ref={spineRef} className="shelf-spine-face" />
      </div>
    </div>
  );
}

function chunk(items, size) {
  const rows = [];
  for (let index = 0; index < items.length; index += size) rows.push(items.slice(index, index + size));
  return rows;
}

/** One titled shelf; spines dropped on it move their binder here. */
function ShelfSection({ shelf, binders, canDelete, openingId, onSpineClick, onCreate, onRename, onDelete, onMoveBinder }) {
  const [dropping, setDropping] = useState(false);
  const accepts = (event) => event.dataTransfer.types.includes(BINDER_MIME);

  return (
    <section
      className={"shelf-section" + (dropping ? " drop-target" : "")}
      aria-label={shelf.name}
      onDragOver={(event) => { if (accepts(event)) { event.preventDefault(); setDropping(true); } }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setDropping(false); }}
      onDrop={(event) => {
        if (!accepts(event)) return;
        event.preventDefault();
        setDropping(false);
        const binderId = event.dataTransfer.getData(BINDER_MIME);
        if (!binders.some((binder) => binder.id === binderId)) onMoveBinder(binderId, shelf.id);
      }}
    >
      <div className="shelf-plate">
        <h2 className="shelf-plate-name" onDoubleClick={() => onRename(shelf)} title={t("shelf.renameHint")}>{shelf.name}</h2>
        <ActionMenu
          label={t("shelf.actions", { name: shelf.name })}
          actions={[
            { label: t("common.rename"), onClick: () => onRename(shelf) },
            ...(canDelete ? [{ label: t("common.delete"), danger: true, onClick: () => onDelete(shelf) }] : []),
          ]}
        />
      </div>
      {chunk([...binders, null], SPINES_PER_SHELF).map((row, rowIndex) => (
        <div key={rowIndex} className="shelf-row">
          <div className="shelf-books">
            {row.map((binder) => binder ? (
              <button
                key={binder.id}
                type="button"
                draggable
                className={"shelf-spine" + (openingId === binder.id ? " pulled" : "")}
                style={{ "--binder-color": binder.color, width: spineWidth(binder) }}
                onClick={(event) => onSpineClick(binder, event)}
                onDragStart={(event) => {
                  event.dataTransfer.setData(BINDER_MIME, binder.id);
                  event.dataTransfer.effectAllowed = "move";
                }}
                title={t("shelf.open", { name: binder.name })}
              >
                <span className="shelf-spine-label">{binder.name}</span>
                <span className="shelf-spine-meta">{binder.cols}×{binder.rows}</span>
              </button>
            ) : (
              <button key="new" type="button" className="shelf-spine shelf-spine-new" onClick={() => onCreate(shelf.id)} title={t("shelf.newIn", { name: shelf.name })}>
                <IconPlus />
                <span className="shelf-spine-label">{t("shelf.new")}</span>
              </button>
            ))}
          </div>
          <div className="shelf-plank" />
        </div>
      ))}
    </section>
  );
}

/**
 * Full-window landing screen: a bookcase in a room, one titled shelf per group of binders.
 * A click pulls a binder out and opens it; spines can be dragged to another shelf.
 */
export default function Shelf({
  shelves, binders, animate, onOpen, onCreate, onPrepare,
  onAddShelf, onRenameShelf, onDeleteShelf, onMoveBinder, onOpenLibrary, onOpenSettings, onAbout,
}) {
  const [opening, setOpening] = useState(null);
  const shelfRef = useRef(null);

  // Room parallax: the pointer moves a CSS variable on one element, so React never re-renders.
  useEffect(() => {
    if (!animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    const root = shelfRef.current;
    let frame = 0;
    function onMove(event) {
      if (frame) return;
      const { clientX, clientY } = event;
      frame = requestAnimationFrame(() => {
        root.style.setProperty("--px", (clientX / window.innerWidth - 0.5).toFixed(3));
        root.style.setProperty("--py", (clientY / window.innerHeight - 0.5).toFixed(3));
        frame = 0;
      });
    }
    root.addEventListener("pointermove", onMove);
    return () => { root.removeEventListener("pointermove", onMove); cancelAnimationFrame(frame); };
  }, [animate]);

  function open(binder, event) {
    if (opening) return;
    if (!animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onOpen(binder.id);
      return;
    }
    onPrepare(binder);
    setOpening({ binder, from: event.currentTarget.getBoundingClientRect() });
  }

  return (
    <div className="shelf" ref={shelfRef}>
      <div className="shelf-room" aria-hidden="true" />
      {animate && (
        <div className="shelf-dust" aria-hidden="true" data-testid="shelf-dust">
          {DUST.map(([x, size, duration, delay, drift], index) => (
            <span
              key={index}
              style={{ left: `${x}%`, width: size, height: size, animationDuration: `${duration}s`, animationDelay: `${delay}s`, "--drift": `${drift}px` }}
            />
          ))}
        </div>
      )}
      <header className="shelf-topbar">
        <button type="button" className="shelf-brand" onClick={onAbout} title={t("app.about")}>
          <img src="/logo-mark.png" alt="" className="brand-mark" />
          <span>Grideko</span>
        </button>
        <div className="shelf-topbar-actions">
          <button type="button" className="btn btn-sm" onClick={onOpenLibrary}><IconLibrary /> {t("app.library")}</button>
          <button type="button" className="btn btn-sm" onClick={onAddShelf}><IconPlus /> {t("shelf.add")}</button>
          <button type="button" className="btn btn-sm" onClick={onOpenSettings}><IconSettings /> {t("settings.title")}</button>
        </div>
      </header>
      <div className="shelf-scroll">
        <div className="shelf-case">
          {shelves.map((shelf) => (
            <ShelfSection
              key={shelf.id}
              shelf={shelf}
              binders={binders.filter((binder) => binder.shelfId === shelf.id)}
              canDelete={shelves.length > 1}
              openingId={opening?.binder.id}
              onSpineClick={open}
              onCreate={onCreate}
              onRename={onRenameShelf}
              onDelete={onDeleteShelf}
              onMoveBinder={onMoveBinder}
            />
          ))}
        </div>
      </div>
      {opening && <OpeningBinder binder={opening.binder} from={opening.from} onDone={() => onOpen(opening.binder.id)} />}
    </div>
  );
}
