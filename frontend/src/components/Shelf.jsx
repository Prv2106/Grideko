import { useLayoutEffect, useRef, useState } from "react";
import { IconFeedback, IconLibrary, IconMusic, IconPlus, IconSettings } from "./icons.jsx";
import ActionMenu from "./ActionMenu.jsx";
import Spotlights from "./Spotlights.jsx";
import { useEvent } from "../hooks/useEvent.js";
import { t } from "../i18n/index.js";
import { thumbUrl } from "../utils/cards.js";
import { pageCells, slotImageTransform } from "../utils/slots.js";

const BINDERS_PER_LEDGE = 4;
const BINDER_MIME = "application/x-grideko-binder";
const EASE_OUT = "cubic-bezier(0.22, 1, 0.36, 1)";

/** Static copy of a binder page (same pockets, cards and crops as the binder view) for the opening animation. */
function PagePreview({ page, cols, rows, libraryById }) {
  return (
    <div className="pocket-grid">
      {pageCells(page.slots, cols, rows).map(({ index, info }) => {
        const card = info && libraryById.get(info.cardId);
        return (
          <div key={index} className={"pocket" + (card ? "" : " empty")} style={{ gridColumn: `span ${info?.spanC ?? 1}`, gridRow: `span ${info?.spanR ?? 1}` }}>
            {card && <img src={thumbUrl(card)} alt="" style={{ transform: slotImageTransform(info) }} />}
          </div>
        );
      })}
    </div>
  );
}

/**
 * The binder taken off its ledge: it flies to the middle of the room turning to face you, then the cover
 * swings open to the left onto its first page, so the two halves sit where the binder view shows its first spread.
 * Only transform and opacity animate, so the compositor does the work and layout never runs.
 */
