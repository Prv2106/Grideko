import assert from "node:assert/strict";
import test from "node:test";
import { createTestContext } from "./helpers.js";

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

test("searches TCGdex, maps set metadata and skips cards without images", () => withContext(
  createSearchFetch({ pokedex: 0, sets: 0, cards: 0 }),
  async (context) => {
    const result = await context.request("/api/cards/search?game=pokemon&q=pikachu&lang=en");
    assert.equal(result.status, 200);
    assert.equal(result.body.data.length, 1);
    assert.equal(result.body.data[0].name, "Pikachu");
    assert.equal(result.body.data[0].set, "Base Set");
    assert.equal(result.body.data[0].imageUrl, "https://assets.tcgdex.net/en/base/base1/58/low.png");
    assert.equal(result.body.data[0].language, "EN");
    assert.equal(result.body.data[0].externalId, "base1-58");
    assert.equal(result.body.data[0].game, "pokemon");
  }
));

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

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
}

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
