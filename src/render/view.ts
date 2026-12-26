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
