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

  router.get("/cards/search", wrap(async (req, res) => {
    const query = String(req.query.q ?? "").trim();
    assertRequest(query.length > 0 && query.length <= 100, "q must contain between 1 and 100 characters");
    const game = String(req.query.game ?? "");
    const provider = providerFor(game);
    const language = String(req.query.lang ?? "").trim().toLowerCase();
    assertRequest(provider.languages.includes(language), `Unsupported language for ${game}: ${language}`);

    const cacheKey = `${game}:${language}:${query.toLowerCase()}`;
    const cached = readSearchCache(cacheKey);
    if (cached) return res.json({ data: cached });

    // Pokémon names are localized per market, so the query is translated first.
    const upstreamQuery = game === "pokemon" ? await translateSearchQuery(query, language) : query;
    const cards = await provider.search({ fetchImpl, cache: providerCache }, upstreamQuery, language);
    const results = cards.map((card) => ({
      ...card,
      id: `${provider.source}:${card.externalId}:${language}`,
      game,
      source: provider.source,
      language: language.toUpperCase(),
      cardUrl: null,
    }));
    writeSearchCache(cacheKey, results);
    res.json({ data: results });
  }));

  return router;
}
