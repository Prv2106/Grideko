import assert from "node:assert/strict";
import test from "node:test";
import { createBinder, createTestContext } from "./helpers.js";

async function withContext(run) {
  const context = await createTestContext();
  try {
    await run(context);
  } finally {
    await context.close();
  }
}

test("creates, renames and rejects duplicate or invalid shelves", () => withContext(async (context) => {
  const [initial] = (await context.request("/api/state")).body.shelves;
  assert.equal(initial.name, "Raccoglitori");

  const created = await context.json("/api/shelves", "POST", { name: "  Pokémon  " });
  assert.equal(created.status, 201);
  assert.equal(created.body.name, "Pokémon");
  assert.equal((await context.json("/api/shelves", "POST", { name: "pokémon" })).status, 409);
  assert.equal((await context.json("/api/shelves", "POST", { name: "" })).status, 400);
  assert.equal((await context.json("/api/shelves", "POST", { name: "x".repeat(61) })).status, 400);

  const renamed = await context.json(`/api/shelves/${created.body.id}`, "PUT", { name: "Yu-Gi-Oh!" });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.name, "Yu-Gi-Oh!");
  assert.equal((await context.json(`/api/shelves/${created.body.id}`, "PUT", { name: "RACCOGLITORI" })).status, 409);
  assert.equal((await context.json("/api/shelves/missing", "PUT", { name: "A" })).status, 404);
}));

test("binders are created on a shelf and can move between shelves", () => withContext(async (context) => {
  const [first] = (await context.request("/api/state")).body.shelves;
  const second = (await context.json("/api/shelves", "POST", { name: "Magic" })).body;

  assert.equal((await createBinder(context)).shelfId, first.id, "no shelfId means the first shelf");
  const placed = await context.json("/api/binders", "POST", { name: "M", rows: 3, cols: 3, shelfId: second.id });
  assert.equal(placed.status, 201);
  assert.equal(placed.body.shelfId, second.id);
  assert.equal((await context.json("/api/binders", "POST", { name: "X", rows: 3, cols: 3, shelfId: "missing" })).status, 404);

  const moved = await context.json(`/api/binders/${placed.body.id}/shelf`, "PUT", { shelfId: first.id });
  assert.equal(moved.status, 200);
  assert.equal(moved.body.shelfId, first.id);
  assert.equal((await context.json(`/api/binders/${placed.body.id}/shelf`, "PUT", { shelfId: "missing" })).status, 404);
  assert.equal((await context.json(`/api/binders/${placed.body.id}/shelf`, "PUT", {})).status, 400);
  assert.equal((await context.json("/api/binders/missing/shelf", "PUT", { shelfId: first.id })).status, 404);
}));

test("deleting a shelf re-homes its binders, including deleted ones, and keeps the last shelf", () => withContext(async (context) => {
  const [first] = (await context.request("/api/state")).body.shelves;
  const second = (await context.json("/api/shelves", "POST", { name: "Yu-Gi-Oh!" })).body;
  const kept = (await context.json("/api/binders", "POST", { name: "A", rows: 3, cols: 3, shelfId: second.id })).body;
  const trashed = (await context.json("/api/binders", "POST", { name: "B", rows: 3, cols: 3, shelfId: second.id })).body;
  await context.request(`/api/binders/${trashed.id}`, { method: "DELETE" });

  const removed = await context.request(`/api/shelves/${second.id}`, { method: "DELETE" });
  assert.equal(removed.status, 200);
  assert.deepEqual(removed.body.shelves.map((shelf) => shelf.id), [first.id]);
  assert.equal(removed.body.binders.find((binder) => binder.id === kept.id).shelfId, first.id);
  const state = (await context.request("/api/state")).body;
  assert.equal(state.recentlyDeleted[0].shelfId, first.id);

  assert.equal((await context.request(`/api/shelves/${second.id}`, { method: "DELETE" })).status, 404);
  assert.equal((await context.request(`/api/shelves/${first.id}`, { method: "DELETE" })).status, 409);
}));
