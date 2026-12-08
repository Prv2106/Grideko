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

/** Renders every binder page into a jsPDF document (jspdf is loaded lazily). */
export async function buildBinderPdf({ binder, pages, libraryById, theme, pricingActive, onProgress }) {
  const totalPages = pages.length;
  const imageCache = new Map();
  const getImage = (source) => {
    if (!imageCache.has(source)) imageCache.set(source, loadImage(source));
    return imageCache.get(source);
  };

  const isLandscape = binder.cols > binder.rows;
  const pageWidth = isLandscape ? 297 : 210;
  const pageHeight = isLandscape ? 210 : 297;

  const { default: JsPDF } = await import("jspdf");
  const doc = new JsPDF({
    orientation: isLandscape ? "landscape" : "portrait",
    unit: "mm",
    format: "a4",
  });

  // Coordinates for starry background points in PDF margins
  const stars = [
    { x: 30, y: 7, r: 0.3 },
    { x: 70, y: 12, r: 0.15 },
    { x: 120, y: 5, r: 0.4 },
    { x: 180, y: 11, r: 0.2 },
    { x: 220, y: 6, r: 0.35 },
    { x: 8, y: 40, r: 0.2 },
    { x: 5, y: 90, r: 0.3 },
    { x: 10, y: 130, r: 0.15 },
    { x: 6, y: 170, r: 0.4 },
    { x: 288, y: 35, r: 0.3 },
    { x: 292, y: 80, r: 0.2 },
    { x: 286, y: 120, r: 0.4 },
    { x: 290, y: 165, r: 0.15 },
    { x: 40, y: 202, r: 0.2 },
    { x: 95, y: 205, r: 0.35 },
    { x: 200, y: 203, r: 0.25 },
    { x: 250, y: 204, r: 0.15 }
  ];

  // Grid dimensions and parameters
  const cols = binder.cols;
  const rows = binder.rows;
  const gap = 3; // mm gap between slots
  const availableW = pageWidth - 30; // 15mm left and right margins
  // 24 mm on top keeps the grid clear of the header and its subtitle (it touched them at 20 mm).
  const availableH = pageHeight - 46; // 24mm top and 22mm bottom margins
  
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
  const startX = 15 + (availableW - gridWidth) / 2;
  const startY = 24 + (availableH - gridHeight) / 2;

  for (let i = 0; i < totalPages; i++) {
    const page = pages[i];
    onProgress(i + 1);
    // Yield to the UI between pages so the progress bar paints and the window stays responsive.
    await new Promise((resolve) => setTimeout(resolve, 0));

    if (i > 0) {
      doc.addPage();
    }

    // Draw background
    if (theme === "dark") {
      doc.setFillColor(13, 13, 22);
      doc.rect(0, 0, pageWidth, pageHeight, "F");
      
      // Draw stars
      doc.setFillColor(255, 255, 255);
      stars.forEach(star => {
        const starX = (star.x / 297) * pageWidth;
        const starY = (star.y / 210) * pageHeight;
        doc.circle(starX, starY, star.r, "F");
      });
      
      doc.setTextColor(229, 231, 235);
    } else {
      doc.setFillColor(245, 246, 248);
      doc.rect(0, 0, pageWidth, pageHeight, "F");
      
      doc.setTextColor(31, 41, 55);
    }

    drawAppLogo(doc, 15, 7.5);

    // Header text
    doc.setFontSize(10);
    doc.setFont("helvetica", "bold");
    doc.text("GRIDEKO", 23, 11);

    if (theme === "dark") {
      doc.setTextColor(156, 163, 175);
    } else {
      doc.setTextColor(107, 114, 128);
    }
    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.text(t("pdf.pageOf", { page: i + 1, total: totalPages }), pageWidth - 15, 11, { align: "right" });

    if (theme === "dark") {
      doc.setDrawColor(55, 65, 81);
    } else {
      doc.setDrawColor(209, 213, 219);
    }
    doc.setLineWidth(0.2);
    doc.line(15, 15, pageWidth - 15, 15);

    // Header Subtitle (Binder Name & Page Number)
    const subtitleColor = theme === "dark" ? [209, 213, 219] : [75, 85, 99];
    const subtitle = `${binder.name.toUpperCase()}  •  ${t("page.label", { number: page.pageNumber }).toUpperCase()}`;
    if (isLatin1(subtitle)) {
      doc.setTextColor(...subtitleColor);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      // A long name shrinks to stay inside the margins.
      const width = doc.getTextWidth(subtitle);
      if (width > pageWidth - 30) doc.setFontSize((9 * (pageWidth - 30)) / width);
      doc.text(subtitle, 15, 20);
    } else {
      // Regression: a name such as "ポケモン" or one with an emoji printed as garbage.
      drawTextImage(doc, subtitle, 15, 17.4, 2.6, pageWidth - 30, subtitleColor);
    }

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

    // Draw slots
    for (let idx = 0; idx < totalPockets; idx++) {
      if (covered[idx]) continue;
      const r = Math.floor(idx / cols);
      const c = idx % cols;

      const slotVal = page.slots[String(idx)];
      const slotInfo = parseSlotInfo(slotVal);
      const card = slotInfo ? libraryById.get(slotInfo.cardId) : null;
      const spanC = slotInfo ? slotInfo.spanC : 1;
      const spanR = slotInfo ? slotInfo.spanR : 1;

      const pwSpanned = spanC * pw + (spanC - 1) * gap;
      const phSpanned = spanR * ph + (spanR - 1) * gap;
      const x = startX + c * (pw + gap);
      const y = startY + r * (ph + gap);

      if (card) {
        // Load and draw card image
        try {
          const img = await getImage(card.imagePath);
          doc.addImage(renderCardToCanvas(img, slotInfo, pwSpanned, phSpanned), "JPEG", x, y, pwSpanned, phSpanned);
        } catch (error) {
          throw new Error(t("pdf.imageUnavailable", { name: card.name, message: error.message }));
        }

        // Draw card border
        if (theme === "dark") {
          doc.setDrawColor(230, 230, 230);
        } else {
          doc.setDrawColor(220, 220, 220);
        }
        doc.setLineWidth(0.25);
        doc.rect(x, y, pwSpanned, phSpanned);

        // Price badge: online cards only, like on screen (local photos have no price).
        if (pricingActive && isOnlineCard(card)) {
          const badgeH = 6;
          const badgeY = y + phSpanned - badgeH;
          
          if (theme === "dark") {
            doc.setFillColor(20, 20, 25);
          } else {
            doc.setFillColor(235, 236, 240);
          }
          doc.rect(x, badgeY, pwSpanned, badgeH, "F");

          if (theme === "dark") {
            doc.setTextColor(255, 255, 255);
          } else {
            doc.setTextColor(31, 41, 55);
          }
          doc.setFontSize(7);
          doc.setFont("helvetica", "bold");

          const price = cardPrice(card);
          const priceText = price !== null ? formatEuro(price) : t("price.none");
          const langText = card.language && card.language !== "-" ? card.language : "";
          const badgeText = langText ? `${langText}  •  ${priceText}` : priceText;

          doc.text(badgeText, x + pwSpanned / 2, badgeY + 4.2, { align: "center" });
        }

        // Clickable link
        if (card.cardUrl) {
          doc.link(x, y, pwSpanned, phSpanned, { url: card.cardUrl });
        }
      } else {
        // Draw empty pocket placeholder
        if (theme === "dark") {
          doc.setDrawColor(50, 50, 60);
        } else {
          doc.setDrawColor(200, 200, 205);
        }
        doc.setLineWidth(0.2);
        doc.setLineDashPattern([2, 2], 0);
        doc.rect(x, y, pwSpanned, phSpanned);
        doc.setLineDashPattern([], 0); // Reset dash
      }
    }

    // Draw footer divider and copyright
    if (theme === "dark") {
      doc.setDrawColor(55, 65, 81);
      doc.setTextColor(156, 163, 175);
    } else {
      doc.setDrawColor(209, 213, 219);
      doc.setTextColor(107, 114, 128);
    }
    doc.setLineWidth(0.2);
    doc.line(15, pageHeight - 15, pageWidth - 15, pageHeight - 15);

    doc.setFontSize(7.5);
    doc.setFont("helvetica", "normal");
    doc.text(t("pdf.createdWith"), pageWidth / 2, pageHeight - 9, { align: "center" });
  }

  return doc;
}
