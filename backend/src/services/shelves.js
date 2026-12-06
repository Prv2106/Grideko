import express from "express";
import { randomUUID } from "node:crypto";
import { HttpError, wrap } from "../http.js";
import { requireText } from "../validation.js";

function assertUniqueName(state, name, ignoredId = null) {
  const duplicate = state.shelves.find(
    (shelf) => shelf.id !== ignoredId && shelf.name.toLowerCase() === name.toLowerCase()
  );
  if (duplicate) throw new HttpError(409, "A shelf with this name already exists");
}

/** Shelf service: named shelves group binders on the landing screen. At least one always exists. */
export function createShelvesService({ store }) {
  const router = express.Router();

  router.post("/shelves", wrap((req, res) => {
    const name = requireText(req.body.name, "name", 60);
    const shelf = store.update((state) => {
      assertUniqueName(state, name);
      const created = { id: randomUUID(), name, createdAt: new Date().toISOString() };
      state.shelves.push(created);
      return created;
    });
    res.status(201).json(shelf);
  }));

  router.put("/shelves/:id", wrap((req, res) => {
    const name = requireText(req.body.name, "name", 60);
    const shelf = store.update((state) => {
      const target = state.shelves.find((item) => item.id === req.params.id);
      if (!target) throw new HttpError(404, "Shelf not found");
      assertUniqueName(state, name, target.id);
      target.name = name;
      return target;
    });
    res.json(shelf);
  }));

  // Binders on a deleted shelf move to the first remaining shelf; the response is the new state slice.
  router.delete("/shelves/:id", wrap((req, res) => {
    const result = store.update((state) => {
      const index = state.shelves.findIndex((shelf) => shelf.id === req.params.id);
      if (index === -1) throw new HttpError(404, "Shelf not found");
      if (state.shelves.length === 1) throw new HttpError(409, "The last shelf cannot be deleted");
      state.shelves.splice(index, 1);
      const fallback = state.shelves[0].id;
      for (const binder of [...state.binders, ...state.recentlyDeleted]) {
        if (binder.shelfId === req.params.id) binder.shelfId = fallback;
      }
      return { shelves: state.shelves, binders: state.binders };
    });
    res.json(result);
  }));

  return router;
}
