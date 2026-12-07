import { afterEach } from "vitest";
import { cleanup } from "@testing-library/react";

// Ensure React Testing Library unmounts every tree between tests.
afterEach(() => cleanup());

// jsdom implements neither image decoding nor its promise API.
HTMLImageElement.prototype.decode = () => Promise.resolve();
// jsdom has no idle callbacks; a macrotask is equivalent for tests.
globalThis.requestIdleCallback = (callback) => setTimeout(callback, 0);
globalThis.cancelIdleCallback = (handle) => clearTimeout(handle);
// jsdom has no media queries; tests run as "no reduced-motion preference".
window.matchMedia = (query) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} });
afterEach(() => localStorage.clear());
// jsdom has no ResizeObserver; tests fire observed resizes through ResizeObserver.instances.
globalThis.ResizeObserver = class ResizeObserver {
  static instances = new Set();
  constructor(callback) { this.callback = callback; }
  observe(target, options) { this.target = target; this.options = options; ResizeObserver.instances.add(this); }
  disconnect() { ResizeObserver.instances.delete(this); }
};
// Component tests assert the Italian UI; i18n tests switch language explicitly.
import { beforeEach } from "vitest";
import { setLanguage } from "../i18n/index.js";
beforeEach(() => setLanguage("it"));
