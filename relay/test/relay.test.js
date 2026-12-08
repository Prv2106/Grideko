import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import AdmZip from "adm-zip";
import worker, { LIMITS, defang, emailText, zip } from "../src/index.js";

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 0xff, 0xd9]);
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

function env(overrides = {}) {
  return {
    RESEND_API_KEY: "re_test",
    FEEDBACK_TO: "me@example.com",
    FEEDBACK_FROM: "Grideko Feedback <onboarding@resend.dev>",
    FEEDBACK_LIMITER: { limit: async () => ({ success: true }) },
    ...overrides,
  };
}

function report({ text = "La tasca non si apre.", images = [JPEG], os = "macOS", language = "it", replyTo, version = "3.0.1" } = {}) {
  const form = new FormData();
  form.set("text", text);
  form.set("os", os);
  form.set("language", language);
  if (replyTo !== undefined) form.set("replyTo", replyTo);
  for (const [index, bytes] of images.entries()) form.append("images", new Blob([bytes], { type: "image/jpeg" }), `shot-${index}.jpg`);
  const headers = version === null ? {} : { "X-Grideko-Version": version };
  return new Request("https://relay.example/feedback", { method: "POST", body: form, headers });
}

// Captures the call to Resend and answers it.
function mockResend(status = 200) {
  const calls = [];
  globalThis.fetch = async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) });
    return new Response(JSON.stringify({ id: "email-1" }), { status });
  };
  return calls;
}

test("emails a valid report with the screenshots zipped and a fixed format", async () => {
  const calls = mockResend();
  const response = await worker.fetch(report({ images: [JPEG, JPEG], replyTo: "tester@example.com" }), env());
  assert.equal(response.status, 201);
  const { id } = await response.json();

  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://api.resend.com/emails");
  assert.equal(calls[0].options.headers.Authorization, "Bearer re_test");
  const email = calls[0].body;
  assert.deepEqual(email.to, ["me@example.com"]);
  assert.equal(email.subject, "Grideko – feedback v3.0.1 (macOS)");
  assert.equal(email.reply_to, "tester@example.com");
  assert.match(email.text, /^Grideko: segnalazione da un tester\n/);
  assert.match(email.text, new RegExp(`ID: ${id}`));
  assert.match(email.text, /Messaggio:\nLa tasca non si apre\.$/);
  assert.equal(email.html, undefined, "never HTML");

  const [attachment] = email.attachments;
  assert.equal(attachment.filename, `feedback-${id}.zip`);
  const entries = new AdmZip(Buffer.from(attachment.content, "base64")).getEntries();
  assert.deepEqual(entries.map((entry) => entry.entryName), ["feedback.txt", "screenshot-01.jpg", "screenshot-02.jpg"]);
  assert.deepEqual([...entries[1].getData()], [...JPEG]);
  assert.equal(entries[0].getData().toString("utf8"), email.text);
});

test("accepts a report without screenshots or reply address", async () => {
  const calls = mockResend();
  const response = await worker.fetch(report({ images: [] }), env());
  assert.equal(response.status, 201);
  assert.equal(calls[0].body.reply_to, undefined);
});

test("rejects reports that break the rules, before anything is sent", async () => {
  const calls = mockResend();
  const tooMany = Array.from({ length: LIMITS.images + 1 }, () => JPEG);
  const cases = [
    [report({ version: null }), 400],
    [report({ version: "<script>" }), 400],
    [report({ text: "   " }), 400],
    [report({ text: "x".repeat(LIMITS.text + 1) }), 400],
    [report({ os: "Amiga" }), 400],
    [report({ language: "fr" }), 400],
    [report({ replyTo: "not an email" }), 400],
    [report({ images: tooMany }), 400],
    [report({ images: [new Uint8Array([0x89, 0x50, 0x4e, 0x47])] }), 400],
    // A JPEG with something appended after its end marker.
    [report({ images: [new Uint8Array([...JPEG, 0x50, 0x4b, 0x03, 0x04])] }), 400],
    [report({ images: [new Uint8Array(LIMITS.imageBytes + 1).fill(0xff)] }), 413],
  ];
  for (const [request, status] of cases) {
    const response = await worker.fetch(request, env());
    assert.equal(response.status, status, (await response.json()).error);
  }
  assert.equal(calls.length, 0);
});

test("answers 404 and 405 outside POST /feedback", async () => {
  mockResend();
  assert.equal((await worker.fetch(new Request("https://relay.example/"), env())).status, 404);
  assert.equal((await worker.fetch(new Request("https://relay.example/feedback"), env())).status, 405);
});

test("limits how often one address can send", async () => {
  const calls = mockResend();
  const keys = [];
  const limiter = { limit: async ({ key }) => { keys.push(key); return { success: false }; } };
  const request = report();
  request.headers.set("CF-Connecting-IP", "203.0.113.7");
  const response = await worker.fetch(request, env({ FEEDBACK_LIMITER: limiter }));
  assert.equal(response.status, 429);
  assert.deepEqual(keys, ["203.0.113.7"]);
  assert.equal(calls.length, 0);
});

test("reports an email service failure as 502 and a missing secret as 500", async () => {
  mockResend(500);
  assert.equal((await worker.fetch(report(), env())).status, 502);
  const misconfigured = await worker.fetch(report(), env({ RESEND_API_KEY: undefined }));
  assert.equal(misconfigured.status, 500);
});

test("keeps the tester's text plain", () => {
  const text = emailText({ version: "3.0.1", os: "Windows", language: "en", replyTo: "", text: "riga\u0007 uno\nriga due", images: [] }, "abc", new Date(0));
  assert.match(text, /Risposta a: non indicato/);
  assert.match(text, /Screenshot: 0 \(in feedback-abc\.zip\)/);
});

test("zip writes an archive standard tools can read", () => {
  const archive = zip([{ name: "a.txt", data: new TextEncoder().encode("ciao") }]);
  const [entry] = new AdmZip(Buffer.from(archive)).getEntries();
  assert.equal(entry.entryName, "a.txt");
  assert.equal(entry.getData().toString(), "ciao");
});

test("disarms links and addresses in the tester's text", async () => {
  assert.equal(defang("vedi https://evil.example/x.exe"), "vedi hxxps[:]//evil[.]example/x[.]exe");
  assert.equal(defang("scrivi a a@b.com o www.sito.it, JavaScript:alert(1)"), "scrivi a a[at]b[.]com o www[.]sito[.]it, JavaScripx:alert(1)");
  assert.equal(defang("versione 3.0.1, pagina 2"), "versione 3.0.1, pagina 2");
  const calls = mockResend();
  await worker.fetch(report({ text: "link: http://phish.example" }), env());
  assert.match(calls[0].body.text, /link: hxxp\[:\]\/\/phish\[\.\]example$/);
});
