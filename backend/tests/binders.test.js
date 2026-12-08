import assert from "node:assert/strict";
import test from "node:test";
import { createBinder, createCard, createTestContext } from "./helpers.js";

async function withContext(run) {
  const context = await createTestContext();
  try {
    await run(context);
  } finally {
    await context.close();
  }
}

test("creates binders and validates grid input", () => withContext(async (context) => {
  const invalid = await context.json("/api/binders", "POST", { name: "Bad", rows: 20, cols: 3 });
  assert.equal(invalid.status, 400);

  const binder = await createBinder(context);
  assert.equal(binder.name, "Test Binder");
  assert.equal(binder.rows, 3);
  assert.equal(binder.cols, 3);
  assert.equal(binder.pages.length, 1);
  assert.deepEqual(binder.pages[0].slots, {});

  const state = await context.request("/api/state");
  assert.equal(state.status, 200);
  assert.equal(state.body.binders.length, 1);
  assert.deepEqual(state.body.recentlyDeleted, []);
  assert.deepEqual(state.body.folders, []);
}));

test("rejects malformed JSON bodies with 400", () => withContext(async (context) => {
  const response = await fetch(`${context.baseUrl}/api/binders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{not valid json",
  });
  assert.equal(response.status, 400);
  assert.deepEqual(await response.json(), { error: "Invalid JSON request body" });
}));

test("renames binders and updates cover color", () => withContext(async (context) => {
  const binder = await createBinder(context);
  const renamed = await context.json(`/api/binders/${binder.id}`, "PUT", { name: "  Renamed  " });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.name, "Renamed");

  const recolor = await context.json(`/api/binders/${binder.id}/color`, "PUT", { color: "#cc241d" });
  assert.equal(recolor.status, 200);
  assert.equal(recolor.body.color, "#cc241d");

  const invalidColor = await context.json(`/api/binders/${binder.id}/color`, "PUT", { color: "red" });
  assert.equal(invalidColor.status, 400);
}));

test("creates binders with a pocket color and updates it", () => withContext(async (context) => {
  const binder = await createBinder(context);
  assert.equal(binder.pocketColor, "#0d0d0f");
  const custom = await context.json("/api/binders", "POST", { name: "Red", rows: 3, cols: 3, pocketColor: "#b91c1c" });
  assert.equal(custom.body.pocketColor, "#b91c1c");

  const recolor = await context.json(`/api/binders/${binder.id}/pocket-color`, "PUT", { pocketColor: "#1e40af" });
  assert.equal(recolor.status, 200);
  assert.equal(recolor.body.pocketColor, "#1e40af");
  const invalid = await context.json(`/api/binders/${binder.id}/pocket-color`, "PUT", { pocketColor: "blue" });
  assert.equal(invalid.status, 400);
  const missing = await context.json("/api/binders/nope/pocket-color", "PUT", { pocketColor: "#1e40af" });
  assert.equal(missing.status, 404);
}));

test("duplicates binders with fresh binder and page ids", () => withContext(async (context) => {
  const binder = await createBinder(context);
  await context.json(`/api/binders/${binder.id}/pages`, "POST", {});
  // Regression: the copy was always named "(copia)", even with the English UI.
  const unnamed = await context.json(`/api/binders/${binder.id}/duplicate`, "POST", {});
  assert.equal(unnamed.status, 400);
  const duplicate = await context.json(`/api/binders/${binder.id}/duplicate`, "POST", { name: "Test Binder (copy)" });
  assert.equal(duplicate.status, 201);
  assert.notEqual(duplicate.body.id, binder.id);
  assert.equal(duplicate.body.name, "Test Binder (copy)");
  assert.equal(duplicate.body.pages.length, 2);
  const sourcePageIds = new Set((await context.request("/api/state")).body.binders[0].pages.map((page) => page.id));
  for (const page of duplicate.body.pages) assert.equal(sourcePageIds.has(page.id), false);
}));

test("soft deletes, restores and permanently deletes binders", () => withContext(async (context) => {
  const binder = await createBinder(context);
  const deleted = await context.request(`/api/binders/${binder.id}`, { method: "DELETE" });
  assert.equal(deleted.status, 200);
  const afterDelete = (await context.request("/api/state")).body;
  assert.equal(afterDelete.binders.length, 0);
  assert.equal(afterDelete.recentlyDeleted.length, 1);
  assert.equal(typeof afterDelete.recentlyDeleted[0].deletedAt, "string");

  const restored = await context.json(`/api/binders/${binder.id}/restore`, "POST", {});
  assert.equal(restored.status, 200);
  assert.equal(restored.body.id, binder.id);
  assert.equal(restored.body.deletedAt, undefined);

  const secondRestore = await context.json(`/api/binders/${binder.id}/restore`, "POST", {});
  assert.equal(secondRestore.status, 404);

  const deletedAgain = await context.request(`/api/binders/${binder.id}`, { method: "DELETE" });
  assert.equal(deletedAgain.status, 200);
  const permanent = await context.request(`/api/binders/${binder.id}/permanent`, { method: "DELETE" });
  assert.equal(permanent.status, 200);
  assert.equal((await context.request("/api/state")).body.recentlyDeleted.length, 0);
}));

test("adds, deletes and restores pages while keeping numbering consistent", () => withContext(async (context) => {
  const binder = await createBinder(context);
  const added = await context.json(`/api/binders/${binder.id}/pages`, "POST", {});
  assert.equal(added.status, 201);
  assert.equal(added.body.pages.length, 2);
  assert.deepEqual(added.body.pages.map((page) => page.pageNumber), [1, 2]);

  const pageToDelete = added.body.pages[0];
  const removed = await context.request(`/api/binders/${binder.id}/pages/${pageToDelete.id}`, { method: "DELETE" });
  assert.equal(removed.status, 200);
  assert.deepEqual(removed.body.pages.map((page) => page.pageNumber), [1]);

  const restored = await context.json(`/api/binders/${binder.id}/pages/restore`, "POST", {
    page: pageToDelete,
    originalIndex: 0,
  });
  assert.equal(restored.status, 200);
  assert.equal(restored.body.pages[0].id, pageToDelete.id);
  assert.deepEqual(restored.body.pages.map((page) => page.pageNumber), [1, 2]);

  const lastPage = restored.body.pages[0];
  const deleteLast = await context.request(`/api/binders/${binder.id}/pages/${lastPage.id}`, { method: "DELETE" });
  const deleteOther = await context.request(`/api/binders/${binder.id}/pages/${restored.body.pages[1].id}`, { method: "DELETE" });
  assert.equal(deleteLast.status, 200);
  assert.equal(deleteOther.status, 200);
  const state = (await context.request("/api/state")).body;
  assert.equal(state.binders[0].pages.length, 1);
  assert.deepEqual(state.binders[0].pages[0].slots, {});
}));

test("stores string and layout-object slots and supports batch updates", () => withContext(async (context) => {
  const binder = await createBinder(context);
  const card = await createCard(context);
  const card2 = await createCard(context, "Charizard");
  const pageId = binder.pages[0].id;
  const page2 = (await context.json(`/api/binders/${binder.id}/pages`, "POST", {})).body.pages[1];

  const updated = await context.json(`/api/binders/${binder.id}/pages/${pageId}/slots`, "PUT", {
    slots: {
      0: card.id,
      1: { cardId: card2.id, spanC: 2, spanR: 1, scale: 1.2, offsetX: 10, offsetY: -5, rotate: 15 },
    },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.body.pages[0].slots["0"], card.id);
  assert.equal(updated.body.pages[0].slots["1"].spanC, 2);

  const batch = await context.json(`/api/binders/${binder.id}/pages/slots`, "PUT", {
    updates: [
      { pageId, slots: { 0: card.id } },
      { pageId: page2.id, slots: { 1: { cardId: card2.id, spanC: 1, spanR: 1 } } },
    ],
  });
  assert.equal(batch.status, 200);
  assert.equal(batch.body.pages[1].slots["1"].cardId, card2.id);
}));

test("rejects invalid slots, spans and unknown cards", () => withContext(async (context) => {
  const binder = await createBinder(context);
  const card = await createCard(context);
  const pageId = binder.pages[0].id;

  const badIndex = await context.json(`/api/binders/${binder.id}/pages/${pageId}/slots`, "PUT", {
    slots: { 9: card.id },
  });
  assert.equal(badIndex.status, 400);

  const badSpan = await context.json(`/api/binders/${binder.id}/pages/${pageId}/slots`, "PUT", {
    slots: { 2: { cardId: card.id, spanC: 2, spanR: 1 } },
  });
  assert.equal(badSpan.status, 400);

  const unknownCard = await context.json(`/api/binders/${binder.id}/pages/${pageId}/slots`, "PUT", {
    slots: { 0: "missing-card-id" },
  });
  assert.equal(unknownCard.status, 400);

  const badPage = await context.json(`/api/binders/${binder.id}/pages/restore`, "POST", {
    page: { id: "new-page", slots: { 0: { cardId: card.id, spanC: 5 } } },
  });
  assert.equal(badPage.status, 400);
}));
