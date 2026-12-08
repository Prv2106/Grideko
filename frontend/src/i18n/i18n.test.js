import { describe, expect, it } from "vitest";
import { LANGUAGES, getLanguage, locale, onLanguageChange, setLanguage, t } from "./index.js";

describe("i18n", () => {
  it("every language has exactly the Italian keys", () => {
    const keys = Object.keys(LANGUAGES.it.strings).sort();
    for (const [code, { strings }] of Object.entries(LANGUAGES)) {
      expect(Object.keys(strings).sort(), code).toEqual(keys);
      for (const key of keys) expect(strings[key].trim(), `${code}:${key}`).not.toBe("");
    }
  });

  it("keeps the same placeholders in every language", () => {
    const placeholders = (text) => (text.match(/\{\w+\}/g) ?? []).sort();
    for (const [key, text] of Object.entries(LANGUAGES.it.strings)) {
      expect(placeholders(LANGUAGES.en.strings[key]), key).toEqual(placeholders(text));
    }
  });

  it("translates, fills placeholders and persists the choice", () => {
    const seen = [];
    const stop = onLanguageChange((language) => seen.push(language));
    setLanguage("en");
    stop();
    expect(getLanguage()).toBe("en");
    expect(locale()).toBe("en-GB");
    expect(localStorage.getItem("grideko.language")).toBe("en");
    expect(document.documentElement.lang).toBe("en");
    expect(t("page.label", { number: 3 })).toBe("Page 3");
    expect(seen).toEqual(["en"]);
  });

  it("uses the singular form for a count of one", () => {
    setLanguage("it");
    // Regression: the shelf read "3×4 · 1 pagine".
    expect(t("app.binderMeta", { cols: 3, rows: 4, count: 1 })).toBe("3×4 · 1 pagina");
    expect(t("app.binderMeta", { cols: 3, rows: 4, count: 2 })).toBe("3×4 · 2 pagine");
    expect(t("prices.updated", { count: 1 })).toBe("1 prezzo aggiornato");
    expect(t("library.cardCount", { count: 0 })).toBe("0 carte");
    for (const key of Object.keys(LANGUAGES.it.strings).filter((name) => name.endsWith("One"))) {
      expect(LANGUAGES.it.strings, key).toHaveProperty(key.slice(0, -3));
    }
  });

  it("fails loudly on a missing key or an unknown language", () => {
    expect(() => t("no.such.key")).toThrow(/Missing it translation/);
    expect(() => setLanguage("xx")).toThrow(/Unsupported UI language/);
  });
});
