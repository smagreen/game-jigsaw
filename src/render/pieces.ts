import { pieceOutline, traceOutline, type PuzzleShape } from '../geometry/shapes';

/**
 * One bitmap per piece, cut from the image once with a light bevel (spec §3.2).
 * A piece's bitmap covers its cell plus `pad` on every side; its Path2D is in
 * the same bitmap coordinates and is used for exact hit testing.
 */
export interface PieceSprite {
  canvas: HTMLCanvasElement;
  path: Path2D;
}

export function makeSprites(shape: PuzzleShape, image: CanvasImageSource): PieceSprite[] {
  const { cols, rows } = shape.grid;
  const { cellW, cellH, pad } = shape;
  const bw = Math.ceil(cellW + 2 * pad);
  const bh = Math.ceil(cellH + 2 * pad);
  const line = Math.max(1.5, Math.min(cellW, cellH) * 0.025);
  const sprites: PieceSprite[] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const ox = pad - col * cellW;
      const oy = pad - row * cellH;
      const path = new Path2D();
      traceOutline(pieceOutline(shape, col, row), path, ox, oy);
      const canvas = document.createElement('canvas');
      canvas.width = bw;
      canvas.height = bh;
      const g = canvas.getContext('2d')!;
      g.save();
      g.clip(path);
      g.drawImage(image, ox, oy);
      // Bevel: light on the top-left of the edge, shade on the bottom-right.
      g.lineWidth = line * 2;
      g.translate(line * 0.7, line * 0.7);
      g.strokeStyle = 'rgba(255,255,255,0.35)';
      g.stroke(path);
      g.translate(-line * 1.4, -line * 1.4);
      g.strokeStyle = 'rgba(0,0,0,0.35)';
      g.stroke(path);
      g.restore();
      g.lineWidth = 1;
      g.strokeStyle = 'rgba(0,0,0,0.25)';
      g.stroke(path);
      sprites.push({ canvas, path });
    }
  }
  return sprites;
}
