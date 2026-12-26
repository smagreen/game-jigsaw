import type { Rect } from '../state/puzzle';

/** Maps world (image px) to screen (CSS px): screen = world * scale + offset. */
export interface View {
  scale: number;
  ox: number;
  oy: number;
}

/** Fit a world rectangle into a screen area, centred. */
export function fitView(world: Rect, screenW: number, screenH: number): View {
  const scale = Math.min(screenW / world.w, screenH / world.h);
  return {
    scale,
    ox: (screenW - world.w * scale) / 2 - world.x * scale,
    oy: (screenH - world.h * scale) / 2 - world.y * scale,
  };
}

export function toWorld(v: View, sx: number, sy: number): { x: number; y: number } {
  return { x: (sx - v.ox) / v.scale, y: (sy - v.oy) / v.scale };
}

export function toScreen(v: View, wx: number, wy: number): { x: number; y: number } {
  return { x: wx * v.scale + v.ox, y: wy * v.scale + v.oy };
}

export interface ZoomLimits {
  min: number;
  max: number;
}

/**
 * Zoom limits for a table shown in an area: from "the whole table fits" up to
 * 3× that, or further if pieces would still be under ~150 px, but never past
 * 2× the image's own pixels.
 */
export function zoomLimits(table: Rect, areaW: number, areaH: number, cellSize: number): ZoomLimits {
  const fit = Math.min(areaW / table.w, areaH / table.h);
  const max = Math.min(2, Math.max(fit * 3, 150 / cellSize));
  return { min: fit, max: Math.max(max, fit) };
}

/** Zoom by `factor` keeping the world point under (sx, sy) where it is. */
export function zoomAt(v: View, factor: number, sx: number, sy: number, limits: ZoomLimits): View {
  const scale = Math.min(limits.max, Math.max(limits.min, v.scale * factor));
  const k = scale / v.scale;
  return { scale, ox: sx - (sx - v.ox) * k, oy: sy - (sy - v.oy) * k };
}

/** Keep the table on screen: at least a quarter of the area must still show table. */
export function clampView(v: View, table: Rect, areaW: number, areaH: number): View {
  const left = table.x * v.scale + v.ox;
  const right = left + table.w * v.scale;
  const top = table.y * v.scale + v.oy;
  const bottom = top + table.h * v.scale;
  let { ox, oy } = v;
  if (right < areaW * 0.25) ox += areaW * 0.25 - right;
  if (left > areaW * 0.75) ox -= left - areaW * 0.75;
  if (bottom < areaH * 0.25) oy += areaH * 0.25 - bottom;
  if (top > areaH * 0.75) oy -= top - areaH * 0.75;
  return { scale: v.scale, ox, oy };
}
