import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import AdmZip from "adm-zip";
import { isAppUrl } from "../../desktop/navigation.js";
import { PNG_BASE64, createTestContext, pngBlob } from "./helpers.js";

async function withContext(run) {
  const context = await createTestContext();
  try {
    await run(context);
  } finally {
    await context.close();
  }
}

test("rejects cross-site writes but allows loopback origins", () => withContext(async (context) => {
  fs.writeFileSync(context.config.undoFile, JSON.stringify({ binders: [], library: [], recentlyDeleted: [], folders: [] }));
  await context.json("/api/binders", "POST", { name: "Mine", rows: 3, cols: 3 });

  // What a form or no-cors fetch from any website sends.
  for (const origin of ["https://evil.example", "null", "http://127.0.0.1.evil.example"]) {
    const undo = await context.request("/api/backup/undo", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "text/plain" },
      body: "x",
    });
    assert.equal(undo.status, 403, origin);
  }
  const form = new FormData();
  form.append("image", pngBlob(), "spam.png");
  const upload = await context.request("/api/library/upload", { method: "POST", headers: { Origin: "https://evil.example" }, body: form });
  assert.equal(upload.status, 403);

  const state = (await context.request("/api/state")).body;
  assert.equal(state.binders.length, 1);
  assert.equal(state.library.length, 0);

  // The packaged UI (127.0.0.1) and the Vite dev server (localhost:5173) keep working.
  for (const origin of [context.baseUrl, "http://localhost:5173"]) {
    const created = await context.request("/api/folders", {
      method: "POST",
      headers: { Origin: origin, "Content-Type": "application/json" },
      body: JSON.stringify({ name: `Folder ${origin}` }),
    });
    assert.equal(created.status, 201, origin);
  }
  // Cross-site reads stay allowed: browsers do not expose the response to the page.
  assert.equal((await context.request("/api/health", { headers: { Origin: "https://evil.example" } })).status, 200);
}));

async function importZip(context, library, media) {
  const zip = new AdmZip();
  zip.addFile("binders.json", Buffer.from(JSON.stringify({
    binders: [{ id: "b1", name: "B", pages: [{ id: "p1", slots: { 0: "c1" } }] }],
    library,
    recentlyDeleted: [],
    folders: [],
  })));
  for (const [name, data] of Object.entries(media)) zip.addFile(`media/${name}`, data);
  const form = new FormData();
  form.append("backup", new Blob([zip.toBuffer()], { type: "application/zip" }), "b.zip");
  const preview = await context.request("/api/backup/preview", { method: "POST", body: form });
  if (preview.status !== 200) return preview;
  return context.json("/api/backup/import", "POST", { importToken: preview.body.importToken });
}

test("backup import accepts only local image media", () => withContext(async (context) => {
  const html = Buffer.from("<script src='/media/x.js'></script>");
  const disguised = await importZip(context, [{ id: "c1", name: "C", imagePath: "/media/evil.html" }], { "evil.html": html });
  assert.equal(disguised.status, 400);
  const fakePng = await importZip(context, [{ id: "c1", name: "C", imagePath: "/media/fake.png" }], { "fake.png": html });
  assert.equal(fakePng.status, 400);
  const remote = await importZip(context, [{ id: "c1", name: "C", imagePath: "https://tracker.example/p.png" }], {});
  assert.equal(remote.status, 400);
  assert.equal(fs.existsSync(`${context.config.mediaDir}/evil.html`), false);
  assert.equal(fs.existsSync(`${context.config.mediaDir}/fake.png`), false);
  assert.equal((await context.request("/api/state")).body.library.length, 0);

  const valid = await importZip(context, [{ id: "c1", name: "C", imagePath: "/media/ok.png" }], { "ok.png": Buffer.from(PNG_BASE64, "base64") });
  assert.equal(valid.status, 200);
  assert.equal(fs.existsSync(`${context.config.mediaDir}/ok.png`), true);
}));

test("desktop navigation only stays in the app for the exact local origin", () => {
  const app = "http://127.0.0.1:51234";
  assert.equal(isAppUrl(`${app}/`, app), true);
  assert.equal(isAppUrl(`${app}/media/x.png`, app), true);
  assert.equal(isAppUrl("http://127.0.0.1:51234@evil.example/", app), false);
  assert.equal(isAppUrl("http://127.0.0.1:512345/", app), false);
  assert.equal(isAppUrl("http://127.0.0.1:5123/", app), false);
  assert.equal(isAppUrl("not a url", app), false);
});
