import type { PuzzleShape } from '../geometry/shapes';
import type { PuzzleState } from '../state/puzzle';
import type { PieceSprite } from './pieces';
import { slotLeft, viewport, type TrayLayout } from './trayLayout';
import type { View } from './view';
import type { Palette } from '../app/themes';

export interface SceneExtras {
  dragging: number | null; // table group being dragged: drawn last, lifted, over the tray too
  glow: { ids: number[]; until: number } | null; // pieces that just joined or placed
  flash: number; // 0..1 brightness of the finish flash
  ghost: CanvasImageSource | null; // faint picture in the frame, if the setting is on
  palette: Palette;
}

export interface TrayView {
  layout: TrayLayout;
  ids: number[]; // visible tray pieces, left to right
  scroll: number;
  /** Slot index to leave open, where a piece being carried would go back in. */
  gapAt: number | null;
}

export function drawScene(
  g: CanvasRenderingContext2D,
  cssW: number,
  cssH: number,
  dpr: number,
  view: View,
  shape: PuzzleShape,
  s: PuzzleState,
  sprites: PieceSprite[],
  tray: TrayView | null,
  extras: SceneExtras,
  now: number,
): void {
  const tableH = tray ? tray.layout.top : cssH;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const pal = extras.palette;
  g.fillStyle = pal.table;
  g.fillRect(0, 0, cssW, tableH);

  // ---- Table, clipped so nothing draws over the tray except the carried piece.
  g.save();
  g.beginPath();
  g.rect(0, 0, cssW, tableH);
  g.clip();
  g.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.ox, dpr * view.oy);
  // The frame: its own colour, a soft shadow round it and a firm edge, so it
  // stands out clearly from the table.
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.25)';
  g.shadowBlur = 12 * dpr;
  g.shadowOffsetY = 2 * dpr;
  g.fillStyle = pal.frame;
  g.fillRect(0, 0, shape.width, shape.height);
  g.restore();
  if (extras.ghost) {
    g.globalAlpha = 0.18;
    g.drawImage(extras.ghost, 0, 0, shape.width, shape.height);
    g.globalAlpha = 1;
  }
  g.lineWidth = 2.5 / view.scale;
  g.strokeStyle = pal.frameEdge;
  g.strokeRect(0, 0, shape.width, shape.height);

  const glowing = extras.glow && now < extras.glow.until ? new Set(extras.glow.ids) : null;
  const glowK = glowing ? (extras.glow!.until - now) / 500 : 0;
  const drawPiece = (id: number, lifted: boolean) => {
    const p = s.pieces[id]!;
    const sp = sprites[id]!;
    const x = p.x - shape.pad, y = p.y - shape.pad;
    if (lifted) {
      g.save();
      // Shadow sizes are in device pixels: the transform doesn't scale them.
      g.shadowColor = 'rgba(0,0,0,0.55)';
      g.shadowBlur = 14 * dpr;
      g.shadowOffsetX = 5 * dpr;
      g.shadowOffsetY = 7 * dpr;
      g.drawImage(sp.canvas, x, y);
      g.restore();
    } else {
      g.drawImage(sp.canvas, x, y);
    }
    if (glowing?.has(id)) {
      g.save();
      g.translate(x, y);
      g.lineWidth = 6 / view.scale;
      g.strokeStyle = `rgba(255,240,170,${0.8 * glowK})`;
      g.stroke(sp.path);
      g.restore();
    }
  };

  const byGroup = new Map<number, number[]>();
  for (const p of s.pieces) {
    if (p.placed) {
      drawPiece(p.id, false);
    } else if (!p.tray) {
      let list = byGroup.get(p.group);
      if (!list) byGroup.set(p.group, (list = []));
      list.push(p.id);
    }
  }
  for (const group of s.order) {
    if (group === extras.dragging) continue;
    for (const id of byGroup.get(group) ?? []) drawPiece(id, false);
  }
  g.restore();

  // ---- Tray.
  if (tray) drawTray(g, dpr, shape, sprites, tray, pal);

  // ---- The carried group, over everything.
  if (extras.dragging !== null) {
    g.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.ox, dpr * view.oy);
    for (const id of byGroup.get(extras.dragging) ?? []) drawPiece(id, true);
  }

  if (extras.flash > 0) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = `rgba(255,255,255,${extras.flash * 0.6})`;
    g.fillRect(0, 0, cssW, tableH);
  }
}

function drawTray(
  g: CanvasRenderingContext2D, dpr: number, shape: PuzzleShape, sprites: PieceSprite[], tray: TrayView, pal: Palette,
) {
  const t = tray.layout;
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = pal.tray;
  g.fillRect(0, t.top, t.width, t.height);
  g.fillStyle = pal.trayEdge;
  g.fillRect(0, t.top, t.width, 1);
  g.save();
  g.beginPath();
  g.rect(t.padLeft, t.top, viewport(t), t.height);
  g.clip();
  const bw = shape.cellW + 2 * shape.pad;
  const bh = shape.cellH + 2 * shape.pad;
  const k = t.slot / Math.max(bw, bh);
  const y0 = t.top + (t.height - t.slot) / 2;
  tray.ids.forEach((id, i) => {
    const slot = tray.gapAt !== null && i >= tray.gapAt ? i + 1 : i;
    const x0 = slotLeft(t, slot, tray.scroll);
    if (x0 + t.slot < t.padLeft || x0 > t.padLeft + viewport(t)) return;
    g.fillStyle = pal.slot;
    g.fillRect(x0, y0, t.slot, t.slot);
    const sp = sprites[id]!;
    g.drawImage(sp.canvas, x0 + (t.slot - bw * k) / 2, y0 + (t.slot - bh * k) / 2, bw * k, bh * k);
  });
  g.restore();
}
