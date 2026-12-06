import express from "express";
import { HttpError, wrap } from "../http.js";
import { PROVIDERS } from "../providers.js";
import { collectSlotCardIds } from "../validation.js";

/**
 * On-demand price refresh through public card APIs. Only cards linked to a
 * provider (`game` + `externalId`) are touched; manual prices stay as entered.
 * Prices are fetched before the single store update, so an upstream failure
 * leaves the collection unchanged.
 */
export function createPricesService({ store, fetchImpl = fetch }) {
  const router = express.Router();

  router.post("/binders/:id/refresh-prices", wrap(async (req, res) => {
    const state = store.read();
    const binder = state.binders.find((candidate) => candidate.id === req.params.id);
    if (!binder) throw new HttpError(404, "Binder not found");

    const cardIds = new Set();
    for (const page of binder.pages) collectSlotCardIds(page.slots, cardIds);
    const cards = state.library.filter((card) => cardIds.has(card.id));
    const linked = cards.filter((card) => PROVIDERS[card.game] && card.externalId);

    const fetched = new Map();
    for (const [game, provider] of Object.entries(PROVIDERS)) {
      // One lookup per provider id; the language picks the provider catalog (see providers.js).
      const lookups = new Map(linked.filter((card) => card.game === game).map((card) => [card.externalId, { externalId: card.externalId, language: card.language }]));
      if (lookups.size > 0) fetched.set(game, await provider.prices(fetchImpl, [...lookups.values()]));
    }

    const updatedAt = new Date().toISOString();
    const updated = store.update((draft) => {
      let count = 0;
      for (const card of draft.library) {
        const price = fetched.get(card.game)?.get(card.externalId);
        if (!cardIds.has(card.id) || price === null || price === undefined) continue;
        card.lowPrice = price;
        card.priceSource = PROVIDERS[card.game].priceSource;
        card.priceUpdatedAt = updatedAt;
        count += 1;
      }
      return count;
    });

    res.json({ updated, missing: linked.length - updated, unlinked: cards.length - linked.length });
  }));

  return router;
}
