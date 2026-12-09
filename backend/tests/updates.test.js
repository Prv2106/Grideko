import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { createTestContext } from "./helpers.js";
import { isNewer, macZipName } from "../src/services/updates.js";
import { bundlePath, canReplace, SWAP_SCRIPT } from "../../desktop/updater.js";

const RELEASE = "https://github.com/Prv2106/Grideko/releases/tag/v99.0.0";
const ZIP_URL = "https://github.com/Prv2106/Grideko/releases/download/v99.0.0/Grideko-arm64-mac.zip";
const ZIP = Buffer.from("PK fake zip");
const SHA = crypto.createHash("sha256").update(ZIP).digest("hex");

function release(asset = {}) {
  return {
    tag_name: "v99.0.0",
    html_url: RELEASE,
    assets: [{ name: "Grideko-arm64-mac.zip", browser_download_url: ZIP_URL, size: ZIP.length, digest: `sha256:${SHA}`, ...asset }],
  };
}

function fakeUpdater() {
  const calls = [];
  return { calls, stage: (zipPath) => calls.push(["stage", fs.readFileSync(zipPath)]), restart: () => calls.push(["restart"]) };
}

async function install({ asset, zip = ZIP, updater = fakeUpdater() } = {}) {
  const fetchImpl = async (url) => new Response(url === ZIP_URL ? zip : JSON.stringify(release(asset)));
  const context = await createTestContext({ fetchImpl, updater, arch: "arm64" });
  try {
    const result = await context.request("/api/updates/install", { method: "POST" });
    await new Promise((resolve) => setImmediate(resolve));
    return { result, updater };
  } finally {
    await context.close();
  }
}

async function check(answer) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    if (answer instanceof Error) throw answer;
    return new Response(JSON.stringify(answer.body), { status: answer.status ?? 200 });
  };
  const context = await createTestContext({ fetchImpl });
  try {
    return { calls, result: await context.request("/api/updates"), current: context.config.appVersion };
  } finally {
    await context.close();
  }
}

test("compares versions part by part", () => {
  assert.equal(isNewer("3.0.10", "3.0.9"), true);
  assert.equal(isNewer("v4.0.0", "3.9.9"), true);
  assert.equal(isNewer("3.0.1", "3.0.1"), false);
  assert.equal(isNewer("2.9.9", "3.0.0"), false);
});

