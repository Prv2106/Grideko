import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { createConfig } from "../src/config.js";
import { createStore, normalizeState } from "../src/db.js";
import { createApp } from "../src/app.js";

function temporaryConfig() {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "tcg-binder-db-test-"));
  const config = createConfig({ dataDir, port: 0 });
  fs.mkdirSync(config.mediaDir, { recursive: true });
  return { dataDir, config };
}

test("creates a missing database and normalizes missing collections", () => {
  const { dataDir, config } = temporaryConfig();
  try {
    const store = createStore(config.dbFile);
    const created = store.read();
    assert.deepEqual(created.shelves.map((shelf) => shelf.name), ["Raccoglitori"]);
    assert.deepEqual({ ...created, shelves: [] }, { binders: [], library: [], recentlyDeleted: [], folders: [], shelves: [] });

    fs.writeFileSync(config.dbFile, JSON.stringify({ binders: [] }));
    const migrated = store.read();
    assert.equal(migrated.shelves.length, 1);
    assert.deepEqual(migrated.library, []);
    assert.throws(() => normalizeState({ binders: {} }), /must be an array/);
    assert.throws(() => normalizeState({ binders: [], shelves: [] }), /at least one shelf/);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("migrates pre-3.1 data to shelves and cardboard photos, keeping a copy once", () => {
  const { dataDir, config } = temporaryConfig();
  try {
    const store = createStore(config.dbFile);
    const legacy = {
      binders: [{ id: "b1", name: "A", pages: [] }],
      recentlyDeleted: [{ id: "b2", name: "B", pages: [] }],
      library: [
        { id: "local", name: "Foto", imagePath: "/media/a.png", cardUrl: "https://example.com", lowPrice: 5 },
        { id: "online", name: "Online", imagePath: "/media/b.png", game: "mtg", externalId: "x", lowPrice: 2 },
      ],
      folders: [],
    };
    fs.writeFileSync(config.dbFile, JSON.stringify(legacy));
    const state = store.read();
    const shelfId = state.shelves[0].id;
    assert.equal(state.binders[0].shelfId, shelfId);
    assert.equal(state.recentlyDeleted[0].shelfId, shelfId);
    assert.equal(state.library[0].lowPrice, null);
    assert.equal(state.library[0].cardUrl, null);
    assert.equal(state.library[1].lowPrice, 2);

    const copy = path.join(dataDir, "binders.pre-3.1.json");
    assert.deepEqual(JSON.parse(fs.readFileSync(copy, "utf8")), legacy);
    store.update(() => {});
    fs.writeFileSync(config.dbFile, JSON.stringify({ ...legacy, binders: [] }));
    store.read();
    assert.deepEqual(JSON.parse(fs.readFileSync(copy, "utf8")), legacy, "the first copy is never overwritten");

    assert.throws(() => normalizeState({ binders: [{ id: "b", name: "B", pages: [], shelfId: "nope" }], shelves: [{ id: "s", name: "S" }] }), /unknown shelf/);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("migrates legacy cardmarket urls and rejects invalid entity shapes", () => {
  const { dataDir, config } = temporaryConfig();
  try {
    const store = createStore(config.dbFile);
    fs.writeFileSync(config.dbFile, JSON.stringify({
      binders: [],
      library: [
        { id: "c1", name: "Legacy", imagePath: "/media/x.png", cardmarketUrl: "https://example.com/card" },
        { id: "c2", name: "Online", imagePath: "/media/y.png", pokemontcgId: "sv03.5-001-zh-cn" },
      ],
      recentlyDeleted: [],
      folders: [],
    }));
    const card = store.read().library[0];
    // Legacy links on local photos are dropped by the 3.1 cardboard rule.
    assert.equal(card.cardUrl, null);
    assert.equal(card.cardmarketUrl, undefined);
    const online = store.read().library[1];
    assert.equal(online.externalId, "sv03.5-001");
    assert.equal(online.game, "pokemon");
    assert.equal(online.pokemontcgId, undefined);

    assert.throws(() => normalizeState({ binders: [{ id: "b1", name: "Broken" }] }), /invalid pages/);
    assert.throws(() => normalizeState({ binders: [], library: [{ id: "c1" }] }), /no image path/);
  } finally {
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("fails loudly on a corrupt database instead of returning empty state", async () => {
  const { dataDir, config } = temporaryConfig();
  const store = createStore(config.dbFile);
  fs.writeFileSync(config.dbFile, "{ definitely not json");
  assert.throws(() => store.read(), /corrupt/);

  const app = createApp({ store, config });
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
  });
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/state`);
    assert.equal(response.status, 500);
    assert.deepEqual(await response.json(), { error: "Internal server error" });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("rejects unknown API routes with JSON", async () => {
  const { dataDir, config } = temporaryConfig();
  const store = createStore(config.dbFile);
  const app = createApp({ store, config });
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
  });
  try {
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/unknown`);
    assert.equal(response.status, 404);
    assert.deepEqual(await response.json(), { error: "API endpoint not found" });
  } finally {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  }
});

test("gives pre-3.1 binders, also recently deleted ones, the default pocket color", () => {
  const state = normalizeState({
    binders: [{ id: "a", name: "A", pages: [] }, { id: "b", name: "B", pages: [], pocketColor: "#b91c1c" }],
    recentlyDeleted: [{ id: "c", name: "C", pages: [] }],
    library: [],
    folders: [],
  });
  assert.equal(state.binders[0].pocketColor, "#0d0d0f");
  assert.equal(state.binders[1].pocketColor, "#b91c1c");
  assert.equal(state.recentlyDeleted[0].pocketColor, "#0d0d0f");
});

test("turns the old maroon red sleeves, also recently deleted ones, into the lighter red", () => {
  const state = normalizeState({
    binders: [{ id: "a", name: "A", pages: [], pocketColor: "#991b1b" }, { id: "b", name: "B", pages: [], pocketColor: "#1e3a8a" }],
    recentlyDeleted: [{ id: "c", name: "C", pages: [], pocketColor: "#991b1b" }],
  });
  assert.equal(state.binders[0].pocketColor, "#e8625c");
  assert.equal(state.binders[1].pocketColor, "#1e3a8a");
  assert.equal(state.recentlyDeleted[0].pocketColor, "#e8625c");
});
