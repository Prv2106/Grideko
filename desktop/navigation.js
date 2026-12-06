// Kept free of Electron imports so node:test can cover it.

export function isHttpUrl(url) {
  return /^https?:\/\//i.test(url);
}

/** True only for the local UI origin; a prefix check would accept "http://127.0.0.1:PORT@evil.example". */
export function isAppUrl(target, appUrl) {
  return URL.canParse(target) && new URL(target).origin === new URL(appUrl).origin;
}
