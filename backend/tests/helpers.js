import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createConfig } from "../src/config.js";
import { createStore } from "../src/db.js";
import { createApp } from "../src/app.js";

export const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAFgwJ/l8+X9QAAAABJRU5ErkJggg==";

export function pngBlob() {
  return new Blob([Buffer.from(PNG_BASE64, "base64")], { type: "image/png" });
}

export async function createTestContext({ fetchImpl, thumbnailer, imageShrinker, feedbackUrl, updater, arch } = {}) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "tcg-binder-test-"));
  const config = createConfig({ dataDir, port: 0, thumbnailer, imageShrinker, feedbackUrl, updater, arch });
  fs.mkdirSync(config.mediaDir, { recursive: true });
  const store = createStore(config.dbFile);
  const app = createApp({ store, config, fetchImpl });
  const server = await new Promise((resolve) => {
    const instance = app.listen(0, "127.0.0.1", () => resolve(instance));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;

  async function request(endpoint, { method = "GET", body, headers } = {}) {
    const response = await fetch(`${baseUrl}${endpoint}`, { method, body, headers });
    const text = await response.text();
    let json = null;
    if (text) {
      try {
        json = JSON.parse(text);
      } catch {
        json = null;
      }
    }
    return { response, status: response.status, body: json, text };
  }

  async function json(endpoint, method, payload) {
    return request(endpoint, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
  }

  async function close() {
    await new Promise((resolve) => server.close(resolve));
    fs.rmSync(dataDir, { recursive: true, force: true });
  }

  return { dataDir, config, store, server, baseUrl, request, json, close };
}

export async function createBinder(context, name = "Test Binder") {
  const result = await context.json("/api/binders", "POST", { name, rows: 3, cols: 3 });
  if (result.status !== 201) throw new Error(`Binder creation failed: ${result.text}`);
  return result.body;
}

export async function createCard(context, name = "Pikachu") {
  const result = await context.json("/api/library/paste", "POST", {
    imageBase64: `data:image/png;base64,${PNG_BASE64}`,
    name,
  });
  if (result.status !== 201) throw new Error(`Card creation failed: ${result.text}`);
  return result.body;
}
