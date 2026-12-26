/**
 * Tray (ribbon) geometry, in CSS px within the canvas (spec §4). Pure functions,
 * so they can be unit tested. Slot i's left edge is at padLeft + gap + i * step - scroll.
 */
export interface TrayLayout {
  top: number; // y of the tray's top edge
  height: number;
  width: number;
  slot: number; // square slot size
  gap: number;
  padLeft: number; // room for the ◀ button
  padRight: number; // room for ▶ and the Edges toggle
}

export function trayLayout(canvasW: number, canvasH: number): TrayLayout {
  const height = canvasH >= 600 ? 116 : 92;
  return { top: canvasH - height, height, width: canvasW, slot: height - 20, gap: 10, padLeft: 52, padRight: 150 };
}

export function step(t: TrayLayout): number {
  return t.slot + t.gap;
}

/** Width of the visible strip where pieces show. */
export function viewport(t: TrayLayout): number {
  return Math.max(0, t.width - t.padLeft - t.padRight);
}

export function maxScroll(t: TrayLayout, n: number): number {
  return Math.max(0, n * step(t) + t.gap - viewport(t));
}

export function clampScroll(t: TrayLayout, n: number, scroll: number): number {
  return Math.min(maxScroll(t, n), Math.max(0, scroll));
}

export function slotLeft(t: TrayLayout, i: number, scroll: number): number {
  return t.padLeft + t.gap + i * step(t) - scroll;
}

export function inTray(t: TrayLayout, sx: number, sy: number): boolean {
  return sy >= t.top && sy <= t.top + t.height && sx >= 0 && sx <= t.width;
}

/** Index of the slot under sx, or -1 for a gap, a button area or past the end. */
export function slotAt(t: TrayLayout, n: number, scroll: number, sx: number): number {
  if (sx < t.padLeft || sx > t.width - t.padRight) return -1;
  const rel = sx - t.padLeft - t.gap + scroll;
  const i = Math.floor(rel / step(t));
  if (i < 0 || i >= n) return -1;
  return rel - i * step(t) <= t.slot ? i : -1;
}

/** Where a piece dropped at sx would be inserted among n visible slots: 0..n. */
export function insertAt(t: TrayLayout, n: number, scroll: number, sx: number): number {
  // Slot i owns [left of slot i − gap/2, left of slot i+1 − gap/2).
  const rel = sx - t.padLeft - t.gap + scroll + t.gap / 2;
  return Math.max(0, Math.min(n, Math.floor(rel / step(t))));
}

/** Scroll needed by one ◀ / ▶ press: most of a screenful. */
export function pageSize(t: TrayLayout): number {
  return Math.max(step(t), Math.floor(viewport(t) / step(t) - 1) * step(t));
}
