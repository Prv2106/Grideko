import express from "express";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import AdmZip from "adm-zip";
import multer from "multer";
import { HttpError, assertRequest, wrap } from "../http.js";
import { normalizeState, serializeState, writeJsonAtomic } from "../db.js";
import { collectSlotCardIds } from "../validation.js";
import { assertImageBuffer, writeBuffer } from "../media.js";

const IMAGE_EXTENSIONS = new Set([".png", ".jpg", ".jpeg", ".webp", ".gif"]);

const MAX_ZIP_ENTRIES = 20000;
const MAX_UNCOMPRESSED_BYTES = 1024 * 1024 * 1024;
const PENDING_TTL_MS = 15 * 60 * 1000;
const MAX_PENDING_IMPORTS = 5;

function collectReferencedCardIds(binders) {
  const cardIds = new Set();
  for (const binder of binders) {
    for (const page of binder.pages ?? []) collectSlotCardIds(page.slots, cardIds);
  }
  return cardIds;
}

function collectReferencedFolderIds(cards) {
  return new Set(cards.map((card) => card.folderId).filter(Boolean));
}

function selectedProjection(state, binderIds) {
  const binders = state.binders.filter((binder) => binderIds.includes(binder.id));
  if (binders.length === 0) throw new HttpError(404, "No binders match the requested ids");
  const cardIds = collectReferencedCardIds(binders);
  const library = state.library.filter((card) => cardIds.has(card.id));
  const folderIds = collectReferencedFolderIds(library);
  const folders = state.folders.filter((folder) => folderIds.has(folder.id));
  const shelfIds = new Set(binders.map((binder) => binder.shelfId));
  const shelves = state.shelves.filter((shelf) => shelfIds.has(shelf.id));
  return { binders, library, folders, shelves, recentlyDeleted: [] };
}

function readBackup(buffer, maxBackupBytes) {
  if (buffer.length > maxBackupBytes) throw new HttpError(413, "Backup file is too large");
  let zip;
  try {
    zip = new AdmZip(buffer);
  } catch {
    throw new HttpError(400, "Uploaded file is not a valid ZIP archive");
  }
  const entries = zip.getEntries();
  if (entries.length > MAX_ZIP_ENTRIES) throw new HttpError(413, "Backup contains too many entries");
  const uncompressedBytes = entries.reduce((total, entry) => total + entry.header.size, 0);
  if (uncompressedBytes > MAX_UNCOMPRESSED_BYTES) {
    throw new HttpError(413, "Backup expands beyond the allowed size");
  }
  const dbEntry = entries.find((entry) => entry.entryName === "binders.json");
  if (!dbEntry) throw new HttpError(400, "Backup is missing binders.json");
  let db;
  try {
    db = normalizeState(JSON.parse(dbEntry.getData().toString("utf8")));
  } catch (error) {
    throw new HttpError(400, `Backup database is invalid: ${error.message}`);
  }
  return { zip, entries, db };
}

function assertBackupShape(db) {
  for (const binder of db.binders) {
    assertRequest(typeof binder.id === "string" && typeof binder.name === "string", "Backup contains an invalid binder");
    assertRequest(Array.isArray(binder.pages), `Binder "${binder.name}" has no pages array`);
    for (const page of binder.pages) {
      assertRequest(page && typeof page === "object" && page.slots && typeof page.slots === "object", "Backup contains an invalid page");
    }
  }
  for (const card of db.library) {
    assertRequest(typeof card.id === "string" && typeof card.name === "string", "Backup contains an invalid card");
    // Remote image paths would let a crafted backup make the app contact arbitrary hosts.
    assertRequest(
      typeof card.imagePath === "string" && card.imagePath.startsWith("/media/"),
      `Card "${card.name}" has an invalid image path`
    );
  }
  for (const folder of db.folders) {
    assertRequest(typeof folder.id === "string" && typeof folder.name === "string", "Backup contains an invalid folder");
  }
}

/**
 * Backup service. Preview keeps the uploaded ZIP in a short-lived in-memory
 * registry keyed by a token, avoiding the old fixed temp file race.
 */
