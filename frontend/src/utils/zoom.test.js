import { describe, expect, it } from "vitest";
import { binderBaseSize, fitZoom } from "./zoom.js";

describe("zoom", () => {
  it("mirrors the CSS binder size", () => {
    // 3x3: page 120*3+16+28 = 404 wide, 168*3+16+68 = 588 tall.
    expect(binderBaseSize(3, 3)).toEqual({ width: 872, height: 640 });
  });

  it("fits the binder and page nav in the workspace", () => {
    const { width, height } = binderBaseSize(4, 3);
    const zoom = fitZoom(4, 3, 1400, 900);
    expect(width * zoom).toBeLessThanOrEqual(1400 - 48);
    expect(height * zoom).toBeLessThanOrEqual(900 - 48 - 70);
    // One step more would overflow (here the width is the limit).
    const next = zoom + 0.05;
    expect(width * next > 1400 - 48 || height * next > 900 - 48 - 70).toBe(true);
  });

  it("clamps to the zoom slider range", () => {
    expect(fitZoom(3, 3, 0, 0)).toBe(0.4);
    expect(fitZoom(2, 2, 10000, 10000)).toBe(1.8);
  });
});
