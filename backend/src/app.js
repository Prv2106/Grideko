import express from "express";
import fs from "node:fs";
import path from "node:path";
import { errorHandler } from "./http.js";
import { createThumbsRouter } from "./thumbs.js";
import { createBindersService } from "./services/binders.js";
import { createFoldersService } from "./services/folders.js";
import { createShelvesService } from "./services/shelves.js";
import { createLibraryService } from "./services/library.js";
import { createBackupService } from "./services/backup.js";
import { createSearchService } from "./services/search.js";
import { createPricesService } from "./services/prices.js";
import { createFeedbackService } from "./services/feedback.js";
import { createUpdatesService } from "./services/updates.js";

function isLoopbackOrigin(origin) {
  try {
    const { protocol, hostname } = new URL(origin);
    return protocol === "http:" && (hostname === "127.0.0.1" || hostname === "localhost");
  } catch {
    return false; // "null" and malformed origins
  }
}

/**
 * Composes the HTTP application from isolated service routers. The services
 * share only the state store and configuration, which keeps their boundaries
 * explicit and makes each one independently testable.
 */
export function createApp({ config, store, fetchImpl = fetch }) {
  const app = express();
  app.disable("x-powered-by");
  // Blocks DNS-rebinding: only loopback host names may talk to the local API.
  app.use((req, res, next) => {
    const host = req.hostname;
    if (host === "127.0.0.1" || host === "localhost") return next();
    res.status(403).json({ error: "Forbidden host" });
  });
  // Blocks cross-site writes (forms or no-cors fetch from any website): browsers always
  // send Origin on cross-origin POST/PUT/DELETE, and only loopback pages may mutate.
  app.use((req, res, next) => {
    if (req.method === "GET" || req.method === "HEAD" || req.headers.origin === undefined) return next();
    if (isLoopbackOrigin(req.headers.origin)) return next();
    res.status(403).json({ error: "Forbidden origin" });
  });
  app.use(express.json({ limit: config.maxJsonBytes }));
  app.use("/api", (_req, res, next) => {
    res.set("Cache-Control", "no-store");
    next();
  });
  app.use("/media", express.static(config.mediaDir, { maxAge: "1y", immutable: true }));
  app.use(createThumbsRouter(config));

  app.get("/api/health", (_req, res) => res.json({ ok: true }));
  app.get("/api/state", (_req, res) => res.json(store.read()));

  app.use("/api", createBindersService({ store }));
  app.use("/api", createFoldersService({ store }));
  app.use("/api", createShelvesService({ store }));
  app.use("/api", createLibraryService({ store, config, fetchImpl }));
  app.use("/api", createBackupService({ store, config }));
  app.use("/api", createSearchService({ config, fetchImpl }));
  app.use("/api", createPricesService({ store, fetchImpl }));
  app.use("/api", createFeedbackService({ config, fetchImpl }));
  app.use("/api", createUpdatesService({ config, fetchImpl }));

  app.use("/api", (_req, res) => res.status(404).json({ error: "API endpoint not found" }));

  if (fs.existsSync(config.frontendDir)) {
    app.use(express.static(config.frontendDir));
    app.get("*", (req, res, next) => {
      if (["/api", "/media", "/thumbs"].some((prefix) => req.path.startsWith(prefix))) return next();
      res.sendFile(path.join(config.frontendDir, "index.html"));
    });
  }

  app.use(errorHandler);
  return app;
}
