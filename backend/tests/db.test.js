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
    assert.deepEqual(store.read(), { binders: [], library: [], recentlyDeleted: [], folders: [] });

    fs.writeFileSync(config.dbFile, JSON.stringify({ binders: [] }));
    assert.deepEqual(store.read(), { binders: [], library: [], recentlyDeleted: [], folders: [] });
    assert.throws(() => normalizeState({ binders: {} }), /must be an array/);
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
    assert.equal(card.cardUrl, "https://example.com/card");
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