export function createBackupService({ store, config }) {
  const router = express.Router();
  const pendingImports = new Map();
  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: config.maxBackupBytes },
  });

  function rememberImport(token, buffer) {
    for (const [key, entry] of pendingImports) {
      if (entry.expiresAt <= Date.now()) pendingImports.delete(key);
    }
    if (pendingImports.size >= MAX_PENDING_IMPORTS) {
      pendingImports.delete(pendingImports.keys().next().value);
    }
    pendingImports.set(token, { buffer, expiresAt: Date.now() + PENDING_TTL_MS });
  }

  function takeImport(token) {
    const entry = pendingImports.get(token);
    pendingImports.delete(token);
    if (!entry) throw new HttpError(400, "Backup preview is missing or expired; upload the file again");
    if (entry.expiresAt <= Date.now()) throw new HttpError(400, "Backup preview expired; upload the file again");
    return entry;
  }

  router.get("/backup/export", wrap((req, res) => {
    const state = store.read();
    let exportState = state;
    const binderIdsParameter = req.query.binderIds;
    if (binderIdsParameter !== undefined) {
      const requested = String(binderIdsParameter)
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean);
      assertRequest(requested.length > 0, "binderIds cannot be empty");
      exportState = selectedProjection(state, requested);
    }

    const zip = new AdmZip();
    zip.addFile("binders.json", Buffer.from(serializeState(exportState)));

    const mediaFiles = new Set();
    for (const card of exportState.library) {
      if (card.imagePath?.startsWith("/media/")) mediaFiles.add(path.basename(card.imagePath));
    }
    if (binderIdsParameter === undefined) {
      for (const file of fs.readdirSync(config.mediaDir)) {
        const filePath = path.join(config.mediaDir, file);
        if (fs.statSync(filePath).isFile()) mediaFiles.add(file);
      }
    }
    for (const filename of mediaFiles) {
      const filePath = path.join(config.mediaDir, filename);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        zip.addLocalFile(filePath, "media");
      }
    }

    const buffer = zip.toBuffer();
    const date = new Date().toISOString().replace(/[:.]/g, "-");
    res.set({
      "Content-Type": "application/zip",
      "Content-Disposition": `attachment; filename="tcg_binder_backup_${date}.zip"`,
      "Content-Length": buffer.length,
    });
    res.send(buffer);
  }));

  router.post("/backup/preview", upload.single("backup"), wrap((req, res) => {
    if (!req.file) throw new HttpError(400, "No backup file provided");
    const { db } = readBackup(req.file.buffer, config.maxBackupBytes);
    assertBackupShape(db);
    const token = randomUUID();
    rememberImport(token, req.file.buffer);
    const binders = db.binders.map((binder) => ({
      id: binder.id,
      name: binder.name,
      cardsCount: collectReferencedCardIds([binder]).size,
    }));
    res.json({ binders, totalCards: db.library.length, importToken: token });
  }));

  router.post("/backup/import", wrap((req, res) => {
    const token = req.body.importToken;
    assertRequest(typeof token === "string" && token.length > 0, "importToken is required");
    const pending = takeImport(token);
    const { zip, db: importedDb } = readBackup(pending.buffer, config.maxBackupBytes);
    assertBackupShape(importedDb);

    const importType = req.body.importType ?? "all";
    assertRequest(["all", "selected"].includes(importType), "importType must be all or selected");
    let bindersToImport = importedDb.binders;
    let cardsToImport = importedDb.library;
    let foldersToImport = importedDb.folders;

    if (importType === "selected") {
      assertRequest(Array.isArray(req.body.binderIds), "binderIds must be an array");
      const selectedIds = [...new Set(req.body.binderIds)];
      if (selectedIds.length === 0) throw new HttpError(400, "Select at least one binder");
      const knownIds = new Set(importedDb.binders.map((binder) => binder.id));
      const unknownIds = selectedIds.filter((id) => !knownIds.has(id));
      if (unknownIds.length > 0) throw new HttpError(404, `Unknown binders: ${unknownIds.join(", ")}`);
      bindersToImport = importedDb.binders.filter((binder) => selectedIds.includes(binder.id));
      const cardIds = collectReferencedCardIds(bindersToImport);
      cardsToImport = importedDb.library.filter((card) => cardIds.has(card.id));
      const folderIds = collectReferencedFolderIds(cardsToImport);
      foldersToImport = importedDb.folders.filter((folder) => folderIds.has(folder.id));
    }

    const current = store.read();
    const next = structuredClone(current);
    const folderIdMap = new Map();
    const existingFoldersByName = new Map(current.folders.map((folder) => [folder.name.toLowerCase(), folder.id]));

    for (const folder of foldersToImport) {
      const existingId = existingFoldersByName.get(folder.name.toLowerCase());
      if (existingId) {
        folderIdMap.set(folder.id, existingId);
        continue;
      }
      const newId = randomUUID();
      folderIdMap.set(folder.id, newId);
      existingFoldersByName.set(folder.name.toLowerCase(), newId);
      next.folders.push({ ...folder, id: newId });
    }

    // Shelves merge by name like folders; old backups get the default shelf from normalizeState.
    const shelfIdMap = new Map();
    const existingShelvesByName = new Map(current.shelves.map((shelf) => [shelf.name.toLowerCase(), shelf.id]));
    const importedBinders = importType === "all" ? [...bindersToImport, ...importedDb.recentlyDeleted] : bindersToImport;
    const usedShelfIds = new Set(importedBinders.map((binder) => binder.shelfId));
    for (const shelf of importedDb.shelves.filter((item) => usedShelfIds.has(item.id))) {
      const existingId = existingShelvesByName.get(shelf.name.toLowerCase());
      if (existingId) {
        shelfIdMap.set(shelf.id, existingId);
        continue;
      }
      const newId = randomUUID();
      shelfIdMap.set(shelf.id, newId);
      existingShelvesByName.set(shelf.name.toLowerCase(), newId);
      next.shelves.push({ ...shelf, id: newId });
    }

    const cardIdMap = new Map();
    const extractedMedia = new Set();
    for (const card of cardsToImport) {
      const newCard = structuredClone(card);
      newCard.id = randomUUID();
      cardIdMap.set(card.id, newCard.id);
      newCard.folderId = card.folderId ? folderIdMap.get(card.folderId) ?? null : null;

      const filename = path.basename(card.imagePath);
      const entry = zip.getEntry(`media/${filename}`);
      if (!entry) throw new HttpError(400, `Backup is missing media file: ${filename}`);
      const destination = path.join(config.mediaDir, filename);
      if (!extractedMedia.has(filename) && !fs.existsSync(destination)) {
        // Media is served same-origin with the UI: only real images with image extensions.
        assertRequest(IMAGE_EXTENSIONS.has(path.extname(filename).toLowerCase()), `Backup media is not an image: ${filename}`);
        const data = entry.getData();
        assertImageBuffer(data);
        writeBuffer(config.mediaDir, filename, data);
      }
      extractedMedia.add(filename);
      next.library.push(newCard);
    }

    const mapBinder = (binder) => {
      const newBinder = structuredClone(binder);
      newBinder.id = randomUUID();
      newBinder.shelfId = shelfIdMap.get(binder.shelfId);
      newBinder.pages = binder.pages.map((page) => {
        const slots = {};
        for (const [slotIndex, value] of Object.entries(page.slots ?? {})) {
          if (!value) continue;
          const referencedId = typeof value === "string" ? value : value.cardId;
          const mappedId = cardIdMap.get(referencedId);
          if (!mappedId) {
            throw new HttpError(400, `Binder "${binder.name}" references a card absent from the backup`);
          }
          slots[slotIndex] = typeof value === "string" ? mappedId : { ...value, cardId: mappedId };
        }
        return { ...page, id: randomUUID(), slots };
      });
      return newBinder;
    };

    for (const binder of bindersToImport) next.binders.push(mapBinder(binder));

    // A full backup also preserves soft-deleted binders; selective imports do not.
    if (importType === "all") {
      for (const binder of importedDb.recentlyDeleted) next.recentlyDeleted.push(mapBinder(binder));
    }

    writeJsonAtomic(config.undoFile, current);
    store.write(next);

    res.json({
      message: "Import completed",
      addedCardsCount: cardsToImport.length,
      addedBindersCount: bindersToImport.length,
    });
  }));

  router.post("/backup/undo", wrap((_req, res) => {
    if (!fs.existsSync(config.undoFile)) throw new HttpError(400, "No import available to undo");
    const data = normalizeState(JSON.parse(fs.readFileSync(config.undoFile, "utf8")));
    store.write(data);
    fs.rmSync(config.undoFile, { force: true });
    res.json({ message: "Import undone" });
  }));

  router.post("/backup/clear-undo", wrap((_req, res) => {
    fs.rmSync(config.undoFile, { force: true });
    res.json({ ok: true });
  }));

  return router;
}
