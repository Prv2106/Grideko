import express from "express";
import fs from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { HttpError, assertRequest, wrap } from "../http.js";
import {
  assertImageBuffer,
  createUploader,
  removeMediaFile,
  saveBase64Image,
  writeBuffer,
  validateUploadedFiles,
} from "../media.js";
import { USER_AGENT, providerFor } from "../providers.js";
import {
  isOnlineCard,
  optionalObjectId,
  optionalText,
  requireText,
  validateCardUrl,
  validateCondition,
  validateLanguage,
  validatePrice,
} from "../validation.js";

// Shown for an online card the provider has no picture for, until the user adds a photo of their own.
const PLACEHOLDER_IMAGE = fs.readFileSync(new URL("../data/card-placeholder.png", import.meta.url));

function assertFolderExists(state, folderId) {
  if (folderId === null || folderId === undefined) return;
  if (!state.folders.some((folder) => folder.id === folderId)) {
    throw new HttpError(400, `Unknown folder: ${folderId}`);
  }
}

function resolveFolderId(state, value) {
  const folderId = optionalObjectId(value, "folderId");
  assertFolderExists(state, folderId);
  return folderId;
}

function findCard(state, cardId) {
  const card = state.library.find((candidate) => candidate.id === cardId);
  if (!card) throw new HttpError(404, "Card not found");
  return card;
}

function createCard({ name, imagePath, folderId, language = "-", cardUrl = null, game = null, externalId = null }) {
  return {
    id: randomUUID(),
    name,
    imagePath,
    createdAt: new Date().toISOString(),
    cardUrl,
    language,
    lowPrice: null,
    condition: "-",
    description: "",
    folderId: folderId ?? null,
    game,
    externalId,
  };
}

function cardNameFromFile(file) {
  return path.basename(file.originalname, path.extname(file.originalname)).trim() || "Carta";
}

function assertCardIdsExist(state, ids) {
  const libraryIds = new Set(state.library.map((card) => card.id));
  const missing = ids.filter((id) => !libraryIds.has(id));
  if (missing.length > 0) {
    throw new HttpError(404, `Cards not found: ${missing.join(", ")}`);
  }
}

function removeCardReferences(state, cardIds) {
  const ids = new Set(cardIds);
  for (const binder of [...state.binders, ...state.recentlyDeleted]) {
    for (const page of binder.pages) {
      for (const [slot, value] of Object.entries(page.slots)) {
        const referencedId = typeof value === "string" ? value : value?.cardId;
        if (ids.has(referencedId)) delete page.slots[slot];
      }
    }
  }
}

// Local photos are plain cardboard: link and price belong only to cards found online.
function assertOnlineFields(card, fields) {
  if (fields.cardUrl === undefined && fields.lowPrice === undefined) return;
  assertRequest(isOnlineCard(card), "Link and price can only be set on cards added from online search");
}

function applyCardUpdate(card, body, state) {
  assertOnlineFields(card, body);
  if (body.name !== undefined) card.name = requireText(body.name, "name");
  if (body.language !== undefined) card.language = validateLanguage(body.language);
  if (body.condition !== undefined) card.condition = validateCondition(body.condition);
  if (body.description !== undefined) card.description = optionalText(body.description, "description");
  if (body.cardUrl !== undefined) card.cardUrl = validateCardUrl(body.cardUrl);
  if (body.lowPrice !== undefined) card.lowPrice = validatePrice(body.lowPrice);
  if (body.folderId !== undefined) card.folderId = resolveFolderId(state, body.folderId);
}

/**
 * Library service. Uploads are validated by content (not only by filename),
 * images are written atomically, and database writes happen after the media file
 * is safely stored.
 */
