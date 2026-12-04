import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export function createEmptyState() {
  return { binders: [], library: [], recentlyDeleted: [], folders: [] };
}

/**
 * Validates the persisted shape. Missing top-level collections are upgraded for
 * backwards compatibility; malformed collections fail loudly instead of being
 * silently discarded.
 */
export function normalizeState(data) {
  assert(data && typeof data === "object" && !Array.isArray(data), "Database root must be an object");
  for (const key of Object.keys(createEmptyState())) {
    if (data[key] === undefined) data[key] = [];
    assert(Array.isArray(data[key]), `Database field "${key}" must be an array`);
  }

  for (const binder of data.binders) {
    assert(typeof binder?.id === "string", "Binder is missing an id");
    assert(typeof binder?.name === "string", `Binder ${binder?.id} is missing a name`);
    assert(Array.isArray(binder.pages), `Binder ${binder.id} has invalid pages`);
    for (const page of binder.pages) {
      assert(typeof page?.id === "string", `Binder ${binder.id} has a page without id`);
      assert(page.slots && typeof page.slots === "object", `Page ${page.id} has invalid slots`);
    }
  }
  for (const card of data.library) {
    assert(typeof card?.id === "string", "Card is missing an id");
    assert(typeof card?.imagePath === "string", `Card ${card?.id} has no image path`);
    // Legacy Cardmarket-specific field migration.
    if (card.cardmarketUrl !== undefined) {
      card.cardUrl ??= card.cardmarketUrl || null;
      delete card.cardmarketUrl;
    }
    // v2 cards stored the TCGdex id with a language suffix as `pokemontcgId`.
    if (card.pokemontcgId !== undefined) {
      if (card.pokemontcgId) {
        card.externalId ??= card.pokemontcgId.replace(/-(zh-cn|it|en|ja)$/i, "");
        card.game ??= "pokemon";
      }
      delete card.pokemontcgId;
    }
  }
  for (const folder of data.folders) {
    assert(typeof folder?.id === "string" && typeof folder?.name === "string", "Folder is invalid");
  }
  return data;
}

export function serializeState(data) {
  normalizeState(data);
  return JSON.stringify(data, null, 2);
}

export function writeJsonAtomic(filePath, data) {
  const contents = serializeState(data);
  const tempPath = `${filePath}.${process.pid}.${randomUUID()}.tmp`;
  const fd = fs.openSync(tempPath, "w");
  try {
    fs.writeSync(fd, contents);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tempPath, filePath);
}

/**
 * File-backed state store with atomic writes and mtime-aware caching.
 *
 * The cache is invalidated through inode/mtime/size checks, so external edits
 * to the file (for example a restored backup) are picked up safely.
 */
export function createStore(dbFile) {
  fs.mkdirSync(path.dirname(dbFile), { recursive: true });

  let cache = null;

  function write(data) {
    writeJsonAtomic(dbFile, data);
    cache = null;
    return data;
  }

  function read() {
    let stat;
    try {
      stat = fs.statSync(dbFile);
    } catch (error) {
      throw new Error(`Database file is missing: ${dbFile}`, { cause: error });
    }
    if (
      cache &&
      cache.ino === stat.ino &&
      cache.mtimeMs === stat.mtimeMs &&
      cache.size === stat.size
    ) {
      return cache.data;
    }
    let data;
    try {
      data = JSON.parse(fs.readFileSync(dbFile, "utf8"));
    } catch (error) {
      throw new Error(`Database file is corrupt: ${dbFile}`, { cause: error });
    }
    normalizeState(data);
    cache = { ino: stat.ino, mtimeMs: stat.mtimeMs, size: stat.size, data };
    return data;
  }

  if (!fs.existsSync(dbFile)) write(createEmptyState());

  /**
   * Applies a mutation to a clone and persists it atomically. The clone prevents
   * a failed mutation from leaving the cached state inconsistent.
   */
  function update(mutator) {
    const next = structuredClone(read());
    const result = mutator(next);
    write(next);
    return result;
  }

  return { dbFile, read, write, update };
}
