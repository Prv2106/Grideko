import { describe, expect, it } from "vitest";
import { sortCards } from "./sort.js";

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
