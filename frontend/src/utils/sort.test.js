import { describe, expect, it } from "vitest";
import { filterLibrary, sortCards, uploadFolderId } from "./sort.js";

describe("filterLibrary", () => {
  const library = [
    { id: "a", name: "Pikachu", folderId: "f1", createdAt: "2024-01-01" },
    { id: "b", name: "Raichu", folderId: null, createdAt: "2024-02-01" },
    { id: "c", name: "Pichu", folderId: "f2", createdAt: "2024-03-01" },
  ];
  it("filters by folder, query and sorts", () => {
    expect(filterLibrary(library).map((card) => card.id)).toEqual(["c", "b", "a"]);
    expect(filterLibrary(library, { folder: "none" }).map((card) => card.id)).toEqual(["b"]);
    expect(filterLibrary(library, { folder: "f1" }).map((card) => card.id)).toEqual(["a"]);
    expect(filterLibrary(library, { query: " PI ", sort: "name" }).map((card) => card.id)).toEqual(["c", "a"]);
  });
  it("maps the selected folder to an upload target", () => {
    expect(uploadFolderId("all")).toBe(null);
    expect(uploadFolderId("none")).toBe(null);
    expect(uploadFolderId("f1")).toBe("f1");
  });
});

const cards = [
  { id: "a", name: "Zapdos", lowPrice: 5, createdAt: "2024-01-01T00:00:00.000Z" },
  { id: "b", name: "Abra", lowPrice: 1, createdAt: "2024-03-01T00:00:00.000Z" },
  { id: "c", name: "Mew", lowPrice: 10, createdAt: "2024-02-01T00:00:00.000Z" },
];

describe("sortCards", () => {
  it("does not mutate the input array", () => {
    const copy = [...cards];
    sortCards(cards, "name");
    expect(cards).toEqual(copy);
  });

  it("sorts by name, price and recency", () => {
    expect(sortCards(cards, "name").map((card) => card.name)).toEqual(["Abra", "Mew", "Zapdos"]);
    expect(sortCards(cards, "priceAsc").map((card) => card.id)).toEqual(["b", "a", "c"]);
    expect(sortCards(cards, "priceDesc").map((card) => card.id)).toEqual(["c", "a", "b"]);
    expect(sortCards(cards, "recent").map((card) => card.id)).toEqual(["b", "c", "a"]);
  });
});
