// Pure card helpers shared by the UI, PDF export and tests.
import { locale, t } from "../i18n/index.js";

export function detectLanguageFromName(name) {
  if (!name) return "-";
  const normalized = name.toLowerCase();
  if (
    /[\u3040-\u309f\u30a0-\u30ff\uff00-\uff9f]/.test(name) ||
    normalized.includes("japanese") ||
    normalized.includes("giapponese") ||
    /\b(jp|ja)\b/i.test(name) ||
    normalized.endsWith(" jp") ||
    normalized.endsWith(" ja")
  ) {
    return "JA";
  }
  if (
    /[\u4e00-\u9faf\u3400-\u4dbf]/.test(name) ||
    normalized.includes("chinese") ||
    normalized.includes("cinese") ||
    /\b(zh|zh-cn)\b/i.test(name) ||
    normalized.endsWith(" zh") ||
    normalized.endsWith(" zh-cn")
  ) {
    return "ZH-CN";
  }
  if (normalized.includes("german") || normalized.includes("tedesco") || /\bde\b/i.test(name)) return "DE";
  if (normalized.includes("french") || normalized.includes("francese") || /\bfr\b/i.test(name)) return "FR";
  if (normalized.includes("italian") || normalized.includes("italiano") || /\bit\b/i.test(name)) return "IT";
  if (normalized.includes("english") || normalized.includes("inglese") || /\ben\b/i.test(name)) return "EN";
  return "-";
}

// Only cards added from online search carry a link and a refreshed price; local photos are plain cardboard.
export function isOnlineCard(card) {
  return Boolean(card.game && card.externalId);
}

export function isValidHttpUrl(value) {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

export function cardPrice(card) {
  if (!card || card.lowPrice === undefined || card.lowPrice === null) return null;
  const price = Number(card.lowPrice);
  return Number.isFinite(price) ? price : null;
}

/** "12,50 €"; a total with no priced card (null, see sumCardPrices) shows "–" rather than a misleading 0,00 €. */
export function formatEuro(value) {
  if (value === null) return "–";
  return `${Number(value).toLocaleString(locale(), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;
}

/** Small preview (backend /thumbs) for grids and pockets; PDF and editors keep the original. */
export function thumbUrl(card) {
  if (!card.imagePath.startsWith("/media/")) throw new Error(`Unexpected image path: ${card.imagePath}`);
  return `/thumbs/${card.imagePath.slice("/media/".length)}`;
}

/** Price badge text: formatted price, or "n/a" when the source has none. */
export function priceLabel(card) {
  const price = cardPrice(card);
  return price === null ? t("price.none") : formatEuro(price);
}

/** Key shared by library cards and online search results to mark already-added cards; the same print in another language is a different card. */
export function onlineKey(card) {
  return `${card.game}:${card.externalId}:${String(card.language).toUpperCase()}`;
}

/** Sum of the known prices, or null when no card has one. */
export function sumCardPrices(cards) {
  let total = null;
  for (const card of cards) {
    const price = cardPrice(card);
    if (price !== null) total = (total ?? 0) + price;
  }
  return total;
}

const LANGUAGE_NAMES = { EN: "English", IT: "Italian", FR: "French", DE: "German", JA: "Japanese", "ZH-CN": "Chinese", "ZH-TW": "Chinese" };

/** Web search for a Cardmarket listing of the card: providers give no reliable Cardmarket page URL. */
export function cardSearchUrl(card) {
  const language = LANGUAGE_NAMES[String(card.language).toUpperCase()];
  const query = [card.name, card.set, card.number, language, "cardmarket"].filter(Boolean).join(" ");
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`;
}

/** Price badge tooltip: provider prices are per Cardmarket product (not per language or condition), or how to fill a missing one. */
export function priceHint(card) {
  return t(cardPrice(card) === null ? "price.missingHint" : "price.hint");
}