test("reports a newer release with its page", async () => {
  const url = "https://github.com/Prv2106/Grideko/releases/tag/v99.0.0";
  const { calls, result, current } = await check({ body: { tag_name: "v99.0.0", html_url: url, assets: [] } });
  assert.equal(result.status, 200);
  assert.deepEqual(result.body, { current, latest: "99.0.0", newer: true, url, installable: false });
  assert.equal(calls[0].url, "https://api.github.com/repos/Prv2106/Grideko/releases/latest");
  assert.match(calls[0].options.headers["User-Agent"], /^Grideko\//);
});

test("an older or equal release is not an update", async () => {
  const { result } = await check({ body: { tag_name: "v0.0.1", html_url: "https://github.com/Prv2106/Grideko/releases/tag/v0.0.1", assets: [] } });
  assert.equal(result.body.newer, false);
});

test("GitHub failures and odd payloads answer 502", async () => {
  for (const answer of [
    new Error("offline"),
    { status: 404, body: {} },
    { body: { tag_name: "nightly", html_url: "https://github.com/x" } },
    { body: { tag_name: "v9.0.0", html_url: "https://evil.example/x", assets: [] } },
    { body: { tag_name: "v9.0.0", html_url: RELEASE } },
  ]) {
    const { result } = await check(answer);
    assert.equal(result.status, 502, JSON.stringify(result.body));
  }
});

test("macOS install script parses and asks for the DMG names electron-builder produces", () => {
  execFileSync("bash", ["-n", "scripts/install-mac.sh"]);
  const script = fs.readFileSync("scripts/install-mac.sh", "utf8");
  const { build } = JSON.parse(fs.readFileSync("package.json", "utf8"));
  assert.equal(build.dmg.artifactName, "${productName}-${arch}.${ext}");
  assert.match(script, /releases\/latest\/download\/Grideko-\$\{arch\}\.dmg/);
});

test("downloads the Mac zip, checks its SHA-256, stages it, then restarts", async () => {
  const { result, updater } = await install();
  assert.equal(result.status, 202);
  assert.deepEqual(updater.calls, [["stage", ZIP], ["restart"]]);
});

test("a copy that cannot replace itself is not offered the update", async () => {
  const fetchImpl = async () => new Response(JSON.stringify(release()));
  const context = await createTestContext({ fetchImpl, arch: "arm64" });
  try {
    assert.equal((await context.request("/api/updates")).body.installable, false);
    assert.equal((await context.request("/api/updates/install", { method: "POST" })).status, 409);
  } finally {
    await context.close();
  }
  const withUpdater = await createTestContext({ fetchImpl, arch: "arm64", updater: fakeUpdater() });
  try {
    assert.equal((await withUpdater.request("/api/updates")).body.installable, true);
  } finally {
    await withUpdater.close();
  }
});

test("a tampered, unverifiable or foreign update is never staged", async () => {
  for (const options of [
    { zip: Buffer.from("tampered") },
    { asset: { digest: null } },
    { asset: { browser_download_url: "https://evil.example/Grideko-arm64-mac.zip" } },
    { asset: { size: 0 } },
  ]) {
    const { result, updater } = await install(options);
    assert.equal(result.status, 502, JSON.stringify(options));
    assert.deepEqual(updater.calls, []);
  }
  const { result } = await install({ asset: { name: "Grideko-x64-mac.zip" } });
  assert.equal(result.status, 409, "no zip for this Mac");
});

test("electron-builder names the Mac zip the way the updater asks for it", () => {
  const { build } = JSON.parse(fs.readFileSync("package.json", "utf8"));
  assert.ok(build.mac.target.includes("zip"));
  assert.equal(build.mac.artifactName.replace("${productName}", "Grideko").replace("${arch}", "arm64").replace("${ext}", "zip"), macZipName("arm64"));
});

test("desktop updater only replaces a real, writable app bundle", () => {
  assert.equal(bundlePath("/Applications/Grideko.app/Contents/MacOS/Grideko"), "/Applications/Grideko.app");
  assert.throws(() => bundlePath("/usr/local/bin/electron"), /Not inside an app bundle/);
  const writable = () => {};
  const readOnly = () => { throw new Error("EACCES"); };
  assert.equal(canReplace("/Applications/Grideko.app", writable), true);
  assert.equal(canReplace("/Applications/Grideko.app", readOnly), false);
  assert.equal(canReplace("/Volumes/Grideko/Grideko.app", writable), false);
  assert.equal(canReplace("/private/var/folders/x/AppTranslocation/ABC/d/Grideko.app", writable), false);
});

test("swap script keeps the old app when the copy fails, and relaunches", { skip: process.platform === "win32" && "POSIX shell script" }, () => {
  const root = fs.mkdtempSync(path.join(process.env.TMPDIR ?? "/tmp", "swap-"));
  const bundle = path.join(root, "Grideko.app");
  fs.mkdirSync(bundle);
  fs.writeFileSync(path.join(bundle, "old"), "1");
  const bin = path.join(root, "bin");
  fs.mkdirSync(bin);
  // Stub ditto (fails) and open (records): the old bundle must come back untouched.
  fs.writeFileSync(path.join(bin, "ditto"), "#!/bin/sh\nexit 1\n", { mode: 0o755 });
  fs.writeFileSync(path.join(bin, "open"), `#!/bin/sh\necho "$1" > "${root}/opened"\n`, { mode: 0o755 });
  const staged = path.join(root, "staged", "Grideko.app");
  fs.mkdirSync(staged, { recursive: true });
  execFileSync("/bin/sh", ["-c", SWAP_SCRIPT, "swap", "999999", staged, bundle], { env: { PATH: `${bin}:/bin:/usr/bin` } });
  assert.equal(fs.readFileSync(path.join(bundle, "old"), "utf8"), "1");
  assert.equal(fs.existsSync(`${bundle}.old`), false);
  assert.equal(fs.readFileSync(path.join(root, "opened"), "utf8").trim(), bundle);
  fs.rmSync(root, { recursive: true, force: true });
});

test("swap script replaces the app with the staged one", { skip: process.platform !== "darwin" && "uses macOS ditto" }, () => {
  const root = fs.mkdtempSync(path.join(process.env.TMPDIR ?? "/tmp", "swap-"));
  const bundle = path.join(root, "Grideko.app");
  fs.mkdirSync(bundle);
  fs.writeFileSync(path.join(bundle, "old"), "1");
  const bin = path.join(root, "bin");
  fs.mkdirSync(bin);
  fs.writeFileSync(path.join(bin, "open"), "#!/bin/sh\n", { mode: 0o755 });
  const staged = path.join(root, "staged", "Grideko.app");
  fs.mkdirSync(staged, { recursive: true });
  fs.writeFileSync(path.join(staged, "new"), "2");
  execFileSync("/bin/sh", ["-c", SWAP_SCRIPT, "swap", "999999", staged, bundle], { env: { PATH: `${bin}:/bin:/usr/bin` } });
  assert.deepEqual(fs.readdirSync(bundle), ["new"]);
  assert.equal(fs.existsSync(`${bundle}.old`), false);
  assert.equal(fs.existsSync(path.join(root, "staged")), false);
  fs.rmSync(root, { recursive: true, force: true });
});
