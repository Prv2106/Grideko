/**
 * Grideko relay (Cloudflare Worker).
 *
 * POST /feedback: the desktop app posts a tester's report here; the relay checks it, zips the screenshots and
 * emails it to FEEDBACK_TO through Resend.
 * GET /cards/pokemon and /cards/pokemon/image/:id: Pokémon card search through PokéWallet, used by the app when
 * TCGdex has no picture for a card (ADR 0010).
 * Addresses and API keys exist only as Worker secrets, so the app never carries them. Every limit below is
 * enforced here, whatever the client claims.
 */

export const LIMITS = Object.freeze({
  images: 15,
  imageBytes: 8 * 1024 * 1024,
  totalBytes: 40 * 1024 * 1024,
  text: 5000,
});

const VERSION = /^\d+\.\d+\.\d+$/;
const SYSTEMS = new Set(["macOS", "Windows", "Linux"]);
const LANGUAGES = new Set(["it", "en"]);
const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[a-z]{2,}$/i;
// The app sends JPEGs only (it shrinks every screenshot before sending).
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];

class RelayError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function check(condition, status, message) {
  if (!condition) throw new RelayError(status, message);
}

const json = (body, status) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

// Plain text only: control characters (except tab and newline) are dropped, nothing is ever rendered as HTML.
const plain = (text) => text.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "");

/**
 * Disarms links so no mail client turns tester text into something clickable: schemes lose their colon
 * ("hxxps[:]//") and dots in host-like words become "[.]". The words stay readable for the developer.
 */
export function defang(text) {
  return text
    .replace(/\b(?:https?|ftp|file|javascript|data|mailto|vbscript)(?=:)/gi, (scheme) => scheme.replace(/t/gi, "x"))
    .replace(/:(?=\/\/)/g, "[:]")
    .replace(/\b([\p{L}\p{N}-]+)\.(?=\p{L}{2})/gu, "$1[.]")
    .replace(/@/g, "[at]");
}

/** Validates the multipart form and returns the report it describes. */
export async function readReport(request) {
  const version = request.headers.get("X-Grideko-Version") ?? "";
  check(VERSION.test(version), 400, "Missing or invalid X-Grideko-Version");
  check(Number(request.headers.get("Content-Length") ?? 0) <= LIMITS.totalBytes + 1024 * 1024, 413, "Report is too large");

  let form;
  try {
    form = await request.formData();
  } catch {
    throw new RelayError(400, "Body must be multipart/form-data");
  }
  const text = defang(plain(String(form.get("text") ?? "")).trim());
  check(text.length > 0 && text.length <= LIMITS.text, 400, `text must be 1-${LIMITS.text} characters`);
  const os = String(form.get("os") ?? "");
  check(SYSTEMS.has(os), 400, "Invalid os");
  const language = String(form.get("language") ?? "");
  check(LANGUAGES.has(language), 400, "Invalid language");
  const replyTo = String(form.get("replyTo") ?? "").trim();
  check(replyTo === "" || EMAIL.test(replyTo), 400, "Invalid replyTo");

  const files = form.getAll("images");
  check(files.length <= LIMITS.images, 400, `At most ${LIMITS.images} images`);
  const images = [];
  let total = 0;
  for (const file of files) {
    check(typeof file === "object" && typeof file.arrayBuffer === "function", 400, "images must be files");
    check(file.size <= LIMITS.imageBytes, 413, "An image is too large");
    total += file.size;
    check(total <= LIMITS.totalBytes, 413, "Images are too large in total");
    const bytes = new Uint8Array(await file.arrayBuffer());
    // A whole JPEG: starts with SOI and ends with EOI, so nothing rides after the picture.
    check(JPEG_SIGNATURE.every((byte, index) => bytes[index] === byte) && bytes.at(-2) === 0xff && bytes.at(-1) === 0xd9, 400, "images must be JPEG");
    images.push(bytes);
  }
  return { version, os, language, replyTo, text, images };
}

