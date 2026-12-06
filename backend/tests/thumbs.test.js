import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { PNG_BASE64, createCard, createTestContext } from "./helpers.js";

const FAKE_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

async function withContext(options, run) {
  const context = await createTestContext(options);
  try {
    await run(context);
  } finally {
    await context.close();
  }
}

test("generates a thumbnail once, caches it and deletes it with the card", () => {
  let calls = 0;
  const thumbnailer = (buffer) => {
    calls += 1;
    assert.deepEqual(buffer, Buffer.from(PNG_BASE64, "base64"));
    return FAKE_JPEG;
  };
  return withContext({ thumbnailer }, async (context) => {
    const card = await createCard(context);
    const file = path.basename(card.imagePath);
    for (let i = 0; i < 2; i++) {
      const response = await fetch(`${context.baseUrl}/thumbs/${file}`);
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("content-type"), "image/jpeg");
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), FAKE_JPEG);
    }
    assert.equal(calls, 1);
    const cached = path.join(context.config.mediaDir, "thumbs", `${file}.jpg`);
    assert.equal(fs.existsSync(cached), true);

    await context.request(`/api/library/${card.id}`, { method: "DELETE" });
    assert.equal(fs.existsSync(cached), false);
  });
});

test("serves the original without a thumbnailer or for undecodable formats", async () => {
  for (const thumbnailer of [undefined, () => null]) {
    await withContext({ thumbnailer }, async (context) => {
      const card = await createCard(context);
      const response = await fetch(`${context.baseUrl}/thumbs/${path.basename(card.imagePath)}`);
      assert.equal(response.status, 200);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()), Buffer.from(PNG_BASE64, "base64"));
      assert.equal(fs.existsSync(path.join(context.config.mediaDir, "thumbs")), false);
    });
  }
});

test("rejects invalid or missing thumbnail names", () => withContext({ thumbnailer: () => FAKE_JPEG }, async (context) => {
  assert.equal((await context.request("/thumbs/missing.png")).status, 404);
  assert.equal((await context.request("/thumbs/binders.json")).status, 400);
  assert.equal((await context.request("/thumbs/..%2Fbinders.json")).status, 400);
}));
