import { formatEuro, cardPrice, isOnlineCard } from "./cards.js";
import { computeCoveredCells, parseSlotInfo } from "./slots.js";
import { t } from "../i18n/index.js";
// Shared jsPDF helpers used by the binder PDF export.

/** Draws the Grideko mark: an ivory 2x3 pocket grid with one highlighted red card. */
export function drawAppLogo(doc, x, y) {
  doc.setDrawColor(236, 228, 210);
  doc.setLineWidth(0.25);
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 2; col++) {
      const left = x + col * 2.6;
      const top = y + row * 2.1;
      if (row === 1 && col === 1) {
        doc.setFillColor(176, 64, 64);
        doc.rect(left, top, 2.1, 1.7, "F");
      } else {
        doc.rect(left, top, 2.1, 1.7, "S");
      }
    }
  }
}

export function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = "anonymous";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error(`Could not load image: ${source}`));
    image.src = source;
  });
}

/** Source crop that fills a `boxW`×`boxH` box without stretching, like CSS object-fit: cover (the pockets on screen). */
export function coverCrop(imageW, imageH, boxW, boxH) {
  const scale = Math.max(boxW / imageW, boxH / imageH);
  const sw = boxW / scale;
  const sh = boxH / scale;
  return { sx: (imageW - sw) / 2, sy: (imageH - sh) / 2, sw, sh };
}

/** jsPDF's built-in fonts cover Windows-1252 (Latin-1 plus €, •, dashes, quotes): other text (Japanese, emoji…) is drawn as an image. */
export function isLatin1(text) {
  return /^[\x20-\x7e\xa0-\xff€•–—‘’“”…]*$/.test(text);
}

// 12 px/mm is about 300 dpi, print quality.
const PIXELS_PER_MM = 12;

// Draws a slot image with its stored zoom, offset and rotation.
export function renderCardToCanvas(image, slotInfo, destWidth, destHeight) {
  const canvas = document.createElement("canvas");
  const pixelsPerMillimeter = PIXELS_PER_MM;
  const canvasWidth = Math.round(destWidth * pixelsPerMillimeter);
  const canvasHeight = Math.round(destHeight * pixelsPerMillimeter);
  canvas.width = canvasWidth;
  canvas.height = canvasHeight;

  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D context is unavailable");

  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvasWidth, canvasHeight);
  context.save();
  context.translate(canvasWidth / 2, canvasHeight / 2);
  context.rotate((((slotInfo.rotate || 0) * Math.PI) / 180));
  context.scale(slotInfo.scale || 1, slotInfo.scale || 1);
  context.translate(
    ((slotInfo.offsetX || 0) / 100) * canvasWidth,
    ((slotInfo.offsetY || 0) / 100) * canvasHeight
  );
  // Regression: the picture was stretched to the pocket, so a card in a wide (2×1) pocket came out squashed.
  const { sx, sy, sw, sh } = coverCrop(image.naturalWidth, image.naturalHeight, canvasWidth, canvasHeight);
  context.drawImage(image, sx, sy, sw, sh, -canvasWidth / 2, -canvasHeight / 2, canvasWidth, canvasHeight);
  context.restore();
  return canvas.toDataURL("image/jpeg", 0.9);
}

// Bold text as a picture, for scripts the PDF fonts lack; height and maxWidth in mm, color as [r, g, b].
function drawTextImage(doc, text, x, y, height, maxWidth, color) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Canvas 2D context is unavailable");
  const px = Math.round(height * PIXELS_PER_MM);
  const font = `bold ${px}px system-ui, sans-serif`;
  context.font = font;
  canvas.width = Math.ceil(context.measureText(text).width) + 2;
  canvas.height = Math.ceil(px * 1.3);
  context.font = font;
  context.fillStyle = `rgb(${color.join(",")})`;
  context.textBaseline = "top";
  context.fillText(text, 0, px * 0.1);
  const shrink = Math.min(1, maxWidth / (canvas.width / PIXELS_PER_MM));
  doc.addImage(canvas.toDataURL("image/png"), "PNG", x, y, (canvas.width / PIXELS_PER_MM) * shrink, (canvas.height / PIXELS_PER_MM) * shrink);
}

