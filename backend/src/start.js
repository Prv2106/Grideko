import fs from "node:fs";
import { createApp } from "./app.js";
import { createStore } from "./db.js";

/**
 * Starts the API on loopback only: the local collection must never be
 * reachable from other machines on the network.
 */
export function startServer(config) {
  fs.mkdirSync(config.mediaDir, { recursive: true });
  const app = createApp({ store: createStore(config.dbFile), config });
  return new Promise((resolve, reject) => {
    const server = app.listen(config.port, "127.0.0.1", () => {
      resolve({ server, url: `http://127.0.0.1:${server.address().port}` });
    });
    server.on("error", reject);
  });
}
