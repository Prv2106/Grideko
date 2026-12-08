import { HttpError, assertRequest } from "./http.js";

export const LANGUAGES = new Set(["-", "EN", "IT", "ZH-CN", "ZH-TW", "JA", "DE", "FR"]);
export const CONDITIONS = new Set(["-", "Mint", "NM", "ex", "good", "light played", "played", "poor"]);

export function requireText(value, field, maxLength = 120) {
  assertRequest(typeof value === "string", `${field} must be a string`);
  const trimmed = value.trim();
  assertRequest(trimmed.length > 0, `${field} is required`);
  assertRequest(trimmed.length <= maxLength, `${field} is too long`);
  return trimmed;
}

export function optionalText(value, field, maxLength = 4000) {
  if (value === undefined || value === null) return undefined;
  assertRequest(typeof value === "string", `${field} must be a string`);
  assertRequest(value.length <= maxLength, `${field} is too long`);
  return value;
}

export function optionalObjectId(value, field) {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  assertRequest(typeof value === "string", `${field} must be a string`);
  return value;
}

export function boundedInteger(value, field, { min = 1, max = 10, fallback } = {}) {
  if (value === undefined && fallback !== undefined) return fallback;
  const parsed = Number.parseInt(value, 10);
  assertRequest(Number.isInteger(parsed), `${field} must be an integer`);
  assertRequest(parsed >= min && parsed <= max, `${field} must be between ${min} and ${max}`);
  return parsed;
}

export function validateGrid(rows, cols) {
  return {
    rows: boundedInteger(rows, "rows", { min: 1, max: 10, fallback: 3 }),
    cols: boundedInteger(cols, "cols", { min: 1, max: 10, fallback: 3 }),
  };
}

/** Cards added from a provider search; everything else is a local photo. */
export function isOnlineCard(card) {
  return Boolean(card.game && card.externalId);
}

export const DEFAULT_COVER_COLOR = "#0f0f11";
export const DEFAULT_POCKET_COLOR = "#0d0d0f";

/** Hex color; an omitted value takes the given default. */
export function validateColor(value, defaultValue = DEFAULT_COVER_COLOR) {
  if (value === undefined || value === null || value === "") return defaultValue;
  assertRequest(typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value), "color must be a hex value");
  return value;
}

export function validateCardUrl(value, field = "cardUrl") {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  assertRequest(typeof value === "string", `${field} must be a string`);
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new HttpError(400, `${field} must be a valid URL`);
  }
  assertRequest(["http:", "https:"].includes(parsed.protocol), `${field} must use http or https`);
  return parsed.toString();
}

export function validatePrice(value, field = "lowPrice") {
  if (value === undefined) return undefined;
  if (value === null || value === "") return null;
  const parsed = Number(value);
  assertRequest(Number.isFinite(parsed) && parsed >= 0, `${field} must be a non-negative number`);
  return parsed;
}

export function validateLanguage(value) {
  if (value === undefined) return undefined;
  const language = value === null || value === "" ? "-" : String(value).toUpperCase();
  assertRequest(LANGUAGES.has(language), `Unsupported language: ${value}`);
  return language;
}

export function validateCondition(value) {
  if (value === undefined) return undefined;
  const condition = value === null || value === "" ? "-" : String(value);
  assertRequest(CONDITIONS.has(condition), `Unsupported condition: ${value}`);
  return condition;
}

function validateSlotObject(value, slotIndex, cols, rows) {
  assertRequest(value.cardId && typeof value.cardId === "string", `slots[${slotIndex}].cardId is required`);
  const spanC = Number.parseInt(value.spanC ?? 1, 10);
  const spanR = Number.parseInt(value.spanR ?? 1, 10);
  const scale = Number(value.scale ?? 1);
  const offsetX = Number(value.offsetX ?? 0);
  const offsetY = Number(value.offsetY ?? 0);
  const rotate = Number(value.rotate ?? 0);

  assertRequest(Number.isInteger(spanC) && spanC >= 1, `slots[${slotIndex}].spanC is invalid`);
  assertRequest(Number.isInteger(spanR) && spanR >= 1, `slots[${slotIndex}].spanR is invalid`);
  assertRequest(Number.isFinite(scale) && scale >= 0.1 && scale <= 10, `slots[${slotIndex}].scale is invalid`);
  assertRequest(Number.isFinite(offsetX) && Math.abs(offsetX) <= 1000, `slots[${slotIndex}].offsetX is invalid`);
  assertRequest(Number.isFinite(offsetY) && Math.abs(offsetY) <= 1000, `slots[${slotIndex}].offsetY is invalid`);
  assertRequest(Number.isFinite(rotate) && Math.abs(rotate) <= 3600, `slots[${slotIndex}].rotate is invalid`);

  const column = slotIndex % cols;
  const row = Math.floor(slotIndex / cols);
  assertRequest(column + spanC <= cols, `slots[${slotIndex}] spans beyond the page width`);
  assertRequest(row + spanR <= rows, `slots[${slotIndex}] spans beyond the page height`);

  return { ...value, cardId: value.cardId, spanC, spanR, scale, offsetX, offsetY, rotate };
}

/**
 * Normalizes both supported slot forms: a plain card id string and an object
 * carrying card id plus layout metadata.
 */
export function validateSlots(slots, cols, rows) {
  assertRequest(slots && typeof slots === "object" && !Array.isArray(slots), "slots must be an object");
  const total = cols * rows;
  const normalized = {};
  for (const [key, value] of Object.entries(slots)) {
    const slotIndex = Number(key);
    assertRequest(Number.isInteger(slotIndex) && slotIndex >= 0 && slotIndex < total, `Invalid slot index: ${key}`);
    assertRequest(String(slotIndex) === key, `Non-canonical slot index: ${key}`);
    if (value === null || value === undefined) continue;
    if (typeof value === "string") {
      assertRequest(value.length > 0, `slots[${key}] card id is empty`);
      normalized[key] = value;
      continue;
    }
    assertRequest(typeof value === "object", `slots[${key}] has an invalid value`);
    normalized[key] = validateSlotObject(value, slotIndex, cols, rows);
  }
  return normalized;
}

/** Extracts every card id referenced by a binder page slots object. */
export function collectSlotCardIds(slots, target = new Set()) {
  if (!slots) return target;
  for (const value of Object.values(slots)) {
    if (!value) continue;
    if (typeof value === "string") target.add(value);
    else if (typeof value === "object" && value.cardId) target.add(value.cardId);
  }
  return target;
}
