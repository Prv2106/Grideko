import { memo } from "react";
import { priceHint, isOnlineCard, isValidHttpUrl, priceLabel, thumbUrl } from "../utils/cards.js";
import { t } from "../i18n/index.js";

/**
 * One library thumbnail, shared by the side panel and the library dialog.
 * Memoized: parents pass stable callbacks, so typing in a search box only
 * re-renders the cards that appear or disappear.
 *
 * - `onPick` set: picking mode, a click places the card; only "Elimina" shows on hover.
 * - `onToggleSelect` set: shows the multi-select checkbox.
 * - `onDragStart` set: the card can be dragged onto a pocket.
 */
function LibraryCard({ card, pricingActive, folderName, selected, onPick, onToggleSelect, onDragStart, onEdit, onDelete }) {
  function handleClick() {
    if (onPick) onPick(card);
    else if (isValidHttpUrl(card.cardUrl)) window.open(card.cardUrl, "_blank", "noopener,noreferrer");
  }

  // Picking a card or opening its link also works from the keyboard.
  const actionable = Boolean(onPick) || isValidHttpUrl(card.cardUrl);
  const className = ["card-thumb", selected && "selected", onPick && "pickable", card.cardUrl && !onPick && "linked"]
    .filter(Boolean)
    .join(" ");

  return (
    <div
      className={className}
      draggable={Boolean(onDragStart)}
      onDragStart={onDragStart ? (event) => onDragStart(event, card.id) : undefined}
      onClick={handleClick}
      title={onPick ? t("card.putInPocket", { name: card.name }) : undefined}
      role={actionable ? "button" : undefined}
      tabIndex={actionable ? 0 : undefined}
      onKeyDown={actionable ? (event) => {
        if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
        event.preventDefault();
        handleClick();
      } : undefined}
    >
      <img src={thumbUrl(card)} alt={card.name} loading="lazy" decoding="async" />
      <div className="card-thumb-name">{card.name}</div>

      {folderName && <div className="card-thumb-folder">{folderName}</div>}

      {onToggleSelect && (
        <button
          type="button"
          className="card-thumb-check"
          aria-pressed={Boolean(selected)}
          aria-label={t(selected ? "card.deselect" : "card.select", { name: card.name })}
          onClick={(event) => {
            event.stopPropagation();
            onToggleSelect(card.id);
          }}
        >
          {selected && "✓"}
        </button>
      )}

      <div className="card-thumb-top-actions" onClick={(event) => event.stopPropagation()}>
        {!onPick && (
          <button type="button" onClick={() => onEdit(card)} className="card-action-btn-mini" title={t("card.details")}>
            {t("card.info")}
          </button>
        )}
        <button type="button" onClick={() => onDelete(card.id)} className="card-action-btn-mini-danger" title={t("common.delete")} aria-label={t("card.delete", { name: card.name })}>
          {t("common.delete")}
        </button>
      </div>

      {/* Local photos have no price or language source: no badges. */}
      {pricingActive && isOnlineCard(card) && <div className="card-thumb-price-badge" title={priceHint(card)}>{priceLabel(card)}</div>}
      {pricingActive && isOnlineCard(card) && card.language && card.language !== "-" && (
        <div className="card-thumb-lang-badge">{card.language}</div>
      )}
    </div>
  );
}

export default memo(LibraryCard);
