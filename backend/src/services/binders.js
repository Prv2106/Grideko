import express from "express";
import { randomUUID } from "node:crypto";
import { HttpError, assertRequest, wrap } from "../http.js";
import {
  DEFAULT_POCKET_COLOR,
  collectSlotCardIds,
  requireText,
  validateColor,
  validateGrid,
  validateSlots,
} from "../validation.js";

function findBinder(state, binderId) {
  const binder = state.binders.find((candidate) => candidate.id === binderId);
  if (!binder) throw new HttpError(404, "Binder not found");
  return binder;
}

function assertReferencedCardsExist(state, slots) {
  const libraryIds = new Set(state.library.map((card) => card.id));
  for (const cardId of collectSlotCardIds(slots)) {
    assertRequest(libraryIds.has(cardId), `Slot references unknown card: ${cardId}`);
  }
}

function requireShelf(state, shelfId) {
  if (shelfId === undefined || shelfId === null || shelfId === "") return state.shelves[0].id;
  if (!state.shelves.some((shelf) => shelf.id === shelfId)) throw new HttpError(404, "Shelf not found");
  return shelfId;
}

function renumberPages(binder) {
  binder.pages.forEach((page, index) => {
    page.pageNumber = index + 1;
  });
}

function validatePageInput(page, binder) {
  assertRequest(page && typeof page === "object" && !Array.isArray(page), "page must be an object");
  assertRequest(typeof page.id === "string" && page.id.length > 0, "page.id is required");
  return {
    ...page,
    id: page.id,
    title: page.title,
    slots: validateSlots(page.slots ?? {}, binder.cols, binder.rows),
  };
}

/**
 * Binder and page service. Every write is a single atomic store mutation so
 * concurrent page edits cannot interleave partial state.
 */
