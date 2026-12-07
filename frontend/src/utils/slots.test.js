import { describe, expect, it } from "vitest";
import {
  cardIdFromSlot,
  clampSlotSpan,
  computeCoveredCells,
  pageCells,
  parseSlotInfo,
  slotImageTransform,
  swapSlots,
} from "./slots.js";

describe("parseSlotInfo", () => {
  it("normalizes legacy string slots", () => {
    expect(parseSlotInfo("card-1")).toEqual({
      cardId: "card-1",
      spanC: 1,
      spanR: 1,
      scale: 1,
      offsetX: 0,
      offsetY: 0,
      rotate: 0,
    });
  });

  it("parses numeric layout fields from stored strings", () => {
    expect(parseSlotInfo({
      cardId: "card-2",
      spanC: "2",
      spanR: "1",
      scale: "1.5",
      offsetX: "-10",
      offsetY: "5",
      rotate: "90",
    })).toEqual({
      cardId: "card-2",
      spanC: 2,
      spanR: 1,
      scale: 1.5,
      offsetX: -10,
      offsetY: 5,
      rotate: 90,
    });
  });

  it("returns null for empty values and exposes card ids", () => {
    expect(parseSlotInfo(null)).toBeNull();
    expect(cardIdFromSlot(undefined)).toBeNull();
    expect(cardIdFromSlot("card-3")).toBe("card-3");
    expect(cardIdFromSlot({ cardId: "card-4" })).toBe("card-4");
  });
});

describe("computeCoveredCells", () => {
  it("marks cells hidden below a spanning card", () => {
    const covered = computeCoveredCells(9, { 0: { cardId: "a", spanC: 2, spanR: 2 } }, 3, 3);
    expect(covered).toEqual([false, true, false, true, true, false, false, false, false]);
  });

  it("ignores spans that would exceed the grid", () => {
    const covered = computeCoveredCells(9, { 2: { cardId: "a", spanC: 2, spanR: 1 } }, 3, 3);
    expect(covered.every((value) => value === false)).toBe(true);
  });

  it("supports ordinary 1x1 slots", () => {
    const covered = computeCoveredCells(4, { 0: "a", 1: "b" }, 2, 2);
    expect(covered).toEqual([false, false, false, false]);
  });
});

describe("pageCells", () => {
  it("lists visible cells with both slot shapes and skips cells under a span", () => {
    const cells = pageCells({ 0: { cardId: "a", spanC: 2, spanR: 1 }, 3: "b" }, 2, 2);
    expect(cells.map((cell) => cell.index)).toEqual([0, 2, 3]);
    expect(cells[0].info).toMatchObject({ cardId: "a", spanC: 2 });
    expect(cells[1].info).toBeNull();
    expect(cells[2].info).toMatchObject({ cardId: "b", spanC: 1 });
  });
});

describe("slotImageTransform", () => {
  it("applies the crop layout and leaves a plain slot untouched", () => {
    expect(slotImageTransform(parseSlotInfo({ cardId: "a", scale: 1.5, offsetX: -10, offsetY: 5, rotate: 90 })))
      .toBe("scale(1.5) translate(-10%, 5%) rotate(90deg)");
    expect(slotImageTransform(parseSlotInfo("a"))).toBe("scale(1) translate(0%, 0%) rotate(0deg)");
  });
});

describe("clampSlotSpan", () => {
  it("shrinks spans at the right and bottom edges", () => {
    expect(clampSlotSpan({ cardId: "a", spanC: 2, spanR: 2 }, 8, 3, 3)).toMatchObject({
      spanC: 1,
      spanR: 1,
    });
  });
});

describe("swapSlots", () => {
  const cols = 3;
  const rows = 3;

  it("swaps two cards on the same page", () => {
    const slots = { 0: "a", 1: "b" };
    const result = swapSlots(slots, slots, 0, 1, cols, rows);
    expect(result.sourceSlots).toEqual({ 0: "b", 1: "a" });
    expect(result.targetSlots).toBe(result.sourceSlots);
  });

  it("moves a card into an empty slot", () => {
    const slots = { 0: "a" };
    const result = swapSlots(slots, slots, 0, 4, cols, rows);
    expect(result.sourceSlots).toEqual({ 4: "a" });
  });

  it("swaps cards across pages and clamps the source span", () => {
    const source = { 0: { cardId: "a", spanC: 2, spanR: 2 } };
    const target = { 8: "b" };
    const result = swapSlots(source, target, 0, 8, cols, rows);
    expect(result.targetSlots[8]).toMatchObject({ cardId: "a", spanC: 1, spanR: 1 });
    expect(result.sourceSlots[0]).toBe("b");
  });
});
