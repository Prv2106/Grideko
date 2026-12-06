import assert from "node:assert/strict";
import test from "node:test";
import AdmZip from "adm-zip";
import { PNG_BASE64, createBinder, createCard, createTestContext } from "./helpers.js";

async function withContext(run) {
  const context = await createTestContext();
  try {
    await run(context);
  } finally {
    await context.close();
  }
}

function readZip(buffer) {
  return new AdmZip(buffer);
}

test("selective export contains only referenced cards and media", () => withContext(async (context) => {
  const binder = await createBinder(context);
  const referenced = await createCard(context, "Referenced");
  const orphan = await createCard(context, "Orphan");
  const page = binder.pages[0];
  await context.json(`/api/binders/${binder.id}/pages/${page.id}/slots`, "PUT", {
    slots: { 0: referenced.id },
  });

  const response = await fetch(`${context.baseUrl}/api/backup/export?binderIds=${binder.id}`);
  assert.equal(response.status, 200);
  const zip = readZip(Buffer.from(await response.arrayBuffer()));
  const db = JSON.parse(zip.getEntry("binders.json").getData().toString("utf8"));
  assert.equal(db.binders.length, 1);
  assert.equal(db.library.length, 1);
  assert.equal(db.library[0].id, referenced.id);
  assert.equal(db.library[0].name, "Referenced");
  assert.equal(db.library.some((card) => card.id === orphan.id), false);
  assert.equal(zip.getEntry(`media/${referenced.imagePath.split("/").pop()}`) !== null, true);

  const unknown = await fetch(`${context.baseUrl}/api/backup/export?binderIds=missing`);
  assert.equal(unknown.status, 404);
  const empty = await fetch(`${context.baseUrl}/api/backup/export?binderIds=`);
  assert.equal(empty.status, 400);
}));

test("previews and imports a backup, then undoes the import", () => withContext(async (context) => {
  const binder = await createBinder(context);
  const card = await createCard(context, "Backup card");
  const page = binder.pages[0];
  await context.json(`/api/binders/${binder.id}/pages/${page.id}/slots`, "PUT", {
    slots: { 0: { cardId: card.id, spanC: 1, spanR: 1, rotate: 0 } },
  });

  const exportResponse = await fetch(`${context.baseUrl}/api/backup/export`);
  const zipBuffer = Buffer.from(await exportResponse.arrayBuffer());

  const form = new FormData();
  form.append("backup", new Blob([zipBuffer], { type: "application/zip" }), "backup.zip");
  const preview = await context.request("/api/backup/preview", { method: "POST", body: form });
  assert.equal(preview.status, 200);
  assert.equal(preview.body.totalCards, 1);
  assert.equal(preview.body.binders.length, 1);
  assert.equal(preview.body.binders[0].cardsCount, 1);
  assert.equal(typeof preview.body.importToken, "string");

  const imported = await context.json("/api/backup/import", "POST", {
    importToken: preview.body.importToken,
    importType: "all",
  });
  assert.equal(imported.status, 200);
  assert.equal(imported.body.addedBindersCount, 1);
  assert.equal(imported.body.addedCardsCount, 1);

  const afterImport = (await context.request("/api/state")).body;
  assert.equal(afterImport.binders.length, 2);
  assert.equal(afterImport.library.length, 2);
  const importedBinder = afterImport.binders[1];
  const importedCardId = afterImport.library[1].id;
  assert.equal(importedBinder.pages[0].slots["0"].cardId, importedCardId);
  assert.notEqual(importedBinder.id, binder.id);

  const undo = await context.json("/api/backup/undo", "POST", {});
  assert.equal(undo.status, 200);
  const afterUndo = (await context.request("/api/state")).body;
  assert.equal(afterUndo.binders.length, 1);
  assert.equal(afterUndo.library.length, 1);

  const secondUndo = await context.json("/api/backup/undo", "POST", {});
  assert.equal(secondUndo.status, 400);

  const clear = await context.json("/api/backup/clear-undo", "POST", {});
  assert.equal(clear.status, 200);
}));

test("selective import maps folder ids and only imports requested binders", () => withContext(async (context) => {
  const binder = await createBinder(context, "First");
  const otherBinder = await createBinder(context, "Second");
  const folder = (await context.json("/api/folders", "POST", { name: "Imported folder" })).body;
  const card = await createCard(context, "Imported card");
  await context.json(`/api/library/${card.id}`, "PUT", { folderId: folder.id });
  await context.json(`/api/binders/${binder.id}/pages/${binder.pages[0].id}/slots`, "PUT", {
    slots: { 0: card.id },
  });

  const exportResponse = await fetch(`${context.baseUrl}/api/backup/export`);
  const zipBuffer = Buffer.from(await exportResponse.arrayBuffer());
  const form = new FormData();
  form.append("backup", new Blob([zipBuffer], { type: "application/zip" }), "backup.zip");
  const preview = await context.request("/api/backup/preview", { method: "POST", body: form });
  assert.equal(preview.status, 200);

  const imported = await context.json("/api/backup/import", "POST", {
    importToken: preview.body.importToken,
    importType: "selected",
    binderIds: [binder.id],
  });
  assert.equal(imported.status, 200);
  assert.equal(imported.body.addedBindersCount, 1);

  const state = (await context.request("/api/state")).body;
  assert.equal(state.binders.length, 3);
  const importedBinder = state.binders[2];
  assert.equal(importedBinder.name, "First");
  const importedCards = state.library.filter((item) => item.name === "Imported card");
  assert.equal(importedCards.length, 2);
  const importedCard = importedCards.find((item) => item.id !== card.id);
  assert.equal(importedBinder.pages[0].slots["0"], importedCard.id);
  assert.equal(importedCard.folderId, folder.id);
  assert.equal(state.folders.length, 1);
  assert.equal(otherBinder.name, "Second");
}));

