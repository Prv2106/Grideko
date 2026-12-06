import { HttpError } from "./http.js";

// Public card APIs require an honest, identifiable client (Scryfall rejects generic agents).
export const USER_AGENT = "Grideko/3.0 (+https://github.com/Prv2106/Grideko)";

/**
 * Fetches JSON from a public card API. Upstream failures become 502 so the UI
 * never mistakes an outage for an empty result. `emptyStatuses` lists the
 * statuses an API uses to mean "no match"; they resolve to null.
 */
export async function fetchJson(fetchImpl, url, label, { emptyStatuses = [], ...options } = {}) {
  let response;
  try {
    response = await fetchImpl(url, {
      ...options,
      headers: { "User-Agent": USER_AGENT, Accept: "application/json", ...options.headers },
      signal: AbortSignal.timeout(10000),
    });
  } catch (error) {
    throw new HttpError(502, `${label} request failed: ${error.message}`);
  }
  if (emptyStatuses.includes(response.status)) return null;
  if (!response.ok) throw new HttpError(502, `${label} request failed with status ${response.status}`);
  return response.json();
}

function assertUpstream(condition, message) {
  if (!condition) throw new HttpError(502, message);
}

function chunk(items, size) {
  const chunks = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

async function mapLimit(items, limit, mapper) {
  const results = new Array(items.length);
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await mapper(items[index]);
    }
  });
  await Promise.all(workers);
  return results;
}

function euro(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed * 100) / 100 : null;
}

// Memoizes an upstream lookup per key; a failed lookup is dropped so it can be retried.
function cached(cache, key, load) {
  if (!cache.has(key)) {
    const loading = load();
    cache.set(key, loading);
    loading.catch(() => cache.delete(key));
  }
  return cache.get(key);
}

function tcgdexSets(fetchImpl, cache, language) {
  return cached(cache, `tcgdex-sets:${language}`, () =>
    fetchJson(fetchImpl, `https://api.tcgdex.net/v2/${language}/sets`, "TCGdex sets").then((sets) => {
      assertUpstream(Array.isArray(sets), "TCGdex returned an invalid set list");
      return new Map(sets.map((set) => [set.id, set.name]));
    }));
}

// Card languages are UI labels ("JA", "IT", "-"). TCGdex serves each set only in its own
// catalogs (Japanese sets are missing from /en), so prices are read in the card's language.
function tcgdexLanguage(language) {
  const code = String(language).toLowerCase();
  return tcgdex.languages.includes(code) ? code : "en";
}

const tcgdex = {
  game: "pokemon",
  source: "tcgdex",
  priceSource: "Cardmarket via TCGdex",
  languages: ["it", "en", "ja", "zh-cn"],
  imageHosts: ["assets.tcgdex.net"],
  async sets({ fetchImpl, cache }, language) {
    const sets = await tcgdexSets(fetchImpl, cache, language);
    return [...sets].map(([id, name]) => ({ id, name }));
  },
  async search({ fetchImpl, cache }, { name, setId }, language) {
    const params = new URLSearchParams();
    if (name) params.set("name", name);
    // "eq:" makes the set match exact: plain "cel25" would also match "cel25cc".
    if (setId) params.set("set.id", `eq:${setId}`);
    const cards = await fetchJson(fetchImpl, `https://api.tcgdex.net/v2/${language}/cards?${params}`, "TCGdex search");
    assertUpstream(Array.isArray(cards), "TCGdex returned an invalid card list");
    const sets = await tcgdexSets(fetchImpl, cache, language);
    return cards
      .map((card) => {
        const setId = card.id.slice(0, Math.max(card.id.lastIndexOf("-"), 0)) || card.id;
        return {
          externalId: card.id,
          name: card.name,
          number: card.localId,
          set: sets.get(setId) ?? setId,
          imageUrl: card.image ? `${card.image}/low.png` : null,
          highImageUrl: card.image ? `${card.image}/high.png` : null,
        };
      });
  },
  async prices(fetchImpl, cards) {
    // TCGdex has no batch endpoint: one request per card, bounded concurrency.
    const entries = await mapLimit(cards, 4, async ({ externalId, language }) => {
      const url = `https://api.tcgdex.net/v2/${tcgdexLanguage(language)}/cards/${encodeURIComponent(externalId)}`;
      const card = await fetchJson(fetchImpl, url, "TCGdex card", { emptyStatuses: [404] });
      return [externalId, euro(card?.pricing?.cardmarket?.trend)];
    });
    return new Map(entries);
  },
};

function scryfallImage(card, size) {
  return (card.image_uris ?? card.card_faces?.[0]?.image_uris)?.[size];
}

