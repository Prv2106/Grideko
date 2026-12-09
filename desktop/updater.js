import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/** The .app bundle around the running executable (…/Grideko.app/Contents/MacOS/Grideko). */
export function bundlePath(exePath) {
  // macOS-only paths: posix, so the logic is testable on any OS.
  const bundle = path.posix.resolve(exePath, "..", "..", "..");
  if (!bundle.endsWith(".app")) throw new Error(`Not inside an app bundle: ${exePath}`);
  return bundle;
}

/**
 * The bundle can be swapped only from a writable, real location: not from a mounted DMG
 * and not from App Translocation (an unmoved, quarantined download runs from a read-only copy).
 */
export function canReplace(bundle, access = fs.accessSync) {
  if (bundle.startsWith("/Volumes/") || bundle.includes("/AppTranslocation/")) return false;
  try {
    access(path.posix.dirname(bundle), fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

// Runs after the app quits: keeps the old bundle until the new one is fully copied, then relaunches.
export const SWAP_SCRIPT = `
while kill -0 "$1" 2>/dev/null; do sleep 0.2; done
mv "$3" "$3.old" || exit 1
if ditto "$2" "$3"; then rm -rf "$3.old"; else rm -rf "$3"; mv "$3.old" "$3"; fi
rm -rf "$(dirname "$2")"
open "$3"
`;

/**
 * macOS self-update for the ad-hoc signed app (ADR 0013). `stage(zipPath)` unpacks the verified
 * zip next to it and checks it holds the app; `restart()` swaps the bundle once `quit` has closed the app.
 */
export function createMacUpdater({ exePath, quit }) {
  const bundle = bundlePath(exePath);
  if (!canReplace(bundle)) return null;
  let fresh = null;
  return {
    stage(zipPath) {
      const staging = path.join(path.dirname(zipPath), "staged");
      fs.rmSync(staging, { recursive: true, force: true });
      execFileSync("ditto", ["-x", "-k", zipPath, staging]);
      fs.rmSync(zipPath);
      const app = path.join(staging, path.basename(bundle));
      if (!fs.existsSync(path.join(app, "Contents", "MacOS"))) throw new Error(`Update archive has no ${path.basename(bundle)}`);
      fresh = app;
    },
    restart() {
      if (fresh === null) throw new Error("restart() before stage()");
      spawn("/bin/sh", ["-c", SWAP_SCRIPT, "swap", String(process.pid), fresh, bundle], { detached: true, stdio: "ignore" }).unref();
      quit();
    },
  };
}
