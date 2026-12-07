import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { PNG_BASE64, createBinder, createCard, createTestContext, pngBlob } from "./helpers.js";

async function withContext(options, run) {
  const context = await createTestContext(options);
  try {
    await run(context);
  } finally {
    await context.close();
  }
}

test("uploads single and multiple images with validation", () => withContext({}, async (context) => {
  const single = new FormData();
  single.append("image", pngBlob(), "card.png");
  single.append("name", "Uploaded card");
  const singleResponse = await context.request("/api/library/upload", { method: "POST", body: single });
  assert.equal(singleResponse.status, 201);
  assert.equal(singleResponse.body.name, "Uploaded card");
  assert.match(singleResponse.body.imagePath, /^\/media\/card-.*\.png$/);
  assert.equal(fs.existsSync(path.join(context.config.mediaDir, path.basename(singleResponse.body.imagePath))), true);

  const multiple = new FormData();
  multiple.append("images", pngBlob(), "one.png");
  multiple.append("images", pngBlob(), "two.png");
  const multipleResponse = await context.request("/api/library/upload-multiple", { method: "POST", body: multiple });
  assert.equal(multipleResponse.status, 201);
  assert.equal(multipleResponse.body.length, 2);
  assert.equal(multipleResponse.body[0].name, "one");

  const invalid = new FormData();
  invalid.append("image", new Blob(["not an image"], { type: "image/png" }), "fake.png");
  const invalidResponse = await context.request("/api/library/upload", { method: "POST", body: invalid });
  assert.equal(invalidResponse.status, 400);
  assert.equal((await context.request("/api/state")).body.library.length, 3);
}));

test("maps remote image transport failures to 502", () => withContext(
  { fetchImpl: async () => { throw new Error("network down"); } },
  async (context) => {
    const response = await context.json("/api/library/add-online", "POST", {
      game: "pokemon",
      externalId: "sv1-1",
      language: "IT",
      imageUrl: "https://assets.tcgdex.net/it/sv/sv1/1/low.png",
      name: "Offline",
    });
    assert.equal(response.status, 502);
    assert.match(response.body.error, /network down/);
    assert.equal((await context.request("/api/state")).body.library.length, 0);
  }
));

test("validates pasted image payloads", () => withContext({}, async (context) => {
  const invalid = await context.json("/api/library/paste", "POST", {
    imageBase64: "data:image/png;base64,not-base64!",
  });
  assert.equal(invalid.status, 400);

  const wrongSignature = await context.json("/api/library/paste", "POST", {
    imageBase64: `data:image/png;base64,${Buffer.from("plain text").toString("base64")}`,
  });
  assert.equal(wrongSignature.status, 400);

  const card = await createCard(context);
  assert.equal(card.language, "-");
  assert.equal(card.folderId, null);
}));

