import { describe, expect, it, vi } from "vitest";

const calls = [];
vi.mock("jspdf", () => ({
  default: class {
    constructor() { return new Proxy({}, { get: (_, name) => (name === "then" ? undefined : (...args) => calls.push([name, ...args])) }); }
  },
}));

const { buildBinderPdf } = await import("./pdf.js");

describe("buildBinderPdf", () => {
  it("renders one PDF page per binder page with empty pockets and reports progress", async () => {
    const onProgress = vi.fn();
    const binder = { name: "Prova", rows: 3, cols: 3 };
    const pages = [{ pageNumber: 1, slots: {} }, { pageNumber: 2, slots: {} }];
    await buildBinderPdf({ binder, pages, libraryById: new Map(), theme: "light", pricingActive: false, onProgress });
    expect(onProgress.mock.calls).toEqual([[1], [2]]);
    expect(calls.filter(([name]) => name === "addPage")).toHaveLength(1);
    expect(calls.some(([name, text]) => name === "text" && text === "PROVA  •  PAGINA 2")).toBe(true);
    expect(calls.filter(([name, ...args]) => name === "rect" && args.length === 4)).toHaveLength(18);
  });
});
