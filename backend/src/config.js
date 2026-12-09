import { fileURLToPath } from "node:url";
import os from "node:os";
import path from "node:path";
import fs from "node:fs";

const backendRoot = path.dirname(path.dirname(fileURLToPath(import.meta.url)));

/** Per-user data directory used by the desktop app. */
export function defaultDataDir() {
  const home = os.homedir();
  if (process.platform === "win32") {
    return path.join(process.env.APPDATA || path.join(home, "AppData", "Roaming"), "Grideko");
  }
  if (process.platform === "darwin") {
    return path.join(home, "Library", "Application Support", "Grideko");
  }
  return path.join(home, ".config", "grideko");
}

/**
 * Builds the immutable runtime configuration shared by every service.
 * Tests override paths through the `overrides` argument.
 */
export function createConfig(overrides = {}) {
  const dataDir = path.resolve(
    overrides.dataDir ??
      process.env.DATA_DIR ??
      path.join(backendRoot, "..", "data")
  );
  const port = Number(overrides.port ?? process.env.PORT ?? 3001);

  return {
    backendRoot,
    dataDir,
    mediaDir: path.join(dataDir, "media"),
    dbFile: path.join(dataDir, "binders.json"),
    undoFile: path.join(dataDir, "binders.json.undo"),
    translationsFile: path.join(dataDir, "pokemon-names-v2.json"),
    frontendDir: path.join(backendRoot, "..", "frontend", "dist"),
    port,
    // Injected by the desktop shell (Electron nativeImage); null in the headless dev server.
    thumbnailer: overrides.thumbnailer ?? null,
    // Injected by the desktop shell: decodes any image and re-encodes it as a fresh JPEG; null without Electron.
    imageShrinker: overrides.imageShrinker ?? null,
    appVersion: JSON.parse(fs.readFileSync(path.join(backendRoot, "..", "package.json"), "utf8")).version,
    // The feedback relay (relay/): the only place that knows the developer's address.
    feedbackUrl: overrides.feedbackUrl ?? "https://grideko-feedback.grideko-feedback-7k2.workers.dev/feedback",
    // Update check (ADR 0012): latest published release, asked only while the setting is on.
    releasesUrl: "https://api.github.com/repos/Prv2106/Grideko/releases/latest",
    arch: overrides.arch ?? process.arch,
    // Injected by the desktop shell only in a packaged Mac app that can replace itself (ADR 0013).
    updater: overrides.updater ?? null,
    maxImageBytes: 10 * 1024 * 1024,
    maxJsonBytes: 25 * 1024 * 1024,
    maxBackupBytes: 300 * 1024 * 1024,
  };
}
