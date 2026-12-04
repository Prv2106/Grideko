import express from "express";
import { randomUUID } from "node:crypto";
import { HttpError, wrap } from "../http.js";
import { requireText } from "../validation.js";

function assertUniqueName(state, name, ignoredId = null) {
  const duplicate = state.folders.find(
    (folder) => folder.id !== ignoredId && folder.name.toLowerCase() === name.toLowerCase()
  );
  if (duplicate) throw new HttpError(409, "A folder with this name already exists");
}

/** Folder service; deleting a folder detaches cards without deleting them. */
export function createFoldersService({ store }) {
  const router = express.Router();

  router.post("/folders", wrap((req, res) => {
    const name = requireText(req.body.name, "name", 80);
    const folder = store.update((state) => {
      assertUniqueName(state, name);
      const created = { id: randomUUID(), name, createdAt: new Date().toISOString() };
      state.folders.push(created);
      return created;
    });
    res.status(201).json(folder);
  }));

  router.put("/folders/:id", wrap((req, res) => {
    const name = requireText(req.body.name, "name", 80);
    const folder = store.update((state) => {
      const target = state.folders.find((item) => item.id === req.params.id);
      if (!target) throw new HttpError(404, "Folder not found");
      assertUniqueName(state, name, target.id);
      target.name = name;
      return target;
    });
    res.json(folder);
  }));

  router.delete("/folders/:id", wrap((req, res) => {
    store.update((state) => {
      const index = state.folders.findIndex((folder) => folder.id === req.params.id);
      if (index === -1) throw new HttpError(404, "Folder not found");
      state.folders.splice(index, 1);
      for (const card of state.library) {
        if (card.folderId === req.params.id) card.folderId = null;
      }
    });
    res.json({ ok: true });
  }));

  return router;
}