function OpeningBinder({ binder, libraryById, from, onDone }) {
  const rootRef = useRef(null);
  const dimRef = useRef(null);
  const coverRef = useRef(null);
  // Stable, so parent re-renders during the animation do not restart it.
  const done = useEvent(onDone);

  useLayoutEffect(() => {
    const root = rootRef.current;
    const to = root.getBoundingClientRect();
    const dx = from.left + from.width / 2 - (to.left + to.width / 2);
    const dy = from.top + from.height / 2 - (to.top + to.height / 2);
    let cancelled = false;

    async function run() {
      // The room dissolves into the app background meanwhile, so the switch to the binder view has no jump.
      dimRef.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 1300, easing: "ease-in-out", fill: "forwards" });
      await root.animate([
        { transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width}, ${from.height / to.height}) perspective(800px) rotateY(-16deg)` },
        { transform: "translate(0, 0) scale(1, 1) perspective(800px) rotateY(0deg)" },
      ], { duration: 700, easing: EASE_OUT, fill: "forwards" }).finished;
      await coverRef.current.animate(
        [{ transform: "rotateY(0deg)" }, { transform: "rotateY(-180deg)" }],
        { duration: 760, easing: "cubic-bezier(0.6, 0.05, 0.3, 1)", fill: "forwards" }
      ).finished;
      if (!cancelled) done();
    }
    run();
    return () => { cancelled = true; };
  }, [from, done]);

  // Inert: a picture of the binder, out of reach of the pointer (a hovered pocket would tilt through the
  // closed cover) and of assistive technology. React 18 needs the attribute as a string.
  return (
    <div className="shelf-opening-backdrop" inert="">
      <div ref={dimRef} className="shelf-opening-dim" />
      <div
        ref={rootRef}
        className="shelf-opening"
        style={{ "--binder-color": binder.color, "--pocket-color": binder.pocketColor, "--cols": binder.cols, "--rows": binder.rows }}
      >
        <div className="shelf-opening-page">
          <PagePreview page={binder.pages[0]} cols={binder.cols} rows={binder.rows} libraryById={libraryById} />
        </div>
        <div ref={coverRef} className="shelf-opening-cover">
          <span className="shelf-binder-plate">{binder.name}</span>
          <div className="shelf-opening-inside" />
        </div>
      </div>
    </div>
  );
}

function chunk(items, size) {
  const rows = [];
  for (let index = 0; index < items.length; index += size) rows.push(items.slice(index, index + size));
  return rows;
}

/** One titled shelf: a brass label over glass ledges of binders; binders dropped on it move here. */
function ShelfSection({ shelf, binders, canDelete, openingId, onBinderClick, onCreate, onRename, onDelete, onMoveBinder }) {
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
      {chunk([...binders, null], BINDERS_PER_LEDGE).map((row, rowIndex) => (
        <div key={rowIndex} className="shelf-ledge">
          <span className="shelf-glass" aria-hidden="true" />
          {row.map((binder) => binder ? (
            <button
              key={binder.id}
              type="button"
              draggable
              className={"shelf-binder" + (openingId === binder.id ? " pulled" : "")}
              style={{ "--binder-color": binder.color }}
              onClick={(event) => onBinderClick(binder, event)}
              onDragStart={(event) => {
                event.dataTransfer.setData(BINDER_MIME, binder.id);
                event.dataTransfer.effectAllowed = "move";
              }}
              title={t("shelf.open", { name: binder.name })}
            >
              <span className="shelf-binder-face"><span className="shelf-binder-plate">{binder.name}</span></span>
              <span className="shelf-binder-meta">{t("app.binderMeta", { cols: binder.cols, rows: binder.rows, count: binder.pages.length })}</span>
            </button>
          ) : (
            <button key="new" type="button" className="shelf-binder shelf-binder-new" onClick={() => onCreate(shelf.id)} title={t("shelf.newIn", { name: shelf.name })}>
              <span className="shelf-binder-face"><IconPlus /> {t("shelf.new")}</span>
            </button>
          ))}
        </div>
      ))}
    </section>
  );
}

/**
 * Full-window landing screen: a dark gallery where lamps follow your eye along glass ledges of binders, one titled
 * shelf per group. A click takes a binder down and opens it; binders can be dragged to another shelf.
 */
export default function Shelf({
  shelves, binders, libraryById, animate, music, onToggleMusic, onOpen, onCreate, onPrepare,
  onAddShelf, onRenameShelf, onDeleteShelf, onMoveBinder, onOpenLibrary, onOpenSettings, onAbout, onFeedback,
}) {
  const [opening, setOpening] = useState(null);
  const live = animate && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function open(binder, event) {
    if (opening) return;
    if (!live) {
      onOpen(binder.id);
      return;
    }
    onPrepare(binder);
    setOpening({ binder, from: event.currentTarget.getBoundingClientRect() });
  }

  const musicLabel = t(music ? "music.off" : "music.on");
  return (
    <div className="shelf">
      <Spotlights aimAt=".shelf-binder" live={live} />
      <header className="shelf-topbar">
        <button type="button" className="shelf-brand" onClick={onAbout} title={t("app.about")}>
          <img src="/logo-mark.png" alt="" className="brand-mark" />
          <span>Grideko</span>
        </button>
        <div className="shelf-topbar-actions">
          <button type="button" className="btn" onClick={onOpenLibrary}><IconLibrary /> {t("app.library")}</button>
          <button type="button" className="btn" onClick={onAddShelf}><IconPlus /> {t("shelf.add")}</button>
          <button type="button" className="btn btn-icon" onClick={onToggleMusic} aria-pressed={music} title={musicLabel} aria-label={musicLabel}>
            <IconMusic on={music} />
          </button>
          <button type="button" className="btn" onClick={onFeedback}><IconFeedback /> {t("feedback.button")}</button>
          <button type="button" className="btn" onClick={onOpenSettings}><IconSettings /> {t("settings.title")}</button>
        </div>
      </header>
      <div className="shelf-wall">
        {shelves.map((shelf) => (
          <ShelfSection
            key={shelf.id}
            shelf={shelf}
            binders={binders.filter((binder) => binder.shelfId === shelf.id)}
            canDelete={shelves.length > 1}
            openingId={opening?.binder.id}
            onBinderClick={open}
            onCreate={onCreate}
            onRename={onRenameShelf}
            onDelete={onDeleteShelf}
            onMoveBinder={onMoveBinder}
          />
        ))}
      </div>
      {opening && (
        <OpeningBinder binder={opening.binder} libraryById={libraryById} from={opening.from} onDone={() => onOpen(opening.binder.id)} />
      )}
    </div>
  );
}
