import { describe, expect, it } from "vitest";
import { cardSearchUrl, priceHint, detectLanguageFromName, formatEuro, isValidHttpUrl, onlineKey, priceLabel, sumCardPrices, thumbUrl } from "./cards.js";

describe("card display helpers", () => {
  it("maps media paths to thumbnails and rejects other paths", () => {
    expect(thumbUrl({ imagePath: "/media/card-1.png" })).toBe("/thumbs/card-1.png");
    expect(() => thumbUrl({ imagePath: "https://x/y.png" })).toThrow(/Unexpected image path/);
  });
  it("formats price labels with the Italian decimal comma", () => {
    expect(priceLabel({ lowPrice: 1.5 })).toBe("1,50 €");
    expect(priceLabel({ lowPrice: null })).toBe("n.d.");
    expect(priceHint({ lowPrice: null })).toMatch(/non disponibile/);
    expect(priceHint({ lowPrice: 2 })).toMatch(/Trend Cardmarket/);
  });
  it("builds the same online key for library cards and search results", () => {
    expect(onlineKey({ game: "pokemon", externalId: "sv1-1", language: "IT" })).toBe(onlineKey({ game: "pokemon", externalId: "sv1-1", language: "it" }));
    expect(onlineKey({ game: "pokemon", externalId: "sv1-1", language: "IT" })).not.toBe(onlineKey({ game: "pokemon", externalId: "sv1-1", language: "en" }));
  });
});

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
    // Regression: a binder of photos without prices showed "Valore: 0,00 €".
    expect(sumCardPrices([{ lowPrice: null }, {}])).toBeNull();
    expect(formatEuro(sumCardPrices([]))).toBe("–");
    expect(formatEuro(sumCardPrices([{ lowPrice: 0 }]))).toBe("0,00 €");
  });

  it("formats euro values in Italian style", () => {
    expect(formatEuro(1234.5)).toBe("1234,50 €");
  });
});

describe("cardSearchUrl", () => {
  it("searches name, set, number, language and cardmarket", () => {
    const url = new URL(cardSearchUrl({ name: "Charizard ex", set: "151", number: "199", language: "it" }));
    expect(url.origin + url.pathname).toBe("https://www.google.com/search");
    expect(url.searchParams.get("q")).toBe("Charizard ex 151 199 Italian cardmarket");
  });
  it("skips missing parts", () => {
    expect(new URL(cardSearchUrl({ name: "Dark Magician", language: "-" })).searchParams.get("q")).toBe("Dark Magician cardmarket");
  });
});
