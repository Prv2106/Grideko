import { memo, useMemo, useRef, useState } from "react";
import { IconTrash } from "./icons.jsx";
import { priceHint, detectLanguageFromName, formatEuro, isOnlineCard, isValidHttpUrl, priceLabel, sumCardPrices, thumbUrl } from "../utils/cards.js";
import { computeCoveredCells, parseSlotInfo, swapSlots } from "../utils/slots.js";
import { t } from "../i18n/index.js";

/**
 * Renders one binder page and handles card drops, swaps, spans and pockets.
 * `libraryById` is a Map so lookups stay O(1) even for large collections.
 * Memoized: App passes stable callbacks, so only pages whose props change re-render.
 */
function PagePanel({
  binder,
  page,
  libraryById,
  onUpdateSlots,
  onUpdateSlotsBatch,
  onDeletePage,
  onDragStart,
  showDelete,
  onPocketClick,
  onPocketDoubleClick,
  onRemoveCard,
  pricingActive,
}) {
  const [dragOver, setDragOver] = useState(null);
  const isDraggingRef = useRef(false);
  const total = binder.rows * binder.cols;

  const covered = useMemo(
    () => computeCoveredCells(total, page.slots, binder.cols, binder.rows),
    [total, page.slots, binder.cols, binder.rows]
  );

  const pageValue = useMemo(() => {
    const cards = Object.values(page.slots)
      .map((value) => libraryById.get(parseSlotInfo(value)?.cardId))
      .filter(Boolean);
    return sumCardPrices(cards);
  }, [page.slots, libraryById]);

  function handleDrop(event, slotIndex) {
    event.preventDefault();
    setDragOver(null);
    let data;
    try {
      data = JSON.parse(event.dataTransfer.getData("text/plain"));
    } catch (error) {
      console.error("Invalid drag payload:", error);
      return;
    }

    if (data.from === "library") {
      onUpdateSlots(page.id, (previous) => ({ ...previous, [slotIndex]: data.cardId }));
      return;
    }
    if (data.from !== "pocket") return;

    const sourcePageId = data.pageId;
    const sourceSlotIndex = String(data.slotIdx);
    if (sourcePageId === page.id) {
      onUpdateSlots(page.id, (previous) =>
        swapSlots(previous, previous, sourceSlotIndex, String(slotIndex), binder.cols, binder.rows).sourceSlots
      );
      return;
    }

    onUpdateSlotsBatch((binders) => {
      const currentBinder = binders.find((item) => item.id === binder.id);
      if (!currentBinder) return [];
      const sourcePage = currentBinder.pages.find((item) => item.id === sourcePageId);
      const targetPage = currentBinder.pages.find((item) => item.id === page.id);
      if (!sourcePage || !targetPage) return [];
      const swapped = swapSlots(
        sourcePage.slots,
        targetPage.slots,
        sourceSlotIndex,
        String(slotIndex),
        binder.cols,
        binder.rows
      );
      return [
        { pageId: sourcePage.id, slots: swapped.sourceSlots },
        { pageId: targetPage.id, slots: swapped.targetSlots },
      ];
    });
  }

  return (
    <div className="page-panel">
      <div className="page-top-bar">
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span className="page-label">{t("page.label", { number: page.pageNumber })}</span>
          {pricingActive && (
            <span
              style={{
                background: "color-mix(in srgb, var(--accent) 15%, transparent)",
                border: "1px solid color-mix(in srgb, var(--accent) 30%, transparent)",
                color: "var(--accent)",
                fontSize: "11px",
                fontWeight: "600",
                padding: "2px 8px",
                borderRadius: "12px",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {t("page.value", { value: formatEuro(pageValue) })}
            </span>
          )}
        </div>
        {showDelete && (
          <button
            className="btn btn-sm"
            style={{ fontSize: 10, padding: "3px 8px" }}
            onClick={() => onDeletePage(page.id)}
            title={t("page.delete")}
          >
            <IconTrash />
          </button>
        )}
      </div>
      <div className="pocket-grid" onPointerMove={moveFoil}>
        {Array.from({ length: total }, (_, index) => {
          if (covered[index]) return null;
          const slotInfo = parseSlotInfo(page.slots[String(index)]);
          const card = slotInfo ? libraryById.get(slotInfo.cardId) : null;
          const spanC = slotInfo ? slotInfo.spanC : 1;
          const spanR = slotInfo ? slotInfo.spanR : 1;

          return (
            <div
              key={index}
              className={"pocket" + (dragOver === index ? " drag-over" : "") + (!card ? " empty" : "")}
              style={{ gridColumn: `span ${spanC}`, gridRow: `span ${spanR}` }}
              draggable={Boolean(card)}
              onDragStart={(event) => {
                if (!card) return;
                isDraggingRef.current = true;
                onDragStart(event, page.id, String(index), card.id);
              }}
              onDragEnd={() => {
                setTimeout(() => {
                  isDraggingRef.current = false;
                }, 100);
              }}
              onDragOver={(event) => {
                event.preventDefault();
                setDragOver(index);
              }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(event) => {
                isDraggingRef.current = false;
                handleDrop(event, String(index));
              }}
              onClick={() => {
                if (isDraggingRef.current) return;
                onPocketClick(page, index, Boolean(card));
              }}
              onDoubleClick={(event) => {
                if (!card) return;
                event.stopPropagation();
                onPocketDoubleClick(card);
              }}
            >
              {/* Keyboard and screen-reader entry point; its click bubbles to the pocket's onClick. */}
              <button type="button" className="pocket-hit" aria-label={card ? card.name : t("pocket.empty")} />
              {card && (
                <>
                  <img
                    src={thumbUrl(card)}
                    alt={card.name}
                    draggable="false"
                    decoding="async"
                    style={{
                      transform:
                        `scale(${slotInfo.scale || 1}) translate(${slotInfo.offsetX || 0}%, ${slotInfo.offsetY || 0}%) rotate(${slotInfo.rotate || 0}deg)`,
                      transformOrigin: "center center",
                    }}
                  />
                  {pricingActive && isOnlineCard(card) && (
                    <>
                      <div
                        className="pocket-lang-badge"
                        onClick={(event) => {
                          event.stopPropagation();
                          if (isValidHttpUrl(card.cardUrl)) window.open(card.cardUrl, "_blank", "noopener,noreferrer");
                        }}
                        title={t("page.openLink")}
                      >
                        {card.language || detectLanguageFromName(card.name)}
                      </div>
                      <div
                        className="pocket-price-badge"
                        onClick={(event) => {
                          event.stopPropagation();
                          if (isValidHttpUrl(card.cardUrl)) window.open(card.cardUrl, "_blank", "noopener,noreferrer");
                        }}
                        title={priceHint(card)}
                      >
                        {priceLabel(card)}
                      </div>
                    </>
                  )}
                  <div className="pocket-remove">
                    <button
                      className="pocket-remove-btn"
                      onClick={(event) => {
                        event.stopPropagation();
                        onRemoveCard(page.id, String(index));
                      }}
                    >
                      {t("pocket.remove")}
                    </button>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// The foil sheen follows the pointer through CSS variables on the hovered pocket, so nothing re-renders.
function moveFoil(event) {
  const pocket = event.target.closest(".pocket:not(.empty)");
  if (!pocket) return;
  const box = pocket.getBoundingClientRect();
  pocket.style.setProperty("--mx", ((event.clientX - box.left) / box.width).toFixed(3));
  pocket.style.setProperty("--my", ((event.clientY - box.top) / box.height).toFixed(3));
}

export default memo(PagePanel);
