import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { PNG_BASE64, createTestContext, pngBlob } from "./helpers.js";

async function withContext(run) {
  const context = await createTestContext();
  try {
    await run(context);
  } finally {
    await context.close();
  }
}

test("creates, renames and rejects duplicate folder names", () => withContext(async (context) => {
  const created = await context.json("/api/folders", "POST", { name: "  Vintage  " });
  assert.equal(created.status, 201);
  assert.equal(created.body.name, "Vintage");

  const duplicate = await context.json("/api/folders", "POST", { name: "vintage" });
  assert.equal(duplicate.status, 409);

  const renamed = await context.json(`/api/folders/${created.body.id}`, "PUT", { name: "Modern" });
  assert.equal(renamed.status, 200);
  assert.equal(renamed.body.name, "Modern");

  const caseOnlyRename = await context.json(`/api/folders/${created.body.id}`, "PUT", { name: "modern" });
  assert.equal(caseOnlyRename.status, 200);
}));

test("deleting a folder detaches cards without deleting them", () => withContext(async (context) => {
  const folder = (await context.json("/api/folders", "POST", { name: "Trade" })).body;
  const card = (
    await context.json("/api/library/paste", "POST", {
      imageBase64: `data:image/png;base64,${PNG_BASE64}`,
      name: "Folder card",
      folderId: folder.id,
    })
  ).body;

  const deleted = await context.request(`/api/folders/${folder.id}`, { method: "DELETE" });
  assert.equal(deleted.status, 200);
  const state = (await context.request("/api/state")).body;
  assert.equal(state.folders.length, 0);
  assert.equal(state.library.length, 1);
  assert.equal(state.library[0].folderId, null);
  assert.equal(state.library[0].id, card.id);

  const missing = await context.request(`/api/folders/${folder.id}`, { method: "DELETE" });
  assert.equal(missing.status, 404);
}));

test("rejects cards assigned to unknown folders and cleans up media", () => withContext(async (context) => {
  const before = fs.readdirSync(context.config.mediaDir);
  const response = await context.json("/api/library/paste", "POST", {
    imageBase64: `data:image/png;base64,${PNG_BASE64}`,
    name: "Invalid folder card",
    folderId: "missing-folder",
  });
  assert.equal(response.status, 400);
  assert.deepEqual(fs.readdirSync(context.config.mediaDir), before);

  const form = new FormData();
  form.append("image", pngBlob(), "card.png");
  form.append("folderId", "missing-folder");
  const upload = await context.request("/api/library/upload", { method: "POST", body: form });
  assert.equal(upload.status, 400);
  assert.deepEqual(fs.readdirSync(context.config.mediaDir), before);
}));
