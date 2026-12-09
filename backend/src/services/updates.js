import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import { HttpError, wrap } from "../http.js";
import { USER_AGENT } from "../providers.js";

const VERSION = /^v?(\d+)\.(\d+)\.(\d+)$/;
const DOWNLOAD_PREFIX = "https://github.com/Prv2106/Grideko/releases/download/";
const MAX_UPDATE_BYTES = 400 * 1024 * 1024;

function parseVersion(text) {
  const match = VERSION.exec(text);
  if (!match) throw new HttpError(502, `Release service answered an invalid version: ${text}`);
  return match.slice(1).map(Number);
}

/** True when version `a` is newer than `b` (both "x.y.z", optional leading "v"). */
export function isNewer(a, b) {
  const [left, right] = [parseVersion(a), parseVersion(b)];
  const index = left.findIndex((part, i) => part !== right[i]);
  return index !== -1 && left[index] > right[index];
}

/** The zip electron-builder publishes for this Mac (`build.mac.artifactName`). */
export function macZipName(arch) {
  return `Grideko-${arch}-mac.zip`;
}

async function gitHub(fetchImpl, url, accept) {
  let response;
  try {
    response = await fetchImpl(url, { headers: { "User-Agent": USER_AGENT, Accept: accept } });
  } catch (error) {
    throw new HttpError(502, `Release service unreachable: ${error.message}`);
  }
  if (!response.ok) throw new HttpError(502, `Release service answered ${response.status}`);
  return response;
}

/**
 * Update check and macOS self-update (ADR 0012, 0013). The UI calls these only while the
 * setting is on; `config.updater` exists only in a packaged Mac app that can replace itself.
 */
export function createUpdatesService({ config, fetchImpl }) {
  const router = express.Router();

  async function latestRelease() {
    const response = await gitHub(fetchImpl, config.releasesUrl, "application/vnd.github+json");
    const { tag_name: tag, html_url: url, assets } = await response.json();
    if (typeof tag !== "string" || typeof url !== "string" || !url.startsWith("https://github.com/") || !Array.isArray(assets)) {
      throw new HttpError(502, "Release service answered an unexpected payload");
    }
    const latest = tag.replace(/^v/, "");
    const zip = assets.find((asset) => asset.name === macZipName(config.arch));
    return { latest, url, newer: isNewer(latest, config.appVersion), zip };
  }

  router.get("/updates", wrap(async (_req, res) => {
    const { latest, url, newer, zip } = await latestRelease();
    res.json({ current: config.appVersion, latest, newer, url, installable: newer && config.updater !== null && zip !== undefined });
  }));

  router.post("/updates/install", wrap(async (_req, res) => {
    if (config.updater === null) throw new HttpError(409, "This copy of the app cannot update itself");
    const { newer, zip } = await latestRelease();
    if (!newer || zip === undefined) throw new HttpError(409, "No installable update");
    const digest = /^sha256:([0-9a-f]{64})$/.exec(zip.digest ?? "");
    if (!digest || typeof zip.browser_download_url !== "string" || !zip.browser_download_url.startsWith(DOWNLOAD_PREFIX)) {
      throw new HttpError(502, "Release asset has no download address or checksum");
    }
    if (!(zip.size > 0 && zip.size <= MAX_UPDATE_BYTES)) throw new HttpError(502, `Release asset has an unexpected size: ${zip.size}`);
    const response = await gitHub(fetchImpl, zip.browser_download_url, "application/octet-stream");
    const buffer = Buffer.from(await response.arrayBuffer());
    const actual = crypto.createHash("sha256").update(buffer).digest("hex");
    if (actual !== digest[1]) throw new HttpError(502, "Downloaded update does not match its checksum");
    const zipPath = path.join(config.dataDir, "update", zip.name);
    fs.rmSync(path.dirname(zipPath), { recursive: true, force: true });
    fs.mkdirSync(path.dirname(zipPath));
    fs.writeFileSync(zipPath, buffer);
    config.updater.stage(zipPath);
    // After the answer is out: the app quits and the new version replaces it and starts.
    res.on("finish", config.updater.restart);
    res.status(202).json({ ok: true });
  }));

  return router;
}
