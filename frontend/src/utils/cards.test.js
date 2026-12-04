import { describe, expect, it } from "vitest";
import { detectLanguageFromName, formatEuro, isValidHttpUrl, sumCardPrices } from "./cards.js";

describe("detectLanguageFromName", () => {
  it("detects Japanese, Chinese and western language markers", () => {
    expect(detectLanguageFromName("ピカチュウ")).toBe("JA");
    expect(detectLanguageFromName("Charizard JP")).toBe("JA");
    expect(detectLanguageFromName("妙蛙种子")).toBe("ZH-CN");
    expect(detectLanguageFromName("Pikachu IT")).toBe("IT");
    expect(detectLanguageFromName("Pikachu EN")).toBe("EN");
    expect(detectLanguageFromName("Pikachu")).toBe("-");
  });
});

describe("isValidHttpUrl", () => {
  it("accepts only http and https urls", () => {
    expect(isValidHttpUrl("https://example.com/card")).toBe(true);
    expect(isValidHttpUrl("http://example.com")).toBe(true);
    expect(isValidHttpUrl("javascript:alert(1)")).toBe(false);
    expect(isValidHttpUrl("ftp://example.com")).toBe(false);
    expect(isValidHttpUrl("not a url")).toBe(false);
    expect(isValidHttpUrl("")).toBe(false);
  });
});

describe("sumCardPrices", () => {
  it("sums numeric prices and ignores missing or invalid values", () => {
    expect(sumCardPrices([
      { lowPrice: 1.5 },
      { lowPrice: "2.25" },
      { lowPrice: null },
      { lowPrice: "invalid" },
      {},
    ])).toBe(3.75);
  });

  it("formats euro values in Italian style", () => {
    expect(formatEuro(1234.5)).toBe("1234,50 €");
  });
});
