import assert from "node:assert/strict";
import test from "node:test";
import { createTestContext } from "./helpers.js";
import { nameRank, parsePokemonNames, parseQuery } from "../src/services/search.js";
import { RELAY_URL, matchesNumber, normalizeNumber, spacer } from "../src/providers.js";

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
}

function createSearchFetch(counters) {
  return async (url) => {
    if (url.includes("pokemon_species_names.csv")) {
      counters.pokedex += 1;
      return new Response(JSON.stringify([]), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (url.includes("/sets")) {
      counters.sets += 1;
      return new Response(
        JSON.stringify([{ id: "base1", name: "Base Set" }, { id: "sv03.5", name: "151" }]),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    if (url.includes("/cards?")) {
      counters.cards += 1;
      return new Response(
        JSON.stringify([
          { id: "base1-58", localId: "58", name: "Pikachu", image: "https://assets.tcgdex.net/en/base/base1/58" },
          { id: "base1-59", localId: "59", name: "No image" },
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    }
    throw new Error(`Unexpected URL: ${url}`);
  };
}

async function withContext(fetchImpl, run) {
  const context = await createTestContext({ fetchImpl });
  try {
    await run(context);
  } finally {
    await context.close();
  }
}

test("searches TCGdex, maps set metadata and keeps cards without images", () => withContext(
  createSearchFetch({ pokedex: 0, sets: 0, cards: 0 }),
  async (context) => {
    const result = await context.request("/api/cards/search?game=pokemon&q=pikachu&lang=en");
    assert.equal(result.status, 200);
    assert.equal(result.body.language, "en");
    assert.deepEqual(result.body.data.map((card) => card.externalId), ["base1-58", "base1-59"]);
    assert.equal(result.body.data[0].name, "Pikachu");
    assert.equal(result.body.data[0].set, "Base Set");
    assert.equal(result.body.data[0].imageUrl, "https://assets.tcgdex.net/en/base/base1/58/low.png");
    assert.equal(result.body.data[0].language, "EN");
    assert.equal(result.body.data[0].game, "pokemon");
    assert.equal(result.body.data[1].imageUrl, null);
  }
));

// TCGdex stub whose catalog differs per language: { it: [...cards], en: [...] }; others are empty.
// `relay` answers the PokéWallet fallback (a Response, or nothing found by default).
function languageFetch(catalogs, urls = [], relay = () => jsonResponse({ data: [] })) {
  return async (url) => {
    urls.push(url);
    if (url.includes("pokemon_species_names.csv")) return jsonResponse([]);
    if (url.startsWith(RELAY_URL)) return relay(url);
    if (url.endsWith("/sets")) return jsonResponse([{ id: "cel25", name: "Celebrations" }]);
    const language = url.match(/v2\/([a-z-]+)\/cards/)[1];
    return jsonResponse(catalogs[language] ?? []);
  };
}
const mew = (image) => ({ id: "cel25-25", localId: "25", name: "Mew", ...(image && { image }) });

test("falls back to another language when the chosen one has no picture, and says which", async () => {
  const urls = [];
  await withContext(languageFetch({ it: [mew()], en: [mew()], ja: [mew("https://assets.tcgdex.net/ja/s/cel25/25")] }, urls), async (context) => {
    const result = await context.request("/api/cards/search?game=pokemon&q=mew&number=25&lang=it");
    assert.equal(result.body.language, "ja");
    assert.equal(result.body.data[0].language, "JA");
    assert.equal(result.body.data[0].imageUrl, "https://assets.tcgdex.net/ja/s/cel25/25/low.png");
    assert.equal(urls.filter((url) => url.includes("/cards?")).length, 3, "stops at the first language with a picture");
  });
});

const walletGengar = (imageUrl) => ({
  externalId: "pk_ab12cd", name: "耿鬼", number: "094", set: "Set Z", imageUrl, highImageUrl: imageUrl && imageUrl.replace("low", "high"),
});

test("tries PokéWallet in the same language before other languages when TCGdex has no picture", async () => {
  const urls = [];
  const picture = `${RELAY_URL}/cards/pokemon/image/pk_ab12cd?size=low`;
  const relay = () => jsonResponse({ data: [walletGengar(picture)] });
  await withContext(languageFetch({ "zh-tw": [mew()], en: [mew("https://assets.tcgdex.net/en/x/25")] }, urls, relay), async (context) => {
    const result = await context.request("/api/cards/search?game=pokemon&q=gengar&lang=zh-tw");
    assert.equal(result.status, 200);
    assert.equal(result.body.language, "zh-tw");
    assert.equal(result.body.busy, undefined);
    assert.deepEqual(result.body.data.map(({ id, externalId, source, language, imageUrl }) => ({ id, externalId, source, language, imageUrl })), [{
      id: "pokewallet:pokewallet:pk_ab12cd:zh-tw", externalId: "pokewallet:pk_ab12cd", source: "pokewallet", language: "ZH-TW", imageUrl: picture,
    }]);
    const relayUrl = new URL(urls.find((url) => url.startsWith(RELAY_URL)));
    assert.equal(relayUrl.pathname, "/cards/pokemon");
    assert.equal(relayUrl.searchParams.get("lang"), "zh-tw");
    assert.equal(urls.filter((url) => url.includes("/cards?")).length, 1, "other languages are not needed");
  });
});

test("does not call PokéWallet when TCGdex has a picture or when searching a set alone", async () => {
  const urls = [];
  await withContext(languageFetch({ it: [mew("https://assets.tcgdex.net/it/swsh/cel25/25")] }, urls), async (context) => {
    await context.request("/api/cards/search?game=pokemon&q=mew&lang=it");
  });
  await withContext(languageFetch({}, urls), async (context) => {
    await context.request("/api/cards/search?game=pokemon&set=cel25&lang=it");
  });
  assert.equal(urls.some((url) => url.startsWith(RELAY_URL)), false);
});

test("PokéWallet without a picture loses to another language with one", async () => {
  await withContext(languageFetch({ en: [mew("https://assets.tcgdex.net/en/x/25")] }, [], () => jsonResponse({ data: [walletGengar(null)] })), async (context) => {
    const result = await context.request("/api/cards/search?game=pokemon&q=mew&lang=it");
    assert.equal(result.body.language, "en");
    assert.equal(result.body.data[0].source, "tcgdex");
  });
});

test("a used-up PokéWallet quota flags the answer as busy and the search goes on", async () => {
  const relay = () => jsonResponse({ error: "Card service is busy, try again later" }, 429);
  await withContext(languageFetch({ en: [mew("https://assets.tcgdex.net/en/x/25")] }, [], relay), async (context) => {
    const result = await context.request("/api/cards/search?game=pokemon&q=mew&lang=ja");
    assert.equal(result.status, 200);
    assert.equal(result.body.busy, true);
    assert.equal(result.body.language, "en");
  });
});

test("a broken relay fails the search loudly", async () => {
  await withContext(languageFetch({}, [], () => jsonResponse({ error: "Internal error" }, 500)), async (context) => {
    assert.equal((await context.request("/api/cards/search?game=pokemon&q=mew&lang=it")).status, 502);
  });
  await withContext(languageFetch({}, [], () => jsonResponse({ cards: [] })), async (context) => {
    assert.equal((await context.request("/api/cards/search?game=pokemon&q=mew&lang=it")).status, 502);
  });
});

test("keeps the chosen language when it has pictures, and its image-less cards when no language has one", async () => {
  await withContext(languageFetch({ it: [mew("https://assets.tcgdex.net/it/swsh/cel25/25")], en: [] }), async (context) => {
    assert.equal((await context.request("/api/cards/search?game=pokemon&q=mew&lang=it")).body.language, "it");
  });
  await withContext(languageFetch({ it: [mew()], en: [mew()] }), async (context) => {
    const result = await context.request("/api/cards/search?game=pokemon&q=mew&lang=it");
    assert.equal(result.body.language, "it");
    assert.deepEqual(result.body.data.map((card) => card.imageUrl), [null]);
  });
  await withContext(languageFetch({ en: [mew()] }), async (context) => {
    const result = await context.request("/api/cards/search?game=pokemon&q=mew&lang=it");
    assert.equal(result.body.language, "en", "a card without picture beats no card at all");
  });
  await withContext(languageFetch({}), async (context) => {
    assert.deepEqual((await context.request("/api/cards/search?game=pokemon&q=mew&lang=it")).body, { data: [], language: "it" });
  });
});

test("validates search parameters", () => withContext(createSearchFetch({ pokedex: 0, sets: 0, cards: 0 }), async (context) => {
  const empty = await context.request("/api/cards/search");
  assert.equal(empty.status, 400);
  const unknownGame = await context.request("/api/cards/search?game=chess&q=pikachu&lang=en");
  assert.equal(unknownGame.status, 400);
  const invalidLanguage = await context.request("/api/cards/search?game=pokemon&q=pikachu&lang=de");
  assert.equal(invalidLanguage.status, 400);
}));

test("returns 502 when TCGdex is unavailable", () => withContext(async (url) => {
  if (url.includes("pokemon_species_names.csv")) return new Response("[]", { status: 200 });
  return new Response("upstream down", { status: 500 });
}, async (context) => {
  const result = await context.request("/api/cards/search?game=pokemon&q=pikachu&lang=en");
  assert.equal(result.status, 502);
}));

test("returns 502 when the TCGdex request throws", () => withContext(async (url) => {
  if (url.includes("pokemon_species_names.csv")) return new Response("[]", { status: 200 });
  throw new Error("network down");
}, async (context) => {
  const result = await context.request("/api/cards/search?game=pokemon&q=pikachu&lang=en");
  assert.equal(result.status, 502);
  assert.match(result.body.error, /network down/);
}));

test("caches repeated searches and set lookups", async () => {
  const counters = { pokedex: 0, sets: 0, cards: 0 };
  const context = await createTestContext({ fetchImpl: createSearchFetch(counters) });
  try {
    await context.request("/api/cards/search?game=pokemon&q=pikachu&lang=en");
    const second = await context.request("/api/cards/search?game=pokemon&q=pikachu&lang=en");
    assert.equal(second.status, 200);
    assert.equal(counters.pokedex, 1);
    assert.equal(counters.sets, 1);
    assert.equal(counters.cards, 1);
  } finally {
    await context.close();
  }
});

test("searches Scryfall and YGOPRODeck and maps no-match statuses to empty results", () => withContext(async (url, options) => {
  assert.match(options.headers["User-Agent"], /^Grideko\//);
  if (url.includes("scryfall.com") && url.includes("nothing")) return jsonResponse({ object: "error" }, 404);
  if (url.includes("scryfall.com")) {
    return jsonResponse({ data: [{
      id: "mtg-1", name: "Lightning Bolt", collector_number: "161", set_name: "Alpha",
      image_uris: { small: "https://cards.scryfall.io/small/a.jpg", normal: "https://cards.scryfall.io/normal/a.jpg" },
    }] });
  }
  if (url.includes("ygoprodeck.com") && url.includes("nothing")) return jsonResponse({ error: "No card" }, 400);
  if (url.includes("ygoprodeck.com")) {
    return jsonResponse({ data: [{
      id: 46986414, name: "Dark Magician", type: "Normal Monster",
      card_sets: [{ set_code: "LOB-005", set_name: "Legend of Blue Eyes" }],
      card_images: [{ image_url: "https://images.ygoprodeck.com/images/cards/46986414.jpg", image_url_small: "https://images.ygoprodeck.com/images/cards_small/46986414.jpg" }],
    }] });
  }
  throw new Error(`Unexpected URL: ${url}`);
}, async (context) => {
  const mtg = await context.request("/api/cards/search?game=mtg&q=bolt&lang=en");
  assert.equal(mtg.status, 200);
  assert.equal(mtg.body.data[0].externalId, "mtg-1");
  assert.equal(mtg.body.data[0].set, "Alpha");
  const ygo = await context.request("/api/cards/search?game=yugioh&q=magician&lang=en");
  assert.equal(ygo.body.data[0].externalId, "46986414");
  assert.equal(ygo.body.data[0].number, "LOB-005");
  assert.deepEqual((await context.request("/api/cards/search?game=mtg&q=nothing&lang=en")).body.data, []);
  assert.deepEqual((await context.request("/api/cards/search?game=yugioh&q=nothing&lang=en")).body.data, []);
}));

test("parses a card number typed after the name", () => {
  assert.deepEqual(parseQuery("charizard 4/102"), { name: "charizard", number: "4/102" });
  assert.deepEqual(parseQuery("mew #151"), { name: "mew", number: "#151" });
  assert.deepEqual(parseQuery("pikachu 058"), { name: "pikachu", number: "058" });
  assert.deepEqual(parseQuery("Porygon2"), { name: "Porygon2", number: "" });
  assert.deepEqual(parseQuery("Lightning Bolt"), { name: "Lightning Bolt", number: "" });
  for (const typed of ["mew 025//025", "mew 025 / 025", "mew 025\\025"]) {
    assert.deepEqual(parseQuery(typed), { name: "mew", number: "025/025" }, typed);
  }
});

test("matches card numbers across provider formats", () => {
  assert.equal(normalizeNumber("004/102"), "4");
  assert.equal(matchesNumber("4", "4/102"), true);
  assert.equal(matchesNumber("CC002", "2"), true);
  assert.equal(matchesNumber("LOB-005", "5"), true);
  assert.equal(matchesNumber("CT13-EN003", "3"), true);
  assert.equal(matchesNumber("CT13-EN003", "13"), false);
  assert.equal(matchesNumber("14", "4"), false);
  assert.equal(matchesNumber("CC004", "cc2"), false);
  // Regression: "5" matched the subset number "SBC1-ENA05".
  assert.equal(matchesNumber("SBC1-ENA05", "5"), false);
  assert.equal(matchesNumber("SBC1-ENA05", "a5"), true);
  assert.equal(matchesNumber("LOB-EN005", "5"), true);
  // Regression: the total after the slash was ignored, so "4/102" also found #4 of every other set.
  assert.equal(matchesNumber("4", "4/102", 102), true);
  assert.equal(matchesNumber("4", "4/102", 25), false);
  assert.equal(matchesNumber("4", "4/102", undefined), true);
});

test("filters TCGdex by exact set and by number", async () => {
  const urls = [];
  await withContext(async (url) => {
    urls.push(url);
    if (url.includes("pokemon_species_names.csv")) return jsonResponse([]);
    if (url.endsWith("/sets")) {
      return jsonResponse([
        { id: "base1", name: "Base Set", cardCount: { official: 102 } },
        { id: "dp1", name: "Diamond & Pearl", cardCount: { official: 130 } },
      ]);
    }
    return jsonResponse([
      { id: "dp1-4", localId: "4", name: "Charizard" },
      { id: "base1-4", localId: "4", name: "Charizard", image: "https://assets.tcgdex.net/en/base/base1/4" },
      { id: "base1-14", localId: "14", name: "Raichu", image: "https://assets.tcgdex.net/en/base/base1/14" },
    ]);
  }, async (context) => {
    const bySet = await context.request("/api/cards/search?game=pokemon&set=base1&number=4&lang=en");
    assert.equal(bySet.status, 200);
    // Among equal names the card with a picture comes first.
    assert.deepEqual(bySet.body.data.map((card) => card.externalId), ["base1-4", "dp1-4"]);
    assert.equal(bySet.body.data[0].setTotal, undefined);
    assert.ok(urls.some((url) => url.includes("set.id=eq%3Abase1") && !url.includes("name=")));
    const typed = await context.request(`/api/cards/search?game=pokemon&q=${encodeURIComponent("charizard 4/102")}&lang=en`);
    assert.deepEqual(typed.body.data.map((card) => card.externalId), ["base1-4"]);
    const missing = await context.request("/api/cards/search?game=pokemon&number=4&lang=en");
    assert.equal(missing.status, 400);
  });
});

test("passes set and number filters to Scryfall and YGOPRODeck", async () => {
  const urls = [];
  await withContext(async (url) => {
    urls.push(decodeURIComponent(url.replaceAll("+", " ")));
    if (url.includes("scryfall.com")) {
      return jsonResponse({ data: [{
        id: "mtg-1", name: "Lightning Bolt", collector_number: "161", set_name: "Alpha",
        image_uris: { small: "https://cards.scryfall.io/small/a.jpg", normal: "https://cards.scryfall.io/normal/a.jpg" },
      }] });
    }
    return jsonResponse({ data: [{
      id: 46986414, name: "Dark Magician", type: "Normal Monster",
      card_sets: [{ set_code: "LOB-005", set_name: "Legend of Blue Eyes" }, { set_code: "SDY-006", set_name: "Starter Deck: Yugi" }],
      card_images: [{ image_url: "https://images.ygoprodeck.com/images/cards/1.jpg", image_url_small: "https://images.ygoprodeck.com/images/cards_small/1.jpg" }],
    }] });
  }, async (context) => {
    const mtg = await context.request("/api/cards/search?game=mtg&q=bolt&set=lea&number=161&lang=en");
    assert.equal(mtg.body.data.length, 1);
    assert.ok(urls.some((url) => url.includes("q=bolt e:lea cn:161")));
    const ygo = await context.request(`/api/cards/search?game=yugioh&set=${encodeURIComponent("Starter Deck: Yugi")}&lang=en`);
    assert.equal(ygo.body.data[0].number, "SDY-006");
    assert.ok(urls.some((url) => url.includes("cardset=Starter Deck: Yugi") && !url.includes("fname")));
    // Without a set, the number picks the printing: "dark magician 6" is SDY-006, not the first printing.
    const typed = await context.request("/api/cards/search?game=yugioh&q=dark%20magician%206&lang=en");
    assert.deepEqual(typed.body.data.map((card) => card.number), ["SDY-006"]);
  });
});

test("lists sets per game, cached, and maps outages to 502", async () => {
  let calls = 0;
  await withContext(async (url) => {
    calls += 1;
    if (url.includes("tcgdex")) return jsonResponse([{ id: "cel25cc", name: "Celebrations Classic Collection" }]);
    if (url.includes("scryfall")) return jsonResponse({ data: [{ code: "lea", name: "Limited Edition Alpha" }] });
    return new Response("down", { status: 500 });
  }, async (context) => {
    const pokemon = await context.request("/api/cards/sets?game=pokemon&lang=en");
    assert.deepEqual(pokemon.body.data, [{ id: "cel25cc", name: "Celebrations Classic Collection" }]);
    await context.request("/api/cards/sets?game=pokemon&lang=en");
    const mtg = await context.request("/api/cards/sets?game=mtg&lang=en");
    assert.deepEqual(mtg.body.data, [{ id: "lea", name: "Limited Edition Alpha" }]);
    assert.equal(calls, 2);
    const ygo = await context.request("/api/cards/sets?game=yugioh&lang=en");
    assert.equal(ygo.status, 502);
    const invalid = await context.request("/api/cards/sets?game=pokemon&lang=xx");
    assert.equal(invalid.status, 400);
  });
});

const NAMES_CSV = [
  "pokemon_species_id,local_language_id,name,genus",
  "151,4,夢幻,新種寶可夢",
  "151,9,Mew,New Species Pokémon",
  "151,11,ミュウ,しんしゅポケモン",
  "151,12,梦幻,新种宝可梦",
  "151,8,Mew,Pokémon Novaspecie",
  '83,9,"Farfetch\'d, the duck",Wild Duck Pokémon',
].join("\n");

test("reads Pokémon names in English, Japanese and both Chinese scripts", () => {
  const names = parsePokemonNames(NAMES_CSV);
  assert.deepEqual(names.mew, { en: "Mew", ja: "ミュウ", "zh-cn": "梦幻", "zh-tw": "夢幻" });
  assert.equal(names["farfetch'd, the duck"].en, "Farfetch'd, the duck");
});

test("searches Traditional Chinese with the Traditional name", async () => {
  const urls = [];
  const fetchImpl = async (url) => {
    urls.push(url);
    if (url.includes("pokemon_species_names.csv")) return new Response(NAMES_CSV);
    if (url.includes("/sets")) return jsonResponse([{ id: "S8a", name: "25週年" }]);
    return jsonResponse([{ id: "S8a-002", localId: "002", name: "夢幻", image: "https://assets.tcgdex.net/zh-tw/S/S8a/002" }]);
  };
  await withContext(fetchImpl, async (context) => {
    const result = await context.request("/api/cards/search?game=pokemon&q=mew&lang=zh-tw");
    assert.equal(result.status, 200);
    assert.equal(result.body.language, "zh-tw");
    assert.equal(result.body.data[0].language, "ZH-TW");
  });
  assert.ok(urls.some((url) => url.includes("/v2/zh-tw/cards?name=%E5%A4%A2%E5%B9%BB")), urls.join("\n"));
});

test("does not search Simplified Chinese: TCGdex has almost no cards there", () => withContext(createSearchFetch({ pokedex: 0, sets: 0, cards: 0 }), async (context) => {
  const result = await context.request("/api/cards/search?game=pokemon&q=pikachu&lang=zh-cn");
  assert.equal(result.status, 400);
}));

test("searches Yu-Gi-Oh! in English only: other languages would show English pictures", () => withContext(createSearchFetch({ pokedex: 0, sets: 0, cards: 0 }), async (context) => {
  for (const lang of ["it", "fr", "de"]) {
    assert.equal((await context.request(`/api/cards/search?game=yugioh&q=mago&lang=${lang}`)).status, 400);
  }
}));

test("ranks the closest names first", () => {
  assert.equal(nameRank("Sol Ring", "sol ring"), 0);
  assert.equal(nameRank("Éclair", "eclair"), 0);
  assert.equal(nameRank("Sol Ring Token", "sol ring"), 1);
  assert.equal(nameRank("Emeritus of Conflict // Lightning Bolt", "lightning bolt"), 2);
  assert.equal(nameRank("Searing Soloist", "sol ring"), 3);
});

test("puts the exact name before partial word matches", () => withContext(async (url) => {
  if (url.includes("scryfall.com")) {
    return jsonResponse({ data: ["Searing Soloist", "Sol Ring", "Sol Ring Token"].map((name, index) => ({
      id: `mtg-${index}`, name, collector_number: String(index), set_name: "Set",
    })) });
  }
  throw new Error(`Unexpected URL: ${url}`);
}, async (context) => {
  const result = await context.request("/api/cards/search?game=mtg&q=sol%20ring&lang=en");
  assert.deepEqual(result.body.data.map((card) => card.name), ["Sol Ring", "Sol Ring Token", "Searing Soloist"]);
}));

test("spaces calls to a rate-limited API", async () => {
  const turn = spacer(40);
  const started = Date.now();
  const times = [];
  await Promise.all([0, 1, 2].map(async () => { await turn(); times.push(Date.now() - started); }));
  times.sort((a, b) => a - b);
  assert.ok(times[0] < 20, `first call waits: ${times}`);
  assert.ok(times[1] >= 35 && times[2] >= 75, `calls too close: ${times}`);
});
