// Pure card helpers shared by the UI, PDF export and tests.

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

export function formatEuro(value) {
  return `${Number(value).toLocaleString("it-IT", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} €`;
}

export function sumCardPrices(cards) {
  let total = 0;
  for (const card of cards) {
    const price = cardPrice(card);
    if (price !== null) total += price;
  }
  return total;
}
