import { describe, expect, it } from "vitest";
import { approach, moteLight, spotTarget } from "./spots.js";

const room = { width: 1000, height: 1000, now: 10000 };

describe("spotTarget", () => {
  it("closes in on a focused binder", () => {
    expect(spotTarget(0, { ...room, focus: { left: 100, top: 50, width: 100, height: 300 } }))
      .toEqual({ x: 136, y: 210, rx: 170, ry: 315 });
  });
  it("lights the wall below each lamp when there is no pointer", () => {
    expect(spotTarget(1, room)).toEqual({ x: 500, y: 550, rx: 260, ry: 300 });
  });
  it("follows a moving pointer and sweeps once it rests", () => {
    expect(spotTarget(2, { ...room, pointer: { x: 300, y: 200, t: 9000 } })).toEqual({ x: 450, y: 230, rx: 200, ry: 240 });
    expect(spotTarget(2, { ...room, pointer: { x: 300, y: 200, t: 0 } }).rx).toBe(220);
  });
});

describe("approach", () => {
  it("snaps with an infinite step and moves part way otherwise", () => {
    const spot = { x: 0, y: 0, rx: 0, ry: 0 };
    approach(spot, { x: 100, y: 100, rx: 100, ry: 100 }, 16, 0);
    expect(spot.x).toBeGreaterThan(0);
    expect(spot.x).toBeLessThan(100);
    approach(spot, { x: 100, y: 100, rx: 100, ry: 100 }, Infinity, 0);
    expect(spot).toEqual({ x: 100, y: 100, rx: 100, ry: 100 });
  });
});

describe("moteLight", () => {
  const spots = [{ x: 250, y: 400, rx: 200, ry: 240 }];
  it("is bright on the cone's axis and dark outside it", () => {
    expect(moteLight(250, 200, spots, 1000)).toBeGreaterThan(0.9);
    expect(moteLight(900, 200, spots, 1000)).toBe(0);
    expect(moteLight(250, 700, spots, 1000)).toBe(0);
  });
});