// The app's binder palette (index.css): a black sheet in a warm dark room, ivory text, gold accent.
// Binder pages are dark in both app themes, so the PDF is too.
const PALETTE = {
  room: [23, 19, 15],
  sheet: [11, 9, 8],
  edge: [52, 45, 38],
  text1: [242, 235, 225],
  text2: [181, 168, 152],
  text3: [143, 130, 115],
  accent: [212, 162, 72],
};

/** "#e8625c" → [232, 98, 92]. */
export function hexToRgb(hex) {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match) throw new Error(`Invalid color: ${hex}`);
  const value = parseInt(match[1], 16);
  return [value >> 16, (value >> 8) & 255, value & 255];
}

/** Renders every binder page into a jsPDF document (jspdf is loaded lazily). */
export async function buildBinderPdf({ binder, pages, libraryById, pricingActive, onProgress }) {
  const totalPages = pages.length;
  const imageCache = new Map();
  const getImage = (source) => {
    if (!imageCache.has(source)) imageCache.set(source, loadImage(source));
    return imageCache.get(source);
  };
  const pocketColor = hexToRgb(binder.pocketColor);
  const binderColor = hexToRgb(binder.color);

  const isLandscape = binder.cols > binder.rows;
  const pageWidth = isLandscape ? 297 : 210;
  const pageHeight = isLandscape ? 210 : 297;

  const { default: JsPDF } = await import("jspdf");
  const doc = new JsPDF({
    orientation: isLandscape ? "landscape" : "portrait",
    unit: "mm",
    format: "a4",
  });

  // Grid dimensions and parameters
  const cols = binder.cols;
  const rows = binder.rows;
  const gap = 3; // mm gap between pockets
  const sheetPad = 6; // mm of black sheet around the pockets
  const availableW = pageWidth - 30 - 2 * sheetPad; // 15mm left and right margins
  // 26 mm on top keeps the sheet clear of the header and its subtitle.
  const availableH = pageHeight - 48 - 2 * sheetPad; // 26mm top and 22mm bottom margins

  const totalGapsW = (cols - 1) * gap;
  const totalGapsH = (rows - 1) * gap;
  const maxPossiblePw = (availableW - totalGapsW) / cols;
  const maxPossiblePh = (availableH - totalGapsH) / rows;

  const cardAspectRatio = 2.5 / 3.5;
  let pw = maxPossiblePw;
  let ph = maxPossiblePh;

  if (pw / ph > cardAspectRatio) {
    pw = ph * cardAspectRatio;
  } else {
    ph = pw / cardAspectRatio;
  }

  const gridWidth = cols * pw + totalGapsW;
  const gridHeight = rows * ph + totalGapsH;
  const startX = 15 + sheetPad + (availableW - gridWidth) / 2;
  const startY = 26 + sheetPad + (availableH - gridHeight) / 2;

  for (let i = 0; i < totalPages; i++) {
    const page = pages[i];
    onProgress(i + 1);
    // Yield to the UI between pages so the progress bar paints and the window stays responsive.
    await new Promise((resolve) => setTimeout(resolve, 0));

    if (i > 0) {
      doc.addPage();
    }

    doc.setFillColor(...PALETTE.room);
    doc.rect(0, 0, pageWidth, pageHeight, "F");

    drawAppLogo(doc, 15, 7.5);
    doc.setTextColor(...PALETTE.text1);
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("GRIDEKO", 23, 11);

    doc.setTextColor(...PALETTE.text3);
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.text(t("pdf.pageOf", { page: i + 1, total: totalPages }), pageWidth - 15, 11, { align: "right" });

    doc.setDrawColor(...PALETTE.edge);
    doc.setLineWidth(0.2);
    doc.line(15, 15, pageWidth - 15, 15);

    // Subtitle: a dot in the binder's cover color, then binder name and page number.
    doc.setFillColor(...binderColor);
    doc.circle(16.2, 19.1, 1.2, "F");
    const subtitle = `${binder.name.toUpperCase()}  •  ${t("page.label", { number: page.pageNumber }).toUpperCase()}`;
    if (isLatin1(subtitle)) {
      doc.setTextColor(...PALETTE.text2);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      // A long name shrinks to stay inside the margins.
      const width = doc.getTextWidth(subtitle);
      if (width > pageWidth - 34) doc.setFontSize((9 * (pageWidth - 34)) / width);
      doc.text(subtitle, 19, 20);
    } else {
      // Regression: a name such as "ポケモン" or one with an emoji printed as garbage.
      drawTextImage(doc, subtitle, 19, 17.4, 2.6, pageWidth - 34, PALETTE.text2);
    }

    // The binder sheet behind the pockets, like the open page in the app.
    doc.setFillColor(...PALETTE.sheet);
    doc.setDrawColor(...PALETTE.edge);
    doc.setLineWidth(0.3);
    doc.roundedRect(startX - sheetPad, startY - sheetPad, gridWidth + 2 * sheetPad, gridHeight + 2 * sheetPad, 3, 3, "FD");

    const totalPockets = cols * rows;
    const covered = computeCoveredCells(totalPockets, page.slots, cols, rows);

    // Preload unique images for this page in parallel before drawing.
    const pageImages = new Set();
    for (const value of Object.values(page.slots)) {
      const info = parseSlotInfo(value);
      const card = info ? libraryById.get(info.cardId) : null;
      if (card?.imagePath) pageImages.add(card.imagePath);
    }
    await Promise.all([...pageImages].map(getImage));

    for (let idx = 0; idx < totalPockets; idx++) {
      if (covered[idx]) continue;
      const r = Math.floor(idx / cols);
      const c = idx % cols;

      const slotInfo = parseSlotInfo(page.slots[String(idx)]);
      const card = slotInfo ? libraryById.get(slotInfo.cardId) : null;
      const spanC = slotInfo ? slotInfo.spanC : 1;
      const spanR = slotInfo ? slotInfo.spanR : 1;

      const pwSpanned = spanC * pw + (spanC - 1) * gap;
      const phSpanned = spanR * ph + (spanR - 1) * gap;
      const x = startX + c * (pw + gap);
      const y = startY + r * (ph + gap);

      // The sleeve, in the binder's pocket color (empty or not, as on screen).
      doc.setFillColor(...pocketColor);
      doc.roundedRect(x, y, pwSpanned, phSpanned, 1, 1, "F");
      if (!card) continue;

      // The card sits inside its sleeve: 5% of the width on the sides, 7% above and below (the app's padding).
      const cardX = x + pwSpanned * 0.05;
      const cardY = y + pwSpanned * 0.07;
      const cardW = pwSpanned * 0.9;
      const cardH = phSpanned - pwSpanned * 0.14;
      try {
        const img = await getImage(card.imagePath);
        doc.addImage(renderCardToCanvas(img, slotInfo, cardW, cardH), "JPEG", cardX, cardY, cardW, cardH);
      } catch (error) {
        throw new Error(t("pdf.imageUnavailable", { name: card.name, message: error.message }));
      }

      // Price badge: online cards only, like on screen (local photos have no price).
      if (pricingActive && isOnlineCard(card)) {
        const badgeH = 5;
        const badgeW = Math.min(cardW - 2, 26);
        const badgeX = cardX + (cardW - badgeW) / 2;
        const badgeY = cardY + cardH - badgeH - 1;
        doc.setFillColor(...PALETTE.room);
        doc.roundedRect(badgeX, badgeY, badgeW, badgeH, 2.5, 2.5, "F");

        doc.setTextColor(...PALETTE.text1);
        doc.setFontSize(7);
        doc.setFont("helvetica", "bold");
        const price = cardPrice(card);
        const priceText = price !== null ? formatEuro(price) : t("price.none");
        const langText = card.language && card.language !== "-" ? card.language : "";
        const badgeText = langText ? `${langText}  •  ${priceText}` : priceText;
        doc.text(badgeText, badgeX + badgeW / 2, badgeY + 3.5, { align: "center" });
      }

      if (card.cardUrl) {
        doc.link(x, y, pwSpanned, phSpanned, { url: card.cardUrl });
      }
    }

    // Footer: faint divider and credit.
    doc.setDrawColor(...PALETTE.edge);
    doc.setLineWidth(0.2);
    doc.line(15, pageHeight - 15, pageWidth - 15, pageHeight - 15);
    doc.setTextColor(...PALETTE.text3);
    doc.setFontSize(7.5);
    doc.setFont("helvetica", "normal");
    doc.text(t("pdf.createdWith"), pageWidth / 2, pageHeight - 9, { align: "center" });
  }

  return doc;
}
