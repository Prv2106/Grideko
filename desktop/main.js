import { app, BrowserWindow, session, shell } from "electron";
import fs from "node:fs";
import path from "node:path";
import { createConfig, defaultDataDir } from "../backend/src/config.js";
import { startServer } from "../backend/src/start.js";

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

function isHttpUrl(url) {
  return /^https?:\/\//i.test(url);
}

async function createWindow() {
  migrateLegacyDataDir();
  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    callback({ responseHeaders: { ...details.responseHeaders, "Content-Security-Policy": [CONTENT_SECURITY_POLICY] } });
  });
  // Port 0: the OS picks a free loopback port, so a busy 3001 never blocks startup.
  const { url } = await startServer(createConfig({ dataDir, port: 0 }));

  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1000,
    minHeight: 640,
    backgroundColor: "#0f0f11",
    title: "Grideko",
    webPreferences: { contextIsolation: true, sandbox: true, nodeIntegration: false },
  });

  // Card links open in the system browser; the app window never leaves the local UI.
  window.webContents.setWindowOpenHandler(({ url: target }) => {
    if (isHttpUrl(target)) shell.openExternal(target);
    return { action: "deny" };
  });
  window.webContents.on("will-navigate", (event, target) => {
    if (target.startsWith(url)) return;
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