test("updates card metadata and rejects unsafe urls", () => withContext({}, async (context) => {
  const folder = (await context.json("/api/folders", "POST", { name: "Binder folder" })).body;
  const card = await createCard(context);
  // Link and price are reserved to online cards (game + externalId).
  context.store.update((state) => Object.assign(state.library.find((item) => item.id === card.id), { game: "mtg", externalId: "mtg-1" }));

  const updated = await context.json(`/api/library/${card.id}`, "PUT", {
    name: "Updated",
    language: "IT",
    condition: "NM",
    lowPrice: "1.50",
    cardUrl: "https://example.com/card",
    description: "Note",
    folderId: folder.id,
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.name, "Updated");
  assert.equal(updated.body.language, "IT");
  assert.equal(updated.body.condition, "NM");
  assert.equal(updated.body.lowPrice, 1.5);
  assert.equal(updated.body.cardUrl, "https://example.com/card");
  assert.equal(updated.body.folderId, folder.id);

  const unsafe = await context.json(`/api/library/${card.id}`, "PUT", {
    cardUrl: "javascript:alert(1)",
  });
  assert.equal(unsafe.status, 400);

  const badLanguage = await context.json(`/api/library/${card.id}`, "PUT", { language: "XX" });
  assert.equal(badLanguage.status, 400);

  const batch = await context.json("/api/library/batch", "PUT", {
    updates: [
      { id: card.id, language: "EN", lowPrice: 2, condition: "Mint" },
    ],
  });
  assert.equal(batch.status, 200);
  assert.equal((await context.request("/api/state")).body.library[0].lowPrice, 2);
}));

test("deleting a card removes string and object slot references", () => withContext({}, async (context) => {
  const binder = await createBinder(context);
  const card = await createCard(context);
  const second = await createCard(context, "Second card");
  const page = binder.pages[0];

  await context.json(`/api/binders/${binder.id}/pages/${page.id}/slots`, "PUT", {
    slots: {
      0: card.id,
      1: { cardId: second.id, spanC: 1, spanR: 1 },
    },
  });

  const imagePath = card.imagePath;
  const deleted = await context.request(`/api/library/${card.id}`, { method: "DELETE" });
  assert.equal(deleted.status, 200);
  const state = (await context.request("/api/state")).body;
  assert.equal(state.library.some((item) => item.id === card.id), false);
  assert.equal(state.binders[0].pages[0].slots["0"], undefined);
  assert.equal(state.binders[0].pages[0].slots["1"].cardId, second.id);
  assert.equal(fs.existsSync(path.join(context.config.mediaDir, path.basename(imagePath))), false);

  const missing = await context.request(`/api/library/${card.id}`, { method: "DELETE" });
  assert.equal(missing.status, 404);
}));

test("deleting a card also cleans references in soft-deleted binders", () => withContext({}, async (context) => {
  const binder = await createBinder(context);
  const card = await createCard(context);
  await context.json(`/api/binders/${binder.id}/pages/${binder.pages[0].id}/slots`, "PUT", {
    slots: { 0: { cardId: card.id, spanC: 1, spanR: 1 } },
  });
  await context.request(`/api/binders/${binder.id}`, { method: "DELETE" });
  const deleted = await context.request(`/api/library/${card.id}`, { method: "DELETE" });
  assert.equal(deleted.status, 200);
  const state = (await context.request("/api/state")).body;
  assert.deepEqual(state.recentlyDeleted[0].pages[0].slots, {});
}));

test("batch deletes cards in one request", () => withContext({}, async (context) => {
  const binder = await createBinder(context);
  const first = await createCard(context, "First");
  const second = await createCard(context, "Second");
  const page = binder.pages[0];
  await context.json(`/api/binders/${binder.id}/pages/${page.id}/slots`, "PUT", {
    slots: {
      0: first.id,
      1: { cardId: second.id, spanC: 1, spanR: 1 },
    },
  });

  const deleted = await context.json("/api/library/batch-delete", "POST", {
    ids: [first.id, second.id],
  });
  assert.equal(deleted.status, 200);
  assert.equal(deleted.body.deletedCount, 2);
  const state = (await context.request("/api/state")).body;
  assert.equal(state.library.length, 0);
  assert.deepEqual(state.binders[0].pages[0].slots, {});
}));

test("adds online cards with their current price, only when the remote image is valid", () => withContext(
  {
    fetchImpl: async (url) => {
      if (url.includes("/missing")) return new Response("not found", { status: 404 });
      // The price is read in the card's own TCGdex catalog.
      if (url === "https://api.tcgdex.net/v2/it/cards/sv03.5-001") return Response.json({ pricing: { cardmarket: { low: 1, trend: 3.456 } } });
      assert.ok(!url.includes("api.tcgdex.net"), `unexpected price lookup ${url}`);
      return new Response(Buffer.from(PNG_BASE64, "base64"), {
        status: 200,
        headers: { "Content-Type": "image/png" },
      });
    },
  },
  async (context) => {
    const card = await context.json("/api/library/add-online", "POST", {
      game: "pokemon",
      externalId: "sv03.5-001",
      language: "IT",
      imageUrl: "https://assets.tcgdex.net/it/sv/sv03.5/001/low.png",
      name: "Online card",
      cardUrl: null,
    });
    assert.equal(card.status, 201);
    assert.equal(card.body.language, "IT");
    assert.equal(card.body.game, "pokemon");
    assert.equal(card.body.externalId, "sv03.5-001");
    assert.equal(card.body.lowPrice, 3.46);
    assert.equal(card.body.priceSource, "Cardmarket via TCGdex");

    const failed = await context.json("/api/library/add-online", "POST", {
      game: "pokemon",
      externalId: "sv03.5-002",
      imageUrl: "https://assets.tcgdex.net/it/sv/sv03.5/missing.png",
      name: "Missing",
    });
    assert.equal(failed.status, 502);

    // SSRF guard: hosts outside the provider allowlist are never fetched.
    const foreignHost = await context.json("/api/library/add-online", "POST", {
      game: "pokemon",
      externalId: "x-1",
      imageUrl: "http://127.0.0.1:22/card.png",
    });
    assert.equal(foreignHost.status, 400);
    const unknownGame = await context.json("/api/library/add-online", "POST", {
      game: "chess",
      externalId: "x-1",
      imageUrl: "https://assets.tcgdex.net/x.png",
    });
    assert.equal(unknownGame.status, 400);
    assert.equal((await context.request("/api/state")).body.library.length, 1);
  }
));

test("adds an online card the provider has no picture for with a placeholder, keeping link and price until a photo replaces it", () => withContext(
  {
    fetchImpl: async (url) => {
      assert.equal(url, "https://api.tcgdex.net/v2/en/cards/cel25-25", "nothing but the price is fetched");
      return Response.json({ pricing: { cardmarket: { trend: 12.5 } } });
    },
  },
  async (context) => {
    const added = await context.json("/api/library/add-online", "POST", {
      game: "pokemon", externalId: "cel25-25", language: "EN", imageUrl: null, name: "Mew", cardUrl: "https://example.com/mew",
    });
    assert.equal(added.status, 201);
    assert.equal(added.body.lowPrice, 12.5);
    const placeholder = fs.readFileSync(new URL("../src/data/card-placeholder.png", import.meta.url));
    const stored = path.join(context.config.mediaDir, path.basename(added.body.imagePath));
    assert.deepEqual(fs.readFileSync(stored), placeholder);

    const photo = new FormData();
    photo.append("image", new Blob([Buffer.from(PNG_BASE64, "base64")], { type: "image/png" }), "mew.png");
    const replaced = await context.request(`/api/library/${added.body.id}/image`, { method: "POST", body: photo });
    assert.equal(replaced.status, 200);
    assert.notEqual(replaced.body.imagePath, added.body.imagePath);
    assert.equal(fs.existsSync(stored), false, "the placeholder copy is removed");
    assert.equal(replaced.body.cardUrl, "https://example.com/mew");
    assert.equal(replaced.body.lowPrice, 12.5);
    assert.equal(replaced.body.externalId, "cel25-25");

    const missing = await context.json("/api/library/add-online", "POST", { game: "pokemon", externalId: "cel25-25", name: "Mew" });
    assert.equal(missing.status, 400);
  }
));

test("local photos are plain cardboard: no link and no price", () => withContext({}, async (context) => {
  const card = await createCard(context);
  assert.equal((await context.json(`/api/library/${card.id}`, "PUT", { cardUrl: "https://example.com/c" })).status, 400);
  assert.equal((await context.json(`/api/library/${card.id}`, "PUT", { lowPrice: 3 })).status, 400);
  const batch = await context.json("/api/library/batch", "PUT", { updates: [{ id: card.id, lowPrice: 2 }] });
  assert.equal(batch.status, 400);
  // The old "link a photo to an online card" route is gone.
  assert.equal((await context.json(`/api/library/${card.id}/link`, "PUT", { game: "mtg", externalId: "x" })).status, 404);
  const state = (await context.request("/api/state")).body;
  assert.equal(state.library[0].lowPrice, null);
  assert.equal(state.library[0].cardUrl, null);
}));
