import it from "./it.json";
import en from "./en.json";

/** UI languages: dictionary and number/date locale. Add a language by adding a dictionary with the same keys. */
export const LANGUAGES = {
  it: { label: "Italiano", locale: "it-IT", strings: it },
  en: { label: "English", locale: "en-GB", strings: en },
};

const STORAGE_KEY = "grideko.language";
const listeners = new Set();

function initialLanguage() {
  const stored = localStorage.getItem(STORAGE_KEY);
  if (stored) return stored;
  // First launch: follow the system language, English for anything but Italian.
  return navigator.language?.toLowerCase().startsWith("it") ? "it" : "en";
}

let current = initialLanguage();
if (!LANGUAGES[current]) throw new Error(`Unsupported UI language: ${current}`);
// Screen readers and hyphenation read the document language.
document.documentElement.lang = current;

export function getLanguage() {
  return current;
}

export function locale() {
  return LANGUAGES[current].locale;
}

/** Persists the language and notifies subscribers (main.jsx remounts the app). */
export function setLanguage(language) {
  if (!LANGUAGES[language]) throw new Error(`Unsupported UI language: ${language}`);
  localStorage.setItem(STORAGE_KEY, language);
  current = language;
  document.documentElement.lang = language;
  for (const listener of listeners) listener(language);
}

export function onLanguageChange(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Translated string for `key`, with `{name}` placeholders filled from `vars`. A missing key is a bug: it throws.
 * With `count: 1` the singular `${key}One` is used when the dictionary has it ("1 pagina", not "1 pagine").
 */
export function t(key, vars) {
  const strings = LANGUAGES[current].strings;
  const text = vars?.count === 1 && strings[`${key}One`] !== undefined ? strings[`${key}One`] : strings[key];
  if (text === undefined) throw new Error(`Missing ${current} translation: ${key}`);
  return vars ? text.replace(/\{(\w+)\}/g, (match, name) => (name in vars ? String(vars[name]) : match)) : text;
}