export function createBindersService({ store }) {
  const router = express.Router();

  router.post("/binders", wrap((req, res) => {
    const { rows, cols } = validateGrid(req.body.rows, req.body.cols);
    const binder = {
      id: randomUUID(),
      name: requireText(req.body.name, "name"),
      rows,
      cols,
      color: validateColor(req.body.color),
      pocketColor: validateColor(req.body.pocketColor, DEFAULT_POCKET_COLOR),
      pages: [{ id: randomUUID(), pageNumber: 1, slots: {} }],
    };
    store.update((state) => {
      binder.shelfId = requireShelf(state, req.body.shelfId);
      state.binders.push(binder);
    });
    res.status(201).json(binder);
  }));

  router.put("/binders/:id/color", wrap((req, res) => {
    const binder = store.update((state) => {
      const target = findBinder(state, req.params.id);
      target.color = validateColor(req.body.color);
      return target;
    });
    res.json(binder);
  }));

  router.put("/binders/:id/shelf", wrap((req, res) => {
    const binder = store.update((state) => {
      const target = findBinder(state, req.params.id);
      assertRequest(typeof req.body.shelfId === "string" && req.body.shelfId, "shelfId is required");
      target.shelfId = requireShelf(state, req.body.shelfId);
      return target;
    });
    res.json(binder);
  }));

  router.put("/binders/:id/pocket-color", wrap((req, res) => {
    const binder = store.update((state) => {
      const target = findBinder(state, req.params.id);
      target.pocketColor = validateColor(req.body.pocketColor, DEFAULT_POCKET_COLOR);
      return target;
    });
    res.json(binder);
  }));

  router.put("/binders/:id", wrap((req, res) => {
    const name = requireText(req.body.name, "name");
    const binder = store.update((state) => {
      const target = findBinder(state, req.params.id);
      target.name = name;
      return target;
    });
    res.json(binder);
  }));

  // The client names the copy, in the user's language.
  router.post("/binders/:id/duplicate", wrap((req, res) => {
    const name = requireText(req.body.name, "name");
    const duplicate = store.update((state) => {
      const source = findBinder(state, req.params.id);
      const copy = structuredClone(source);
      copy.id = randomUUID();
      copy.name = name;
      copy.pages = copy.pages.map((page) => ({ ...page, id: randomUUID() }));
      state.binders.push(copy);
      return copy;
    });
    res.status(201).json(duplicate);
  }));

  router.delete("/binders/:id", wrap((req, res) => {
    store.update((state) => {
      const index = state.binders.findIndex((binder) => binder.id === req.params.id);
      if (index === -1) throw new HttpError(404, "Binder not found");
      const [binder] = state.binders.splice(index, 1);
      binder.deletedAt = new Date().toISOString();
      state.recentlyDeleted.push(binder);
    });
    res.json({ ok: true });
  }));

  router.post("/binders/:id/restore", wrap((req, res) => {
    const binder = store.update((state) => {
      const index = state.recentlyDeleted.findIndex((item) => item.id === req.params.id);
      if (index === -1) throw new HttpError(404, "Binder not found in recently deleted");
      if (state.binders.some((item) => item.id === req.params.id)) {
        throw new HttpError(409, "Binder with this id already exists");
      }
      const [restored] = state.recentlyDeleted.splice(index, 1);
      delete restored.deletedAt;
      state.binders.push(restored);
      return restored;
    });
    res.json(binder);
  }));

  router.delete("/binders/:id/permanent", wrap((req, res) => {
    store.update((state) => {
      const before = state.recentlyDeleted.length;
      state.recentlyDeleted = state.recentlyDeleted.filter((binder) => binder.id !== req.params.id);
      if (state.recentlyDeleted.length === before) {
        throw new HttpError(404, "Binder not found in recently deleted");
      }
    });
    res.json({ ok: true });
  }));

  router.post("/binders/:id/pages", wrap((req, res) => {
    const binder = store.update((state) => {
      const target = findBinder(state, req.params.id);
      const pageNumber = target.pages.reduce((max, page) => Math.max(max, page.pageNumber ?? 0), 0) + 1;
      target.pages.push({ id: randomUUID(), pageNumber, slots: {} });
      return target;
    });
    res.status(201).json(binder);
  }));

  router.delete("/binders/:id/pages/:pageId", wrap((req, res) => {
    const binder = store.update((state) => {
      const target = findBinder(state, req.params.id);
      const index = target.pages.findIndex((page) => page.id === req.params.pageId);
      if (index === -1) throw new HttpError(404, "Page not found");
      target.pages.splice(index, 1);
      if (target.pages.length === 0) {
        target.pages.push({ id: randomUUID(), pageNumber: 1, slots: {} });
      }
      renumberPages(target);
      return target;
    });
    res.json(binder);
  }));

  router.post("/binders/:id/pages/restore", wrap((req, res) => {
    const binder = store.update((state) => {
      const target = findBinder(state, req.params.id);
      const page = validatePageInput(req.body.page, target);
      assertRequest(!target.pages.some((item) => item.id === page.id), "Page id must be unique");
      const index = Number.isInteger(req.body.originalIndex)
        ? Math.min(Math.max(req.body.originalIndex, 0), target.pages.length)
        : target.pages.length;
      target.pages.splice(index, 0, page);
      renumberPages(target);
      return target;
    });
    res.json(binder);
  }));

  router.put("/binders/:id/pages/slots", wrap((req, res) => {
    assertRequest(Array.isArray(req.body.updates), "updates must be an array");
    const binder = store.update((state) => {
      const target = findBinder(state, req.params.id);
      const seen = new Set();
      const pending = req.body.updates.map((update) => {
        assertRequest(update && typeof update === "object", "Each update must be an object");
        assertRequest(!seen.has(update.pageId), `Duplicate page update: ${update.pageId}`);
        seen.add(update.pageId);
        const page = target.pages.find((item) => item.id === update.pageId);
        if (!page) throw new HttpError(404, `Page not found: ${update.pageId}`);
        const slots = validateSlots(update.slots, target.cols, target.rows);
        assertReferencedCardsExist(state, slots);
        return { page, slots };
      });
      for (const { page, slots } of pending) page.slots = slots;
      return target;
    });
    res.json(binder);
  }));

  router.put("/binders/:id/pages/:pageId/slots", wrap((req, res) => {
    const binder = store.update((state) => {
      const target = findBinder(state, req.params.id);
      const page = target.pages.find((item) => item.id === req.params.pageId);
      if (!page) throw new HttpError(404, "Page not found");
      const slots = validateSlots(req.body.slots, target.cols, target.rows);
      assertReferencedCardsExist(state, slots);
      page.slots = slots;
      return target;
    });
    res.json(binder);
  }));

  return router;
}
