import { describe, expect, it } from "vitest";
import { decodeImages, pageThumbUrls } from "./preload.js";
import { COLOR_PRESETS } from "../data/color-presets.js";

describe("pageThumbUrls", () => {
  const libraryById = new Map([
    ["a", { id: "a", imagePath: "/media/a.png" }],
    ["b", { id: "b", imagePath: "/media/b.jpg" }],
  ]);

  it("collects unique thumbnails from string and object slots, skipping missing pages", () => {
    const pages = [{ slots: { 0: "a", 1: { cardId: "b", scale: 1.2 }, 2: "a" } }, null, { slots: { 0: "missing" } }];
    expect(pageThumbUrls(pages, libraryById)).toEqual(["/thumbs/a.png", "/thumbs/b.jpg"]);
  });
});

describe("decodeImages", () => {
  it("resolves after the timeout when decoding hangs", async () => {
    const original = HTMLImageElement.prototype.decode;
    HTMLImageElement.prototype.decode = () => new Promise(() => {});
    try {
      await expect(decodeImages(["/thumbs/a.png"], 10)).resolves.toBeUndefined();
    } finally {
      HTMLImageElement.prototype.decode = original;
    }
  });
});

describe("COLOR_PRESETS", () => {
  it("uses neutral names, no third-party character names", () => {
    for (const preset of COLOR_PRESETS) {
      expect(preset.name).not.toMatch(/charizard|squirtle|bulbasaur|pikachu|gengar/i);
    }
  });
});
