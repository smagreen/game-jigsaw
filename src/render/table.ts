import type { PuzzleShape } from '../geometry/shapes';
import type { PuzzleState } from '../state/puzzle';
import type { PieceSprite } from './pieces';
import type { View } from './view';

export interface DrawExtras {
  dragging: number | null; // group being dragged, drawn lifted
  glow: { group: number[]; until: number } | null; // pieces that just joined or placed
  flash: number; // 0..1 brightness of the finish flash
}

export function drawTable(
  g: CanvasRenderingContext2D,
  cssW: number,
  cssH: number,
  dpr: number,
  view: View,
  shape: PuzzleShape,
  s: PuzzleState,
  sprites: PieceSprite[],
  extras: DrawExtras,
  now: number,
): void {
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.fillStyle = '#2f3b33';
  g.fillRect(0, 0, cssW, cssH);

  g.setTransform(dpr * view.scale, 0, 0, dpr * view.scale, dpr * view.ox, dpr * view.oy);
  // The frame: a slightly darker board with a faint outline.
  g.fillStyle = 'rgba(0,0,0,0.18)';
  g.fillRect(0, 0, shape.width, shape.height);
  g.lineWidth = 2 / view.scale;
  g.strokeStyle = 'rgba(255,255,255,0.25)';
  g.strokeRect(0, 0, shape.width, shape.height);

  const pad = shape.pad;
  const glowing = extras.glow && now < extras.glow.until ? new Set(extras.glow.group) : null;
  const drawPiece = (id: number, lifted: boolean) => {
    const p = s.pieces[id]!;
    const sp = sprites[id]!;
    if (lifted) {
      g.save();
      g.shadowColor = 'rgba(0,0,0,0.55)';
      // Shadow sizes are in device pixels: the transform doesn't scale them.
      g.shadowBlur = 14 * dpr;
      g.shadowOffsetX = 5 * dpr;
      g.shadowOffsetY = 7 * dpr;
      g.drawImage(sp.canvas, p.x - pad, p.y - pad);
      g.restore();
    } else {
      g.drawImage(sp.canvas, p.x - pad, p.y - pad);
    }
    if (glowing?.has(id)) {
      const k = (extras.glow!.until - now) / 500;
      g.save();
      g.translate(p.x - pad, p.y - pad);
      g.lineWidth = 6 / view.scale;
      g.strokeStyle = `rgba(255,240,170,${0.8 * k})`;
      g.stroke(sp.path);
      g.restore();
    }
  };

  for (const p of s.pieces) if (p.placed) drawPiece(p.id, false);
  const byGroup = new Map<number, number[]>();
  for (const p of s.pieces) {
    if (p.placed) continue;
    let list = byGroup.get(p.group);
    if (!list) byGroup.set(p.group, (list = []));
    list.push(p.id);
  }
  for (const group of s.order) {
    const lifted = group === extras.dragging;
    for (const id of byGroup.get(group) ?? []) drawPiece(id, lifted);
  }

  if (extras.flash > 0) {
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = `rgba(255,255,255,${extras.flash * 0.6})`;
    g.fillRect(0, 0, cssW, cssH);
  }
}
