import { describe, expect, it } from "vitest";
import { lensMap } from "./lens.js";

const pixel = (data, width, x, y) => [...data.slice((y * width + x) * 4, (y * width + x) * 4 + 4)];

describe("lensMap", () => {
  const width = 80;
  const height = 120;
  const map = lensMap(width, height, 16, 12);

  it("leaves the middle of the panel undistorted", () => {
    expect(pixel(map, width, 40, 60)).toEqual([128, 128, 128, 255]);
    expect(pixel(map, width, 20, 60)).toEqual([128, 128, 128, 255]); // deeper than the bezel
  });

  it("bends the rim toward the inside on every side", () => {
    const [leftR, leftG] = pixel(map, width, 0, 60);
    const [rightR] = pixel(map, width, width - 1, 60);
    const [, topG] = pixel(map, width, 40, 0);
    const [, bottomG] = pixel(map, width, 40, height - 1);
    expect(leftR).toBeGreaterThan(220); // samples to the right
    expect(leftG).toBe(128);
    expect(rightR).toBeLessThan(36);
    expect(topG).toBeGreaterThan(220);
    expect(bottomG).toBeLessThan(36);
  });

  it("bends corners along the diagonal", () => {
    const [r, g] = pixel(map, width, 3, 3);
    expect(r).toBeGreaterThan(128);
    expect(g).toBeGreaterThan(128);
  });

  it("rejects an empty or malformed panel", () => {
    expect(() => lensMap(0, 10, 4, 4)).toThrow(/Invalid lens map/);
    expect(() => lensMap(10, 10, 4, 0)).toThrow(/Invalid lens map/);
  });
});