const scryfall = {
  game: "mtg",
  source: "scryfall",
  priceSource: "Cardmarket via Scryfall",
  languages: ["en", "it", "fr", "de", "ja"],
  imageHosts: ["cards.scryfall.io"],
  sets({ fetchImpl, cache }) {
    return cached(cache, "scryfall-sets", async () => {
      const payload = await fetchJson(fetchImpl, "https://api.scryfall.com/sets", "Scryfall sets");
      assertUpstream(Array.isArray(payload?.data), "Scryfall returned an invalid set list");
      return payload.data.map((set) => ({ id: set.code, name: set.name }));
    });
  },
  async search({ fetchImpl }, { name, setId, number }, language) {
    const q = [name, setId && `e:${setId}`, number && `cn:${number}`, language !== "en" && `lang:${language}`]
      .filter(Boolean)
      .join(" ");
    const payload = await fetchJson(
      fetchImpl,
      `https://api.scryfall.com/cards/search?unique=prints&q=${encodeURIComponent(q)}`,
      "Scryfall search",
      { emptyStatuses: [404] }
    );
    if (!payload) return [];
    assertUpstream(Array.isArray(payload.data), "Scryfall returned an invalid card list");
    return payload.data
      .map((card) => ({
        externalId: card.id,
        name: card.printed_name ?? card.name,
        number: card.collector_number,
        set: card.set_name,
        imageUrl: scryfallImage(card, "small") ?? null,
        highImageUrl: scryfallImage(card, "normal") ?? null,
      }));
  },
  async prices(fetchImpl, cards) {
    const ids = cards.map((card) => card.externalId);
    const prices = new Map(ids.map((id) => [id, null]));
    for (const [index, identifiers] of chunk(ids, 75).entries()) {
      // Scryfall caps /cards/collection at 2 requests per second.
      if (index > 0) await new Promise((resolve) => setTimeout(resolve, 500));
      const payload = await fetchJson(fetchImpl, "https://api.scryfall.com/cards/collection", "Scryfall prices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifiers: identifiers.map((id) => ({ id })) }),
      });
      assertUpstream(Array.isArray(payload?.data), "Scryfall returned an invalid collection");
      for (const card of payload.data) prices.set(card.id, euro(card.prices?.eur));
    }
    return prices;
  },
};

const ygoprodeck = {
  game: "yugioh",
  source: "ygoprodeck",
  priceSource: "Cardmarket via YGOPRODeck",
  languages: ["en", "it", "fr", "de"],
  imageHosts: ["images.ygoprodeck.com"],
  sets({ fetchImpl, cache }) {
    return cached(cache, "ygoprodeck-sets", async () => {
      const sets = await fetchJson(fetchImpl, "https://db.ygoprodeck.com/api/v7/cardsets.php", "YGOPRODeck sets");
      assertUpstream(Array.isArray(sets), "YGOPRODeck returned an invalid set list");
      // cardinfo.php filters by set name, so the name is the id.
      return sets.map((set) => ({ id: set.set_name, name: set.set_name }));
    });
  },
  async search({ fetchImpl }, { name, setId }, language) {
    const params = new URLSearchParams();
    if (name) params.set("fname", name);
    if (setId) params.set("cardset", setId);
    if (language !== "en") params.set("language", language);
    const payload = await fetchJson(
      fetchImpl,
      `https://db.ygoprodeck.com/api/v7/cardinfo.php?${params}`,
      "YGOPRODeck search",
      // YGOPRODeck answers 400 when nothing matches.
      { emptyStatuses: [400] }
    );
    if (!payload) return [];
    assertUpstream(Array.isArray(payload.data), "YGOPRODeck returned an invalid card list");
    return payload.data
      .map((card) => {
        // A card is printed in many sets: show the printing of the chosen set.
        const printing = card.card_sets?.find((entry) => entry.set_name === setId) ?? card.card_sets?.[0];
        return {
          externalId: String(card.id),
          name: card.name,
          number: printing?.set_code ?? "",
          set: printing?.set_name ?? card.type,
          imageUrl: card.card_images?.[0]?.image_url_small ?? null,
          highImageUrl: card.card_images?.[0]?.image_url ?? null,
        };
      });
  },
  async prices(fetchImpl, cards) {
    const ids = cards.map((card) => card.externalId);
    const prices = new Map(ids.map((id) => [id, null]));
    for (const group of chunk(ids, 50)) {
      const payload = await fetchJson(
        fetchImpl,
        `https://db.ygoprodeck.com/api/v7/cardinfo.php?id=${group.map(encodeURIComponent).join(",")}`,
        "YGOPRODeck prices",
        { emptyStatuses: [400] }
      );
      for (const card of payload?.data ?? []) prices.set(String(card.id), euro(card.card_prices?.[0]?.cardmarket_price));
    }
    return prices;
  },
};

/** Supported games keyed by the `game` field stored on library cards. */
export const PROVIDERS = Object.freeze({ pokemon: tcgdex, mtg: scryfall, yugioh: ygoprodeck });

export function providerFor(game) {
  const provider = PROVIDERS[game];
  if (!provider) throw new HttpError(400, `Unsupported game: ${game}`);
  return provider;
}
