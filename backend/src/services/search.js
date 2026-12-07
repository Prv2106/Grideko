import express from "express";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { assertRequest, wrap } from "../http.js";
import { providerFor } from "../providers.js";
import { EXTRA_TRANSLATIONS, FALLBACK_TRANSLATIONS } from "../data/fallback-translations.js";

const SEARCH_CACHE_TTL_MS = 5 * 60 * 1000;
const SEARCH_CACHE_LIMIT = 200;
const QUERY_CACHE_LIMIT = 500;

const POKEMON_MODIFIERS = new Set([
  "ex", "gx", "vmax", "v", "vstar", "star", "delta", "mega", "break",
  "tag", "team", "ar", "sar", "ur", "sr", "hr", "promo", "secret", "shiny", "gold", "rainbow",
]);

function levenshtein(a, b) {
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    let diagonal = previous[0];
    previous[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const saved = previous[j];
      previous[j] = Math.min(
        previous[j] + 1,
        previous[j - 1] + 1,
        diagonal + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
      diagonal = saved;
    }
  }
  return previous[b.length];
}

function similarity(a, b) {
  const left = a.toLowerCase().trim();
  const right = b.toLowerCase().trim();
  if (left === right) return 1;
  const maxLength = Math.max(left.length, right.length);
  if (maxLength === 0) return 1;
  return 1 - levenshtein(left, right) / maxLength;
}

