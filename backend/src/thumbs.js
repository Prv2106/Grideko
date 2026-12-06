import express from "express";
import fs from "node:fs";
import path from "node:path";
import { HttpError, assertRequest, wrap } from "./http.js";
import { writeBuffer } from "./media.js";

const IMAGE_FILE = /^[\w.-]+\.(png|jpe?g|webp|gif)$/i;
const CACHE = { maxAge: "1y", immutable: true };

/**
 * Small grid/pocket previews of /media images, generated on first request and
 * cached in media/thumbs. Media filenames are unique per upload, so cached
 * thumbnails never go stale. `config.thumbnailer(buffer)` returns a JPEG buffer,
 * or null for formats it cannot decode; without a thumbnailer (headless dev
 * server, no Electron) and for those formats the original is served.
 */
export function createThumbsRouter(config) {
  const router = express.Router();
  const thumbsDir = path.join(config.mediaDir, "thumbs");

  router.get("/thumbs/:file", wrap(async (req, res) => {
    const file = req.params.file;
    assertRequest(IMAGE_FILE.test(file) && path.basename(file) === file, "Invalid image name");
    const source = path.join(config.mediaDir, file);
    if (!fs.existsSync(source)) throw new HttpError(404, "Image not found");
    if (!config.thumbnailer) return res.sendFile(source, CACHE);

    const name = `${file}.jpg`;
    const target = path.join(thumbsDir, name);
    if (!fs.existsSync(target)) {
      const thumbnail = await config.thumbnailer(fs.readFileSync(source));
      if (!thumbnail) return res.sendFile(source, CACHE);
      fs.mkdirSync(thumbsDir, { recursive: true });
      writeBuffer(thumbsDir, name, thumbnail);
    }
    res.sendFile(target, CACHE);
  }));

  return router;
}
