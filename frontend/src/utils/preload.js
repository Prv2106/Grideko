import { thumbUrl } from "./cards.js";
import { cardIdFromSlot } from "./slots.js";

/** Thumbnail URLs of the cards placed on the given pages (missing pages are skipped). */
export function pageThumbUrls(pages, libraryById) {
  const urls = new Set();
  for (const page of pages) {
    if (!page) continue;
    for (const value of Object.values(page.slots)) {
      const card = libraryById.get(cardIdFromSlot(value));
      if (card) urls.add(thumbUrl(card));
    }
  }
  return [...urls];
}

/**
 * Decodes images ahead of an animation so the first frames do not stall on
 * decoding. Resolves when all are decoded or after `timeoutMs`, whichever is
 * first; broken images are reported by the <img> that shows them, not here.
 */
export function decodeImages(urls, timeoutMs) {
  const decoded = Promise.allSettled(urls.map((url) => {
    const image = new Image();
    image.src = url;
    return image.decode();
  }));
  return Promise.race([decoded, new Promise((resolve) => setTimeout(resolve, timeoutMs))]);
}

/** Resolves after two animation frames: the browser has painted the current DOM. */
export function afterNextPaint() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}