// A trailing "4/102", "#4" or "004" in the search box is the card number.
const NUMBER_TOKEN = /^(#\w+|\w*\d\w*\/\w+|\d+)$/;

/** Splits free text such as "charizard 4/102" into a name and a card number. */
export function parseQuery(text) {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const number = words.length > 0 && NUMBER_TOKEN.test(words.at(-1)) ? words.pop() : "";
  return { name: words.join(" "), number };
}

/** Comparable card number: lower case, no "#", no "/total", no leading zeros. */
export function normalizeNumber(value) {
  return value.toLowerCase().replace(/^#/, "").split("/")[0].replace(/(^|\D)0+(?=\d)/g, "$1");
}

/** "4" matches "4", "004", "CC004" and "LOB-004"; "cc4" matches only "CC004". */
export function matchesNumber(cardNumber, wanted) {
  const card = normalizeNumber(cardNumber);
  const target = normalizeNumber(wanted);
  return card === target || card.replace(/^\D+/, "") === target;
}

function writeFileAtomic(filePath, contents) {
  const temporary = `${filePath}.${randomUUID()}.tmp`;
  fs.writeFileSync(temporary, contents);
  fs.renameSync(temporary, filePath);
}

/**
 * Card search service over the public card providers (TCGdex, Scryfall,
 * YGOPRODeck). Results and Pokémon name translations are cached in memory.
 */
export function createSearchService({ config, fetchImpl = fetch }) {
  const router = express.Router();
  const providerCache = new Map();
  const searchCache = new Map();
  const translationCache = { data: null, loading: null };
  const queryCache = new Map();

  async function loadTranslations() {
    if (translationCache.data) return translationCache.data;
    if (translationCache.loading) return translationCache.loading;
    translationCache.loading = (async () => {
      if (fs.existsSync(config.translationsFile)) {
        const data = JSON.parse(fs.readFileSync(config.translationsFile, "utf8"));
        translationCache.data = data;
        return data;
      }

      let remote = {};
      try {
        const response = await fetchImpl(
          "https://raw.githubusercontent.com/fanzeyi/pokemon.json/master/pokedex.json",
          { signal: AbortSignal.timeout(12000) }
        );
        if (!response.ok) throw new Error(`status ${response.status}`);
        const pokedex = await response.json();
        for (const item of pokedex) {
          const english = item?.name?.english;
          if (!english) continue;
          remote[english.toLowerCase()] = {
            en: english,
            ja: item.name.japanese || english,
            "zh-cn": item.name.chinese || english,
          };
        }
      } catch (error) {
        console.warn("[Translations] Remote pokedex unavailable, using bundled seed:", error.message);
      }

      const data = { ...FALLBACK_TRANSLATIONS, ...remote, ...EXTRA_TRANSLATIONS };
      fs.mkdirSync(path.dirname(config.translationsFile), { recursive: true });
      writeFileAtomic(config.translationsFile, JSON.stringify(data, null, 2));
      translationCache.data = data;
      return data;
    })().finally(() => {
      translationCache.loading = null;
    });
    return translationCache.loading;
  }

  async function translateSearchQuery(query, language) {
    const queryKey = `${language}:${query.toLowerCase()}`;
    if (queryCache.has(queryKey)) return queryCache.get(queryKey);

    const translations = await loadTranslations();
    const names = Object.keys(translations);
    const words = query.trim().split(/\s+/);
    let bestMatch = null;
    let bestScore = 0.75;
    let start = -1;
    let end = -1;

    const consider = (candidate, from, to) => {
      for (const name of names) {
        const score = similarity(candidate, name);
        if (score > bestScore) {
          bestScore = score;
          bestMatch = name;
          start = from;
          end = to;
        }
      }
    };

    for (let i = 0; i < words.length - 1; i++) {
      const candidate = `${words[i]} ${words[i + 1]}`.toLowerCase();
      if (/\d/.test(candidate)) continue;
      if (POKEMON_MODIFIERS.has(words[i].toLowerCase()) || POKEMON_MODIFIERS.has(words[i + 1].toLowerCase())) continue;
      consider(candidate, i, i + 1);
    }
    if (!bestMatch) {
      for (let i = 0; i < words.length; i++) {
        const candidate = words[i].toLowerCase();
        if (/\d/.test(candidate) || POKEMON_MODIFIERS.has(candidate) || candidate.length < 3) continue;
        consider(candidate, i, i);
      }
    }

    let result = query;
    if (bestMatch) {
      const entry = translations[bestMatch];
      const translated = language === "ja"
        ? entry.ja
        : language === "zh-cn"
          ? entry["zh-cn"]
          : entry.en;
      const rebuilt = [...words];
      rebuilt.splice(start, end - start + 1, translated);
      result = rebuilt.join(" ");
      if (language === "ja" || language === "zh-cn") {
        result = result.replace(/\s+(ex|v|vmax|vstar|gx)\b/gi, "$1");
      }
    }
    if (queryCache.size >= QUERY_CACHE_LIMIT) queryCache.delete(queryCache.keys().next().value);
    queryCache.set(queryKey, result);
    return result;
  }

  function readSearchCache(key) {
    const entry = searchCache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.timestamp >= SEARCH_CACHE_TTL_MS) {
      searchCache.delete(key);
      return null;
    }
    return entry.data;
  }

  function writeSearchCache(key, data) {
    if (searchCache.size >= SEARCH_CACHE_LIMIT) {
      searchCache.delete(searchCache.keys().next().value);
    }
    searchCache.set(key, { timestamp: Date.now(), data });
  }

  function requireProvider(req) {
    const game = String(req.query.game ?? "");
    const provider = providerFor(game);
    const language = String(req.query.lang ?? "").trim().toLowerCase();
    assertRequest(provider.languages.includes(language), `Unsupported language for ${game}: ${language}`);
    return { game, provider, language };
  }

  router.get("/cards/sets", wrap(async (req, res) => {
    const { provider, language } = requireProvider(req);
    res.json({ data: await provider.sets({ fetchImpl, cache: providerCache }, language) });
  }));

  router.get("/cards/search", wrap(async (req, res) => {
    const text = String(req.query.q ?? "").trim();
    const setId = String(req.query.set ?? "").trim();
    assertRequest(text.length <= 100 && setId.length <= 120, "q or set is too long");
    const parsed = parseQuery(text);
    const number = String(req.query.number ?? "").trim() || parsed.number;
    assertRequest(number.length <= 20, "number is too long");
    assertRequest(parsed.name || setId, "Provide a card name or a set");
    const { game, provider, language } = requireProvider(req);

    const cacheKey = JSON.stringify([game, language, parsed.name.toLowerCase(), setId, number.toLowerCase()]);
    const cached = readSearchCache(cacheKey);
    if (cached) return res.json(cached);

    async function searchIn(lang) {
      // Pokémon names are localized per market, so the name is translated first.
      const name = game === "pokemon" && parsed.name ? await translateSearchQuery(parsed.name, lang) : parsed.name;
      const cards = await provider.search({ fetchImpl, cache: providerCache }, { name, setId, number: number && normalizeNumber(number) }, lang);
      return cards.filter((card) => !number || matchesNumber(card.number, number)).map((card) => ({
        ...card,
        id: `${provider.source}:${card.externalId}:${lang}`,
        game,
        source: provider.source,
        language: lang.toUpperCase(),
        cardUrl: null,
      }));
    }

    // When the chosen language finds nothing with a picture, the provider's other languages are tried in
    // order; the first with a picture wins, else the first with any card. The UI names the language used.
    // Cards without a picture stay in the results: they are added with a placeholder (library add-online).
    let payload = { data: await searchIn(language), language };
    for (const other of provider.languages.filter((code) => code !== language)) {
      if (payload.data.some((card) => card.imageUrl)) break;
      const data = await searchIn(other);
      if (data.some((card) => card.imageUrl) || (payload.data.length === 0 && data.length > 0)) payload = { data, language: other };
    }
    writeSearchCache(cacheKey, payload);
    res.json(payload);
  }));

  return router;
}
