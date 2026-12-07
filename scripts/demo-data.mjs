// Demo collection for README screenshots, seeded through the API, then the app keeps being served.
// Usage: node scripts/demo-data.mjs <empty-dir> [port] [--real]
// Default: invented cards with abstract art. --real adds real cards via online search (TCGdex): media made
// that way must stay out of the repository (docs/LEGAL.md) and is uploaded to GitHub as attachments.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { createConfig } from "../backend/src/config.js";
import { startServer } from "../backend/src/start.js";

const real = process.argv.includes("--real");
const [dir, port = "3999"] = process.argv.slice(2).filter((arg) => arg !== "--real");
assert(dir, "Usage: node scripts/demo-data.mjs <empty-dir> [port]");
const dataDir = path.resolve(dir);
assert(!dataDir.startsWith(path.resolve("data")), "Never seed the private data/ folder");
const fresh = !fs.existsSync(path.join(dataDir, "binders.json"));

function png(width, height, paint) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) raw.set(paint(x, y), y * (width * 4 + 1) + 1 + x * 4);
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(zlib.crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 6, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0)),
  ]);
}

const mix = (a, b, k) => a.map((value, index) => Math.round(value + (b[index] - value) * k));

// A generic card: frame, title bar, art window with gradient sky and rings, text box.
function cardArt([top, bottom, accent], seed) {
  const W = 250, H = 350;
  return png(W, H, (x, y) => {
    const border = x < 10 || y < 10 || x >= W - 10 || y >= H - 10;
    if (border) return [...mix(accent, [20, 20, 24], 0.35), 255];
    if (y < 44) return [...mix(accent, [255, 255, 255], 0.55), 255];
    if (y > 210 && x > 18 && x < W - 18 && y < H - 18) {
      const line = (y - 222) % 18 < 3 && y < 320 && x < W - 40 - ((y * seed) % 50);
      return [...(line ? mix(accent, [60, 60, 60], 0.5) : [236, 232, 222]), 255];
    }
    if (y > 200) return [...mix(accent, [255, 255, 255], 0.3), 255];
    const k = (y - 44) / 156;
    const dx = x - (70 + seed * 23) % 180, dy = y - 120;
    const ring = Math.sin(Math.sqrt(dx * dx + dy * dy) / (6 + seed % 4)) > 0.6;
    return [...mix(mix(top, bottom, k), accent, ring ? 0.45 : 0), 255];
  });
}

const PALETTES = [
  [[255, 170, 90], [200, 60, 40], [230, 90, 40]], [[120, 200, 255], [30, 70, 160], [40, 110, 200]],
  [[170, 230, 140], [40, 120, 70], [60, 150, 80]], [[240, 210, 255], [110, 60, 170], [140, 80, 200]],
  [[255, 235, 150], [210, 150, 30], [220, 170, 40]], [[200, 200, 210], [60, 60, 80], [100, 100, 120]],
];
const NAMES = [
  "Ember Fox", "Tide Golem", "Moss Sprite", "Dusk Owl", "Sun Beetle", "Iron Ram", "Cinder Hawk", "Reef Serpent",
  "Fern Stag", "Twilight Moth", "Amber Lion", "Storm Crane", "Lava Toad", "Frost Seal", "Thorn Boar", "Star Lynx",
  "Coal Drake", "Pearl Ray", "Bramble Bear", "Comet Hare", "Gold Mantis", "Slate Wolf", "Flare Gecko", "Kelp Whale",
];

const config = createConfig({ dataDir, port: Number(port) });
const { url } = await startServer(config);

async function api(route, { method = "GET", json, form } = {}) {
  const response = await fetch(url + "/api" + route, {
    method,
    headers: json ? { "Content-Type": "application/json" } : undefined,
    body: json ? JSON.stringify(json) : form,
  });
  assert(response.ok, `${method} ${route}: ${response.status} ${await response.clone().text()}`);
  return response.status === 204 ? null : response.json();
}

if (fresh) {
  const state = await api("/state");
  const main = state.shelves[0];
  await api(`/shelves/${main.id}`, { method: "PUT", json: { name: "Main collection" } });
  const trades = await api("/shelves", { method: "POST", json: { name: "Trades" } });
  const folder = await api("/folders", { method: "POST", json: { name: "Favourites" } });

  let cards;
  if (real) {
    // English "151" set: the starters' lines, then a few chase cards.
    const { data } = await api("/cards/search?" + new URLSearchParams({ game: "pokemon", set: "sv03.5", lang: "en", q: "", number: "" }));
    const wanted = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "25", "26", "35", "39", "52", "54", "94", "129", "130", "143", "150", "151", "166", "199", "205"];
    cards = [];
    for (const number of wanted) {
      const card = data.find((item) => item.number.replace(/^0+/, "") === number);
      assert(card, `151 #${number} not found`);
      cards.push(await api("/library/add-online", { method: "POST", json: { ...card, cardUrl: undefined } }));
    }
  } else {
    const form = new FormData();
    NAMES.forEach((name, index) => form.append("images", new Blob([cardArt(PALETTES[index % PALETTES.length], index + 1)], { type: "image/png" }), `${name}.png`));
    cards = await api("/library/upload-multiple", { method: "POST", form });
  }
  await api("/library/batch", {
    method: "PUT",
    json: { updates: cards.map((card, index) => ({ id: card.id, ...(!real && { name: NAMES[index], language: ["EN", "IT", "JA"][index % 3] }), ...(index < 6 && { folderId: folder.id }) })) },
  });

  const binders = [
    { name: "Fire & Sun", rows: 3, cols: 3, color: "#cc241d", pocketColor: "#e8625c", shelfId: main.id, fill: 14 },
    { name: "Ocean Deck", rows: 3, cols: 4, color: "#1e40af", pocketColor: "#1e3a8a", shelfId: main.id, fill: 10 },
    { name: "Forest", rows: 3, cols: 3, color: "#0d6b5e", pocketColor: "#14532d", shelfId: main.id, fill: 6 },
    { name: "Night Owls", rows: 2, cols: 2, color: "#581c87", pocketColor: "#0d0d0f", shelfId: main.id, fill: 4 },
    { name: "For trade", rows: 3, cols: 3, color: "#fbbf24", pocketColor: "#3f3f46", shelfId: trades.id, fill: 5 },
  ];
  for (const [index, spec] of binders.entries()) {
    const binder = await api("/binders", { method: "POST", json: spec });
    const perPage = spec.rows * spec.cols;
    for (let page = 1; page < Math.ceil(spec.fill / perPage) + 1; page += 1) await api(`/binders/${binder.id}/pages`, { method: "POST" });
    const { binders: all } = await api("/state");
    const pages = all.find((item) => item.id === binder.id).pages;
    const updates = pages.map((page, pageIndex) => ({
      pageId: page.id,
      slots: Object.fromEntries(
        Array.from({ length: Math.max(0, Math.min(perPage, spec.fill - pageIndex * perPage)) }, (_, slot) =>
          [String(slot), cards[(index * 5 + pageIndex * perPage + slot) % cards.length].id]),
      ),
    }));
    await api(`/binders/${binder.id}/pages/slots`, { method: "PUT", json: { updates } });
  }
  console.log(`Seeded ${dataDir}`);
}
console.log(`Demo app: ${url}`);
