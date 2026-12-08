import { describe, expect, it, vi } from "vitest";

const calls = [];
vi.mock("jspdf", () => ({
  default: class {
    constructor() { return new Proxy({}, { get: (_, name) => (name === "then" ? undefined : (...args) => calls.push([name, ...args])) }); }
  },
}));

const { buildBinderPdf, coverCrop, hexToRgb, isLatin1 } = await import("./pdf.js");

describe("buildBinderPdf", () => {
  it("renders one PDF page per binder page with empty pockets and reports progress", async () => {
    const onProgress = vi.fn();
    const binder = { name: "Prova", rows: 3, cols: 3, color: "#2f4a6d", pocketColor: "#e8625c" };
    const pages = [{ pageNumber: 1, slots: {} }, { pageNumber: 2, slots: {} }];
    await buildBinderPdf({ binder, pages, libraryById: new Map(), pricingActive: false, onProgress });
    expect(onProgress.mock.calls).toEqual([[1], [2]]);
    expect(calls.filter(([name]) => name === "addPage")).toHaveLength(1);
    expect(calls.some(([name, text]) => name === "text" && text === "PROVA  •  PAGINA 2")).toBe(true);
    // Each page: one black sheet and nine sleeves in the binder's pocket color, as in the app.
    expect(calls.filter(([name]) => name === "roundedRect")).toHaveLength(20);
    expect(calls.filter(([name, ...rgb]) => name === "setFillColor" && rgb.join() === "232,98,92")).toHaveLength(18);
    // Regression: the page used the old starry or grey background instead of the app's warm dark room.
    expect(calls.filter(([name]) => name === "circle")).toHaveLength(2);
    expect(calls.find(([name]) => name === "setFillColor")).toEqual(["setFillColor", 23, 19, 15]);
  });

  it("reads binder colors as RGB and rejects broken ones", () => {
    expect(hexToRgb("#e8625c")).toEqual([232, 98, 92]);
    expect(() => hexToRgb("red")).toThrow(/Invalid color/);
  });

  it("crops pictures like the pockets instead of stretching them", () => {
    // Regression: a card in a 2×1 pocket was squashed to the pocket's shape.
    expect(coverCrop(250, 350, 500, 350)).toEqual({ sx: 0, sy: 87.5, sw: 250, sh: 175 });
    expect(coverCrop(250, 350, 25, 35)).toEqual({ sx: 0, sy: 0, sw: 250, sh: 350 });
  });

  it("knows which text the PDF fonts can draw", () => {
    expect(isLatin1("FIRE & SUN  •  PAGINA 1 – àèé €")).toBe(true);
    expect(isLatin1("ポケモン")).toBe(false);
    expect(isLatin1("Deck 🃏")).toBe(false);
  });

  it("puts price badges only on online cards", async () => {
    calls.length = 0;
    const online = { id: "a", name: "Pikachu", imagePath: "/media/a.png", game: "pokemon", externalId: "x", language: "IT", lowPrice: 1.5 };
    const local = { id: "b", name: "Foto", imagePath: "/media/b.png", language: "EN" };
    const loaded = { naturalWidth: 250, naturalHeight: 350 };
    const realImage = globalThis.Image;
    globalThis.Image = class { set src(value) { this.naturalWidth = loaded.naturalWidth; this.naturalHeight = loaded.naturalHeight; setTimeout(() => this.onload()); } };
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(new Proxy({}, { get: () => () => {} }));
    const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:");
    try {
      await buildBinderPdf({
        binder: { name: "Prova", rows: 1, cols: 2, color: "#2f4a6d", pocketColor: "#e8625c" }, pages: [{ pageNumber: 1, slots: { 0: "a", 1: "b" } }],
        libraryById: new Map([["a", online], ["b", local]]), pricingActive: true, onProgress: () => {},
      });
    } finally {
      globalThis.Image = realImage;
      getContext.mockRestore();
      toDataURL.mockRestore();
    }
    const texts = calls.filter(([name]) => name === "text").map(([, text]) => text);
    // Regression: local photos printed "EN • n.d." and prices read "1.50 €".
    expect(texts).toContain("IT  •  1,50 €");
    expect(texts.some((text) => text.includes("n.d."))).toBe(false);
  });
});
