import assert from "node:assert/strict";
import http from "node:http";
import test from "node:test";
import { createBinder, createCard, createTestContext } from "./helpers.js";

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), { status, headers: { "Content-Type": "application/json" } });
}

async function binderWithCards(context, links) {
  const binder = await createBinder(context);
  const slots = {};
  const cards = [];
  for (const [index, link] of links.entries()) {
    const card = await createCard(context, `Card ${index}`);
    if (link) context.store.update((state) => Object.assign(state.library.find((c) => c.id === card.id), link));
    slots[index] = index % 2 ? { cardId: card.id, spanC: 1, spanR: 1 } : card.id;
    cards.push(card);
  }
  const saved = await context.json(`/api/binders/${binder.id}/pages/${binder.pages[0].id}/slots`, "PUT", { slots });
  assert.equal(saved.status, 200, saved.text);
  return { binder, cards };
}

test("refreshes prices from every provider and skips local photos", async () => {
  const context = await createTestContext({
    fetchImpl: async (url) => {
      if (url.includes("api.tcgdex.net/v2/en/cards/sv1-1")) return jsonResponse({ pricing: { cardmarket: { low: 0.1, trend: 1.234 } } });
      if (url.includes("api.tcgdex.net/v2/en/cards/sv1-2")) return jsonResponse({ id: "sv1-2" });
      // Japanese sets exist only in the /ja catalog.
      if (url.includes("api.tcgdex.net/v2/ja/cards/SV2a-006")) return jsonResponse({ pricing: { cardmarket: { low: 0.1, trend: 0.49 } } });
      if (url.includes("scryfall.com/cards/collection")) return jsonResponse({ data: [{ id: "mtg-1", prices: { eur: "0.50" } }] });
      if (url.includes("ygoprodeck.com")) return jsonResponse({ data: [{ id: 46986414, card_prices: [{ cardmarket_price: "2.10" }] }] });
      throw new Error(`Unexpected URL: ${url}`);
    },
  });
  try {
    const { binder, cards } = await binderWithCards(context, [
      { game: "pokemon", externalId: "sv1-1" },
      { game: "pokemon", externalId: "sv1-2" },
      { game: "mtg", externalId: "mtg-1" },
      { game: "yugioh", externalId: "46986414" },
      null,
      { game: "pokemon", externalId: "SV2a-006", language: "JA" },
    ]);
    const result = await context.json(`/api/binders/${binder.id}/refresh-prices`, "POST", {});
    assert.equal(result.status, 200, result.text);
    assert.deepEqual(result.body, { updated: 4, missing: 1, unlinked: 1 });

    const library = new Map((await context.request("/api/state")).body.library.map((card) => [card.id, card]));
    assert.equal(library.get(cards[0].id).lowPrice, 1.23);
    assert.equal(library.get(cards[0].id).priceSource, "Cardmarket via TCGdex");
    assert.ok(library.get(cards[0].id).priceUpdatedAt);
    assert.equal(library.get(cards[1].id).lowPrice, null);
    assert.equal(library.get(cards[2].id).lowPrice, 0.5);
    assert.equal(library.get(cards[3].id).lowPrice, 2.1);
    assert.equal(library.get(cards[4].id).lowPrice, null);
    assert.equal(library.get(cards[5].id).lowPrice, 0.49);
  } finally {
    await context.close();
  }
});

test("an upstream outage returns 502 and writes nothing", async () => {
  const context = await createTestContext({ fetchImpl: async () => new Response("down", { status: 500 }) });
  try {
    const { binder, cards } = await binderWithCards(context, [{ game: "pokemon", externalId: "sv1-1", lowPrice: 4 }]);
    const result = await context.json(`/api/binders/${binder.id}/refresh-prices`, "POST", {});
    assert.equal(result.status, 502);
    assert.equal((await context.request("/api/state")).body.library.find((c) => c.id === cards[0].id).lowPrice, 4);
    assert.equal((await context.json("/api/binders/missing/refresh-prices", "POST", {})).status, 404);
  } finally {
    await context.close();
  }
});

test("rejects requests for non-loopback host names", async () => {
  const context = await createTestContext();
  try {
    // fetch cannot override Host, so use a raw request as a rebinding page would.
    const status = await new Promise((resolve, reject) => {
      http.get(`${context.baseUrl}/api/health`, { headers: { Host: "evil.example" } }, (res) => {
        res.resume();
        resolve(res.statusCode);
      }).on("error", reject);
    });
    assert.equal(status, 403);
  } finally {
    await context.close();
  }
});

test("cards found through PokéWallet never reach TCGdex for a price", async () => {
  const { PROVIDERS } = await import("../src/providers.js");
  const urls = [];
  const fetchImpl = async (url) => {
    urls.push(url);
    return new Response(JSON.stringify({ pricing: { cardmarket: { trend: 2 } } }), { status: 200 });
  };
  const prices = await PROVIDERS.pokemon.prices(fetchImpl, [{ externalId: "pokewallet:pk_ab12cd", language: "ZH-TW" }, { externalId: "base1-4", language: "EN" }]);
  assert.deepEqual([...prices], [["pokewallet:pk_ab12cd", null], ["base1-4", 2]]);
  assert.deepEqual(urls, ["https://api.tcgdex.net/v2/en/cards/base1-4"]);
});
