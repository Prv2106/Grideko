import assert from "node:assert/strict";
import test from "node:test";
import { createTestContext, pngBlob } from "./helpers.js";

const FRESH_JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 9, 0xff, 0xd9]);
const RELAY = "https://relay.example/feedback";

async function withContext(options, run) {
  const context = await createTestContext({ feedbackUrl: RELAY, imageShrinker: () => FRESH_JPEG, ...options });
  try {
    await run(context);
  } finally {
    await context.close();
  }
}

function report({ text = "La tasca non si apre", language = "it", replyTo, images = [pngBlob()] } = {}) {
  const form = new FormData();
  form.set("text", text);
  form.set("language", language);
  if (replyTo !== undefined) form.set("replyTo", replyTo);
  for (const image of images) form.append("images", image, "shot.png");
  return { method: "POST", body: form };
}

function relay(status = 201, calls = []) {
  return {
    calls,
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return new Response(JSON.stringify({ id: "abc123" }), { status });
    },
  };
}

test("forwards a report with every screenshot re-encoded, plus version and system", async () => {
  const { calls, fetchImpl } = relay();
  await withContext({ fetchImpl }, async (context) => {
    const response = await context.request("/api/feedback", report({ replyTo: "tester@example.com", images: [pngBlob(), pngBlob()] }));
    assert.equal(response.status, 201);
    assert.deepEqual(response.body, { id: "abc123" });
  });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, RELAY);
  assert.match(calls[0].options.headers["X-Grideko-Version"], /^\d+\.\d+\.\d+$/);
  const form = calls[0].options.body;
  assert.equal(form.get("text"), "La tasca non si apre");
  assert.equal(form.get("replyTo"), "tester@example.com");
  assert.ok(["macOS", "Windows", "Linux"].includes(form.get("os")));
  const images = form.getAll("images");
  assert.equal(images.length, 2);
  for (const image of images) {
    assert.equal(image.type, "image/jpeg");
    assert.deepEqual(Buffer.from(await image.arrayBuffer()), FRESH_JPEG, "only the re-encoded pixels leave the app");
  }
});

test("rejects bad reports before anything leaves the computer", async () => {
  const { calls, fetchImpl } = relay();
  await withContext({ fetchImpl }, async (context) => {
    const cases = [
      report({ text: "  " }),
      report({ text: "x".repeat(5001) }),
      report({ language: "fr" }),
      report({ replyTo: "not an email" }),
      report({ images: [new Blob(["MZ\x90\x00 not a picture"], { type: "image/png" })] }),
      report({ images: Array.from({ length: 16 }, () => pngBlob()) }),
    ];
    for (const options of cases) assert.equal((await context.request("/api/feedback", options)).status, 400);
  });
  await withContext({ fetchImpl, imageShrinker: () => null }, async (context) => {
    assert.equal((await context.request("/api/feedback", report())).status, 400, "undecodable image");
  });
  assert.equal(calls.length, 0);
});

test("needs the desktop app to re-encode screenshots", async () => {
  const { calls, fetchImpl } = relay();
  await withContext({ fetchImpl, imageShrinker: null }, async (context) => {
    assert.equal((await context.request("/api/feedback", report())).status, 503);
  });
  assert.equal(calls.length, 0);
});

test("maps relay failures: rate limit 429, anything else 502", async () => {
  await withContext(relay(429), async (context) => {
    assert.equal((await context.request("/api/feedback", report())).status, 429);
  });
  await withContext(relay(500), async (context) => {
    assert.equal((await context.request("/api/feedback", report())).status, 502);
  });
  await withContext({ fetchImpl: async () => { throw new Error("offline"); } }, async (context) => {
    const response = await context.request("/api/feedback", report());
    assert.equal(response.status, 502);
    assert.match(response.body.error, /offline/);
  });
});
