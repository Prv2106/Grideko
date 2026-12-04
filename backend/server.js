import { createConfig } from "./src/config.js";
import { startServer } from "./src/start.js";

// Headless entry point for development; the desktop app calls startServer directly.
const config = createConfig();
const { url } = await startServer(config);
console.log(`Grideko API running at ${url} (data: ${config.dataDir})`);