/** The email body: fixed fields first, the tester's words last. */
export function emailText(report, id, date) {
  return [
    "Grideko: segnalazione da un tester",
    "",
    `ID: ${id}`,
    `Data: ${date.toISOString()}`,
    `Versione: ${report.version}`,
    `Sistema: ${report.os}`,
    `Lingua: ${report.language}`,
    `Risposta a: ${report.replyTo || "non indicato"}`,
    `Screenshot: ${report.images.length} (in feedback-${id}.zip)`,
    "",
    "Messaggio:",
    report.text,
  ].join("\n");
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/**
 * A ZIP archive with stored (uncompressed) entries: JPEGs do not shrink further, and the format stays a few
 * lines instead of a dependency. Names are ASCII and generated here.
 */
export function zip(entries) {
  const encoder = new TextEncoder();
  const chunks = [];
  const central = [];
  let offset = 0;
  for (const { name, data } of entries) {
    const nameBytes = encoder.encode(name);
    const crc = crc32(data);
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, data.length, true);
    local.setUint32(22, data.length, true);
    local.setUint16(26, nameBytes.length, true);
    chunks.push(new Uint8Array(local.buffer), nameBytes, data);

    const header = new DataView(new ArrayBuffer(46));
    header.setUint32(0, 0x02014b50, true);
    header.setUint16(4, 20, true);
    header.setUint16(6, 20, true);
    header.setUint32(16, crc, true);
    header.setUint32(20, data.length, true);
    header.setUint32(24, data.length, true);
    header.setUint16(28, nameBytes.length, true);
    header.setUint32(42, offset, true);
    central.push(new Uint8Array(header.buffer), nameBytes);
    offset += 30 + nameBytes.length + data.length;
  }
  const centralSize = central.reduce((sum, part) => sum + part.length, 0);
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, entries.length, true);
  end.setUint16(10, entries.length, true);
  end.setUint32(12, centralSize, true);
  end.setUint32(16, offset, true);
  const parts = [...chunks, ...central, new Uint8Array(end.buffer)];
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