test("backups carry shelves: selective export keeps used ones, import merges by name", () => withContext(async (context) => {
  const pokemon = (await context.json("/api/shelves", "POST", { name: "Pokémon" })).body;
  await context.json("/api/shelves", "POST", { name: "Unused" });
  const binder = (await context.json("/api/binders", "POST", { name: "Base", rows: 3, cols: 3, shelfId: pokemon.id })).body;

  const exportResponse = await fetch(`${context.baseUrl}/api/backup/export?binderIds=${binder.id}`);
  assert.equal(exportResponse.status, 200);
  const zipBuffer = Buffer.from(await exportResponse.arrayBuffer());
  async function importSelected() {
    const form = new FormData();
    form.append("backup", new Blob([zipBuffer], { type: "application/zip" }), "backup.zip");
    const preview = await context.request("/api/backup/preview", { method: "POST", body: form });
    assert.equal(preview.status, 200);
    return context.json("/api/backup/import", "POST", { importToken: preview.body.importToken, importType: "selected", binderIds: [binder.id] });
  }

  // Same name already present: the imported binder lands on the existing shelf.
  assert.equal((await importSelected()).status, 200);
  let state = (await context.request("/api/state")).body;
  assert.equal(state.shelves.length, 3);
  assert.equal(state.binders[1].shelfId, pokemon.id);

  // Renamed locally: the backup's shelf comes back as a new one.
  await context.json(`/api/shelves/${pokemon.id}`, "PUT", { name: "Carte" });
  assert.equal((await importSelected()).status, 200);
  state = (await context.request("/api/state")).body;
  const restored = state.shelves.find((shelf) => shelf.name === "Pokémon");
  assert.ok(restored);
  assert.equal(state.shelves.filter((shelf) => shelf.name === "Unused").length, 1, "unused shelves are not exported");
  assert.equal(state.binders[2].shelfId, restored.id);
}));

test("full backup preserves soft-deleted binders on import", () => withContext(async (context) => {
  const binder = await createBinder(context);
  const card = await createCard(context, "Deleted binder card");
  await context.json(`/api/binders/${binder.id}/pages/${binder.pages[0].id}/slots`, "PUT", {
    slots: { 0: card.id },
  });
  await context.request(`/api/binders/${binder.id}`, { method: "DELETE" });

  const exportResponse = await fetch(`${context.baseUrl}/api/backup/export`);
  const zipBuffer = Buffer.from(await exportResponse.arrayBuffer());
  const form = new FormData();
  form.append("backup", new Blob([zipBuffer], { type: "application/zip" }), "backup.zip");
  const preview = await context.request("/api/backup/preview", { method: "POST", body: form });
  assert.equal(preview.status, 200);

  const imported = await context.json("/api/backup/import", "POST", {
    importToken: preview.body.importToken,
    importType: "all",
  });
  assert.equal(imported.status, 200);
  const state = (await context.request("/api/state")).body;
  assert.equal(state.recentlyDeleted.length, 2);
  const importedDeleted = state.recentlyDeleted[1];
  const importedCard = state.library.find((item) => item.name === "Deleted binder card" && item.id !== card.id);
  assert.equal(importedDeleted.pages[0].slots["0"], importedCard.id);
}));

test("rejects invalid backups and missing media", () => withContext(async (context) => {
  const invalidForm = new FormData();
  invalidForm.append("backup", new Blob(["not a zip"], { type: "application/zip" }), "bad.zip");
  const invalid = await context.request("/api/backup/preview", { method: "POST", body: invalidForm });
  assert.equal(invalid.status, 400);

  const noToken = await context.json("/api/backup/import", "POST", { importType: "all" });
  assert.equal(noToken.status, 400);

  const brokenDb = {
    binders: [{
      id: "b1",
      name: "Broken",
      pages: [{ id: "p1", slots: { 0: "c1" } }],
    }],
    library: [{ id: "c1", name: "Card", imagePath: "/media/missing.png" }],
    recentlyDeleted: [],
    folders: [],
  };
  const zip = new AdmZip();
  zip.addFile("binders.json", Buffer.from(JSON.stringify(brokenDb)));
  const form = new FormData();
  form.append("backup", new Blob([zip.toBuffer()], { type: "application/zip" }), "broken.zip");
  const preview = await context.request("/api/backup/preview", { method: "POST", body: form });
  assert.equal(preview.status, 200);
  const imported = await context.json("/api/backup/import", "POST", {
    importToken: preview.body.importToken,
    importType: "all",
  });
  assert.equal(imported.status, 400);
  assert.equal((await context.request("/api/state")).body.binders.length, 0);
}));

test("rejects a preview token that is reused", () => withContext(async (context) => {
  const emptyDb = { binders: [], library: [], recentlyDeleted: [], folders: [] };
  const zip = new AdmZip();
  zip.addFile("binders.json", Buffer.from(JSON.stringify(emptyDb)));
  const form = new FormData();
  form.append("backup", new Blob([zip.toBuffer()], { type: "application/zip" }), "empty.zip");
  const preview = await context.request("/api/backup/preview", { method: "POST", body: form });
  assert.equal(preview.status, 200);
  const first = await context.json("/api/backup/import", "POST", { importToken: preview.body.importToken });
  assert.equal(first.status, 200);
  const second = await context.json("/api/backup/import", "POST", { importToken: preview.body.importToken });
  assert.equal(second.status, 400);
}));