export function createLibraryService({ store, config, fetchImpl = fetch }) {
  const router = express.Router();
  const upload = createUploader(config.mediaDir, config.maxImageBytes);

  router.post("/library/upload", upload.single("image"), wrap((req, res) => {
    const files = validateUploadedFiles(req.file);
    const file = files[0];
    let card;
    try {
      card = store.update((state) => {
        const folderId = resolveFolderId(state, req.body.folderId);
        const created = createCard({
          name: req.body.name ? requireText(req.body.name, "name") : cardNameFromFile(file),
          imagePath: `/media/${file.filename}`,
          folderId,
        });
        state.library.unshift(created);
        return created;
      });
    } catch (error) {
      removeMediaFile(config.mediaDir, `/media/${file.filename}`);
      throw error;
    }
    res.status(201).json(card);
  }));

  router.post("/library/upload-multiple", upload.array("images", 100), wrap((req, res) => {
    const files = validateUploadedFiles(req.files);
    let cards;
    try {
      cards = store.update((state) => {
        const folderId = resolveFolderId(state, req.body.folderId);
        const created = files.map((file) =>
          createCard({
            name: cardNameFromFile(file),
            imagePath: `/media/${file.filename}`,
            folderId,
          })
        );
        state.library.unshift(...created);
        return created;
      });
    } catch (error) {
      for (const file of files) removeMediaFile(config.mediaDir, `/media/${file.filename}`);
      throw error;
    }
    res.status(201).json(cards);
  }));

  router.post("/library/paste", wrap((req, res) => {
    const imagePath = saveBase64Image(config.mediaDir, req.body.imageBase64);
    let card;
    try {
      card = store.update((state) => {
        const folderId = resolveFolderId(state, req.body.folderId);
        const created = createCard({
          name: req.body.name ? requireText(req.body.name, "name") : "Carta Incollata",
          imagePath,
          folderId,
        });
        state.library.unshift(created);
        return created;
      });
    } catch (error) {
      removeMediaFile(config.mediaDir, imagePath);
      throw error;
    }
    res.status(201).json(card);
  }));

  async function downloadCardImage(provider, imageUrl, game) {
    // Only provider image hosts are fetched: prevents SSRF towards local or private addresses.
    if (!provider.imageHosts.includes(new URL(imageUrl).hostname)) {
      throw new HttpError(400, `imageUrl host is not allowed for ${game}`);
    }
    let response;
    try {
      response = await fetchImpl(imageUrl, {
        headers: { "User-Agent": USER_AGENT },
        redirect: "error",
        signal: AbortSignal.timeout(12000),
      });
    } catch (error) {
      throw new HttpError(502, `Image download failed: ${error.message}`);
    }
    if (!response.ok) throw new HttpError(502, `Image download failed with status ${response.status}`);
    const mime = response.headers.get("content-type")?.split(";")[0]?.trim();
    if (!mime?.startsWith("image/")) throw new HttpError(502, "Remote resource is not an image");
    if (Number(response.headers.get("content-length")) > config.maxImageBytes) throw new HttpError(413, "Image is too large");
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.length > config.maxImageBytes) throw new HttpError(413, "Image is too large");
    return { buffer, extension: assertImageBuffer(buffer, mime) };
  }

  router.post("/library/add-online", wrap(async (req, res) => {
    const provider = providerFor(req.body.game);
    const externalId = requireText(req.body.externalId, "externalId", 200);
    const language = validateLanguage(req.body.language) ?? "-";
    assertRequest(req.body.imageUrl !== undefined, "imageUrl is required (null when the provider has no picture)");
    const imageUrl = validateCardUrl(req.body.imageUrl, "imageUrl");
    const { buffer, extension } = imageUrl
      ? await downloadCardImage(provider, imageUrl, req.body.game)
      : { buffer: PLACEHOLDER_IMAGE, extension: ".png" };
    const filename = `card-${randomUUID()}${extension}`;
    writeBuffer(config.mediaDir, filename, buffer);
    const imagePath = `/media/${filename}`;

    let card;
    try {
      // Online cards arrive with their current price, so nobody has to press "Aggiorna Prezzi" first.
      const lowPrice = (await provider.prices(fetchImpl, [{ externalId, language }])).get(externalId) ?? null;
      card = store.update((state) => {
        const folderId = resolveFolderId(state, req.body.folderId);
        const created = createCard({
          name: req.body.name ? requireText(req.body.name, "name") : "Carta Online",
          imagePath,
          folderId,
          language,
          cardUrl: validateCardUrl(req.body.cardUrl) ?? null,
          game: req.body.game,
          externalId,
        });
        if (lowPrice !== null) Object.assign(created, { lowPrice, priceSource: provider.priceSource, priceUpdatedAt: new Date().toISOString() });
        state.library.unshift(created);
        return created;
      });
    } catch (error) {
      removeMediaFile(config.mediaDir, imagePath);
      throw error;
    }
    res.status(201).json(card);
  }));

  router.post("/library/:id/image", upload.single("image"), wrap((req, res) => {
    const files = validateUploadedFiles(req.file);
    const file = files[0];
    let card;
    try {
      card = store.update((state) => {
        const target = findCard(state, req.params.id);
        const oldImagePath = target.imagePath;
        target.imagePath = `/media/${file.filename}`;
        return { target, oldImagePath };
      });
    } catch (error) {
      removeMediaFile(config.mediaDir, `/media/${file.filename}`);
      throw error;
    }
    removeMediaFile(config.mediaDir, card.oldImagePath);
    res.json(card.target);
  }));

  router.post("/library/:id/paste-image", wrap((req, res) => {
    const imagePath = saveBase64Image(config.mediaDir, req.body.imageBase64);
    let card;
    try {
      card = store.update((state) => {
        const target = findCard(state, req.params.id);
        const oldImagePath = target.imagePath;
        target.imagePath = imagePath;
        return { target, oldImagePath };
      });
    } catch (error) {
      removeMediaFile(config.mediaDir, imagePath);
      throw error;
    }
    removeMediaFile(config.mediaDir, card.oldImagePath);
    res.json(card.target);
  }));

  router.post("/library/batch-delete", wrap((req, res) => {
    assertRequest(Array.isArray(req.body.ids) && req.body.ids.length > 0, "ids must be a non-empty array");
    const ids = [...new Set(req.body.ids)];
    const removed = store.update((state) => {
      assertCardIdsExist(state, ids);
      const mediaPaths = state.library
        .filter((card) => ids.includes(card.id))
        .map((card) => card.imagePath);
      state.library = state.library.filter((card) => !ids.includes(card.id));
      removeCardReferences(state, ids);
      return mediaPaths;
    });
    for (const imagePath of removed) removeMediaFile(config.mediaDir, imagePath);
    res.json({ ok: true, deletedCount: ids.length });
  }));

  router.delete("/library/:id", wrap((req, res) => {
    const imagePath = store.update((state) => {
      const card = findCard(state, req.params.id);
      state.library = state.library.filter((candidate) => candidate.id !== card.id);
      removeCardReferences(state, [card.id]);
      return card.imagePath;
    });
    removeMediaFile(config.mediaDir, imagePath);
    res.json({ ok: true });
  }));

  router.put("/library/batch", wrap((req, res) => {
    assertRequest(Array.isArray(req.body.updates), "updates must be an array");
    const result = store.update((state) => {
      const seen = new Set();
      const cards = req.body.updates.map((update) => {
        assertRequest(update && typeof update === "object", "Each update must be an object");
        assertRequest(!seen.has(update.id), `Duplicate card update: ${update.id}`);
        seen.add(update.id);
        const card = findCard(state, update.id);
        assertOnlineFields(card, update);
        return card;
      });
      const fields = req.body.updates.map((update) => {
        const normalized = {};
        if (update.language !== undefined) normalized.language = validateLanguage(update.language);
        if (update.lowPrice !== undefined) normalized.lowPrice = validatePrice(update.lowPrice);
        if (update.cardUrl !== undefined) normalized.cardUrl = validateCardUrl(update.cardUrl);
        if (update.folderId !== undefined) normalized.folderId = resolveFolderId(state, update.folderId);
        if (update.condition !== undefined) normalized.condition = validateCondition(update.condition);
        return normalized;
      });
      cards.forEach((card, index) => Object.assign(card, fields[index]));
      return cards.length;
    });
    res.json({ ok: true, updatedCount: result });
  }));

  router.put("/library/:id", wrap((req, res) => {
    const card = store.update((state) => {
      const target = findCard(state, req.params.id);
      applyCardUpdate(target, req.body, state);
      return target;
    });
    res.json(card);
  }));

  return router;
}
