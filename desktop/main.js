import { app, BrowserWindow, nativeImage, session, shell, nativeTheme } from "electron";
import fs from "node:fs";
import path from "node:path";
import { createConfig, defaultDataDir } from "../backend/src/config.js";
import { startServer } from "../backend/src/start.js";
import { isAppUrl, isHttpUrl } from "./navigation.js";
import { createMacUpdater } from "./updater.js";

const dataDir = defaultDataDir();
// Chromium profile files stay in their own subfolder, apart from the collection.
app.setPath("userData", path.join(dataDir, "electron"));

// v2 builds stored the collection under the old product name: move it once.
function migrateLegacyDataDir() {
  const legacy = path.join(path.dirname(dataDir), process.platform === "linux" ? "tcg-binder-craft" : "TCG-Binder-Craft");
  if (fs.existsSync(path.join(dataDir, "binders.json")) || !fs.existsSync(legacy)) return;
  fs.mkdirSync(dataDir, { recursive: true });
  for (const entry of fs.readdirSync(legacy)) fs.renameSync(path.join(legacy, entry), path.join(dataDir, entry));
  fs.rmdirSync(legacy);
}

// Remote card images are allowed for search previews; scripts and connections stay local.
const CONTENT_SECURITY_POLICY =
  "default-src 'self'; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline'; connect-src 'self'; object-src 'none'";

// Grid and pocket previews: originals can be 2000×2800 px and 10+ MB each.
function thumbnailer(buffer) {
  const image = nativeImage.createFromBuffer(buffer);
  if (image.isEmpty()) return null; // format not decodable by this platform: original is served
  return image.resize({ width: 400, quality: "good" }).toJPEG(82);
}

// Feedback screenshots: decoding and re-encoding keeps only the pixels (no metadata, nothing appended).
function imageShrinker(buffer) {
  const image = nativeImage.createFromBuffer(buffer);
  if (image.isEmpty()) return null;
  const { width, height } = image.getSize();
  const scale = Math.min(1, 1920 / Math.max(width, height));
  return image.resize({ width: Math.round(width * scale), height: Math.round(height * scale), quality: "good" }).toJPEG(85);
}

async function createWindow() {
  migrateLegacyDataDir();
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({ responseHeaders: { ...details.responseHeaders, "Content-Security-Policy": [CONTENT_SECURITY_POLICY] } });
  });
  // Port 0: the OS picks a free loopback port, so a busy 3001 never blocks startup.
  // Self-update only for a packaged Mac app in a writable place; elsewhere the UI links the release page.
  const updater = app.isPackaged && process.platform === "darwin"
    ? createMacUpdater({ exePath: app.getPath("exe"), quit: () => app.quit() })
    : null;
  const { url } = await startServer(createConfig({ dataDir, port: 0, thumbnailer, imageShrinker, updater }));

  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 640,
    // Matches --bg-app so the first frame never flashes the wrong theme.
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#17130f" : "#f3efe8",
    title: "Grideko",
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });

  // Card links open in the system browser; the app window never leaves the local UI.
  window.webContents.setWindowOpenHandler(({ url: target }) => {
    if (isHttpUrl(target)) shell.openExternal(target);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, target) => {
    if (isAppUrl(target, url)) return;
    event.preventDefault();
    if (isHttpUrl(target)) shell.openExternal(target);
  });

  await window.loadURL(url);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    const [window] = BrowserWindow.getAllWindows();
    if (!window) return;
    if (window.isMinimized()) window.restore();
    window.focus();
  });
  app.whenReady().then(createWindow);
  app.on("window-all-closed", () => app.quit());
}
