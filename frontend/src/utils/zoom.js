// Room under the binder for the page navigation (margin + pill), and the workspace padding.
const PAGE_NAV_HEIGHT = 70;
const WORKSPACE_PADDING = 48;

/** Unscaled binder size in px; mirrors the --binder-*-base formulas in index.css. */
export function binderBaseSize(cols, rows) {
  const pageWidth = 120 * cols + 8 * (cols - 1) + 28;
  const pageHeight = 168 * rows + 8 * (rows - 1) + 68;
  return { width: pageWidth * 2 + 64, height: pageHeight + 52 };
}

/** Largest zoom (0.05 steps, 0.4–1.8) at which the open binder and its page navigation fit the workspace. */
export function fitZoom(cols, rows, width, height) {
  const base = binderBaseSize(cols, rows);
  const fit = Math.min(
    (width - WORKSPACE_PADDING) / base.width,
    (height - WORKSPACE_PADDING - PAGE_NAV_HEIGHT) / base.height
  );
  return Math.min(1.8, Math.max(0.4, Math.floor(fit * 20) / 20));
}