function base64(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function requireEnv(env, names) {
  for (const name of names) {
    if (!env[name]) throw new Error(`Relay misconfigured: ${name} is not set`);
  }
}

const POKEWALLET = "https://api.pokewallet.io";
// The app's Pokémon search languages; PokéWallet serves English and Japanese as its default response.
const CARD_LANGUAGES = new Set(["it", "en", "ja", "zh-tw"]);
const DEFAULT_LANGUAGES = new Set(["en", "ja"]);
// Localized pictures exist only for these; any other language gets the default picture.
const IMAGE_LANGUAGES = new Set(["it", "fr", "de", "es", "pt"]);
const CARD_ID = /^(?:pk_)?[0-9a-f]{6,64}$/i;
const CARD_RESULTS = 12;

const busy = () => new RelayError(429, "Card service is busy, try again later");

/** PokéWallet search results as the app's provider cards; pictures point back at this relay. */
export function toCards(payload, origin, language) {
  check(Array.isArray(payload?.results), 502, "Card service returned an invalid list");
  const lang = IMAGE_LANGUAGES.has(language) ? `&lang=${language}` : "";
  return payload.results
    .filter((result) => result.card_info?.product_type !== "sealed" && CARD_ID.test(result.id))
    .map(({ id, card_info: info, images }) => {
      const hasImage = images?.languages?.length > 0;
      return {
        externalId: id,
        name: String(info.name),
        number: String(info.card_number ?? ""),
        set: String(info.set_name ?? info.set_code ?? ""),
        imageUrl: hasImage ? `${origin}/cards/pokemon/image/${id}?size=low${lang}` : null,
        highImageUrl: hasImage ? `${origin}/cards/pokemon/image/${id}?size=high${lang}` : null,
      };
    });
}

async function pokewallet(env, path) {
  const response = await fetch(`${POKEWALLET}${path}`, { headers: { "X-API-Key": env.POKEWALLET_API_KEY } });
  if (response.status === 429) throw busy();
  if (!response.ok) throw new RelayError(502, `Card service answered ${response.status}`);
  return response;
}

async function handleCards(request, env, url) {
  check(request.method === "GET", 405, "Use GET");
  requireEnv(env, ["POKEWALLET_API_KEY", "CARDS_LIMITER"]);
  const { success } = await env.CARDS_LIMITER.limit({ key: request.headers.get("CF-Connecting-IP") ?? "unknown" });
  if (!success) throw busy();

  const image = /^\/cards\/pokemon\/image\/([^/]+)$/.exec(url.pathname);
  if (image) {
    check(CARD_ID.test(image[1]), 400, "Invalid card id");
    const size = url.searchParams.get("size") ?? "low";
    check(size === "low" || size === "high", 400, "size must be low or high");
    const lang = url.searchParams.get("lang");
    check(lang === null || IMAGE_LANGUAGES.has(lang), 400, "Invalid lang");
    const response = await pokewallet(env, `/images/${image[1]}?size=${size}${lang ? `&lang=${lang}` : ""}`);
    const type = response.headers.get("Content-Type") ?? "";
    check(type.startsWith("image/"), 502, "Card service returned no image");
    // Pictures never change: the app's browser cache keeps them, so a search shown twice costs nothing.
    return new Response(response.body, { headers: { "Content-Type": type, "Cache-Control": "public, max-age=31536000, immutable" } });
  }

  check(url.pathname === "/cards/pokemon", 404, "Not found");
  const q = (url.searchParams.get("q") ?? "").trim();
  check(q.length > 0 && q.length <= 100, 400, "q must be 1-100 characters");
  const lang = url.searchParams.get("lang") ?? "";
  check(CARD_LANGUAGES.has(lang), 400, "Invalid lang");
  const params = new URLSearchParams({ q, limit: String(CARD_RESULTS) });
  if (!DEFAULT_LANGUAGES.has(lang)) params.set("lang", lang);
  const payload = await (await pokewallet(env, `/search?${params}`)).json();
  return json({ data: toCards(payload, url.origin, lang) }, 200);
}

async function handle(request, env) {
  const url = new URL(request.url);
  if (url.pathname.startsWith("/cards/")) return handleCards(request, env, url);
  check(url.pathname === "/feedback", 404, "Not found");
  check(request.method === "POST", 405, "Use POST");
  requireEnv(env, ["RESEND_API_KEY", "FEEDBACK_TO", "FEEDBACK_FROM", "FEEDBACK_LIMITER"]);
  const { success } = await env.FEEDBACK_LIMITER.limit({ key: request.headers.get("CF-Connecting-IP") ?? "unknown" });
  check(success, 429, "Too many reports, try again in a minute");

  const report = await readReport(request);
  const id = crypto.randomUUID().slice(0, 8);
  const date = new Date();
  const body = emailText(report, id, date);
  const archive = zip([
    { name: "feedback.txt", data: new TextEncoder().encode(body) },
    ...report.images.map((data, index) => ({ name: `screenshot-${String(index + 1).padStart(2, "0")}.jpg`, data })),
  ]);

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: env.FEEDBACK_FROM,
      to: [env.FEEDBACK_TO],
      subject: `Grideko – feedback v${report.version} (${report.os})`,
      text: body,
      attachments: [{ filename: `feedback-${id}.zip`, content: base64(archive) }],
      ...(report.replyTo && { reply_to: report.replyTo }),
    }),
  });
  if (!response.ok) throw new RelayError(502, `Email service answered ${response.status}`);
  return json({ id }, 201);
}

export default {
  async fetch(request, env) {
    try {
      return await handle(request, env);
    } catch (error) {
      if (error instanceof RelayError) return json({ error: error.message }, error.status);
      console.error(error);
      return json({ error: "Internal error" }, 500);
    }
  },
};
