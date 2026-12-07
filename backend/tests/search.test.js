import assert from "node:assert/strict";
import test from "node:test";
import { createTestContext } from "./helpers.js";
import { matchesNumber, normalizeNumber, parseQuery } from "../src/services/search.js";

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
}

function createSearchFetch(counters) {
  return async (url) => {
    if (url.includes("pokedex.json")) {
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
function languageFetch(catalogs, urls = []) {
  return async (url) => {
    urls.push(url);
    if (url.includes("pokedex.json")) return jsonResponse([]);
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
  if (url.includes("pokedex.json")) return new Response("[]", { status: 200 });
  return new Response("upstream down", { status: 500 });
}, async (context) => {
  const result = await context.request("/api/cards/search?game=pokemon&q=pikachu&lang=en");
  assert.equal(result.status, 502);
}));

test("returns 502 when the TCGdex request throws", () => withContext(async (url) => {
  if (url.includes("pokedex.json")) return new Response("[]", { status: 200 });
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
  const ygo = await context.request("/api/cards/search?game=yugioh&q=magician&lang=it");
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
});

test("matches card numbers across provider formats", () => {
  assert.equal(normalizeNumber("004/102"), "4");
  assert.equal(matchesNumber("4", "4/102"), true);
  assert.equal(matchesNumber("CC002", "2"), true);
  assert.equal(matchesNumber("LOB-005", "5"), true);
  assert.equal(matchesNumber("14", "4"), false);
  assert.equal(matchesNumber("CC004", "cc2"), false);
});

test("filters TCGdex by exact set and by number", async () => {
  const urls = [];
  await withContext(async (url) => {
    urls.push(url);
    if (url.includes("pokedex.json")) return jsonResponse([]);
    if (url.endsWith("/sets")) return jsonResponse([{ id: "base1", name: "Base Set" }]);
    return jsonResponse([
      { id: "base1-4", localId: "4", name: "Charizard", image: "https://assets.tcgdex.net/en/base/base1/4" },
      { id: "base1-14", localId: "14", name: "Raichu", image: "https://assets.tcgdex.net/en/base/base1/14" },
    ]);
  }, async (context) => {
    const bySet = await context.request("/api/cards/search?game=pokemon&set=base1&number=4&lang=en");
    assert.equal(bySet.status, 200);
    assert.deepEqual(bySet.body.data.map((card) => card.externalId), ["base1-4"]);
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
