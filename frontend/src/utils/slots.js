export function parseSlotInfo(slotVal) {
  if (!slotVal) return null;
  if (typeof slotVal === "string") {
    return { cardId: slotVal, spanC: 1, spanR: 1, scale: 1, offsetX: 0, offsetY: 0, rotate: 0 };
  }
  return {
    cardId: slotVal.cardId || null,
    spanC: parseInt(slotVal.spanC) || 1,
    spanR: parseInt(slotVal.spanR) || 1,
    scale: parseFloat(slotVal.scale) || 1,
    offsetX: parseFloat(slotVal.offsetX) || 0,
    offsetY: parseFloat(slotVal.offsetY) || 0,
    rotate: parseFloat(slotVal.rotate) || 0,
  };
}

export function cardIdFromSlot(slotVal) {
  if (!slotVal) return null;
  return typeof slotVal === "string" ? slotVal : slotVal.cardId || null;
}

// Clamps an object slot so it cannot span outside the binder grid.
export function clampSlotSpan(slotVal, slotIndex, cols, rows) {
  if (!slotVal || typeof slotVal !== "object") return slotVal;
  const column = slotIndex % cols;
  const row = Math.floor(slotIndex / cols);
  return {
    ...slotVal,
    spanC: Math.min(parseInt(slotVal.spanC, 10) || 1, cols - column),
    spanR: Math.min(parseInt(slotVal.spanR, 10) || 1, rows - row),
  };
}

// Computes grid cells hidden under spanning cards.
export function computeCoveredCells(total, slots, cols, rows) {
  const covered = Array(total).fill(false);
  for (let index = 0; index < total; index++) {
    const info = parseSlotInfo(slots[String(index)]);
    if (!info?.cardId) continue;
    if (info.spanC === 1 && info.spanR === 1) continue;
    const row = Math.floor(index / cols);
    const column = index % cols;
    for (let rowOffset = 0; rowOffset < info.spanR; rowOffset++) {
      for (let colOffset = 0; colOffset < info.spanC; colOffset++) {
        if (rowOffset === 0 && colOffset === 0) continue;
        const targetRow = row + rowOffset;
        const targetCol = column + colOffset;
        if (targetRow < rows && targetCol < cols) covered[targetRow * cols + targetCol] = true;
      }
    }
  }
  return covered;
}

/**
 * True when the card at `index` can span `spanC`×`spanR` cells: inside the grid, and every other cell
 * it would cover is empty and not under another spanning card (else those cards would vanish under it).
 */
export function spanFits(slots, index, spanC, spanR, cols, rows) {
  const column = index % cols;
  const row = Math.floor(index / cols);
  if (column + spanC > cols || row + spanR > rows) return false;
  const others = { ...slots };
  delete others[String(index)];
  const covered = computeCoveredCells(cols * rows, others, cols, rows);
  for (let r = row; r < row + spanR; r++) {
    for (let c = column; c < column + spanC; c++) {
      const cell = r * cols + c;
      if (cell !== index && (cardIdFromSlot(others[String(cell)]) || covered[cell])) return false;
    }
  }
  return !covered[index];
}

/** The cells a page shows, in order, each with its parsed slot (null when empty); cells under a spanning card are left out. */
export function pageCells(slots, cols, rows) {
  const total = cols * rows;
  const covered = computeCoveredCells(total, slots, cols, rows);
  const cells = [];
  for (let index = 0; index < total; index++) {
    if (!covered[index]) cells.push({ index, info: parseSlotInfo(slots[String(index)]) });
  }
  return cells;
}

/** CSS transform that frames a card image inside its pocket, from the slot's crop layout. */
export function slotImageTransform(info) {
  return `scale(${info.scale}) translate(${info.offsetX}%, ${info.offsetY}%) rotate(${info.rotate}deg)`;
}

/**
 * Moves or swaps two slots, clamping layout spans at their new positions.
 * When source and target are the same object the operation is an in-place swap.
 */
export function swapSlots(sourceSlots, targetSlots, sourceIndex, targetIndex, cols, rows) {
  const samePage = sourceSlots === targetSlots;
  const nextSource = { ...sourceSlots };
  const nextTarget = samePage ? nextSource : { ...targetSlots };
  const sourceKey = String(sourceIndex);
  const targetKey = String(targetIndex);
  let sourceValue = nextSource[sourceKey];
  let targetValue = nextTarget[targetKey] || null;

  if (sourceValue && typeof sourceValue === "object") {
    sourceValue = clampSlotSpan(sourceValue, targetIndex, cols, rows);
  }
  if (targetValue && typeof targetValue === "object") {
    targetValue = clampSlotSpan(targetValue, sourceIndex, cols, rows);
  }

  nextTarget[targetKey] = sourceValue;
  if (targetValue) nextSource[sourceKey] = targetValue;
  else delete nextSource[sourceKey];

  // A wide card moved next to other cards would hide them: it shrinks back to one pocket.
  for (const [slots, key] of [[nextTarget, targetKey], [nextSource, sourceKey]]) {
    const info = parseSlotInfo(slots[key]);
    if (info && (info.spanC > 1 || info.spanR > 1) && !spanFits(slots, Number(key), info.spanC, info.spanR, cols, rows)) {
      slots[key] = { ...slots[key], spanC: 1, spanR: 1 };
    }
  }

  return { sourceSlots: nextSource, targetSlots: nextTarget };
}

/** Spread showing the page at `pageIndex`: page 1 sits alone on the right, then pages go in pairs (2-3, 4-5…). */
export function spreadOf(pageIndex) {
  return Math.floor((pageIndex + 1) / 2);
}
