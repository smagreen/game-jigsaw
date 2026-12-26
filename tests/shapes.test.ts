import { describe, expect, it } from 'vitest';
import { makeShape, pieceOutline, TAB_REACH } from '../src/geometry/shapes';

const shape = makeShape({ cols: 9, rows: 6 }, 2400, 1600, 12345);

describe('piece outlines', () => {
  it('neighbours share their common edge exactly', () => {
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 9; col++) {
        const o = pieceOutline(shape, col, row);
        if (col < 8) {
          const right = pieceOutline(shape, col + 1, row);
          expect(o.edges[1]).toEqual([...right.edges[3]].reverse());
        }
        if (row < 5) {
          const below = pieceOutline(shape, col, row + 1);
          expect(o.edges[2]).toEqual([...below.edges[0]].reverse());
        }
      }
    }
  });

  it('is a closed loop: each edge starts where the last one ended', () => {
    const o = pieceOutline(shape, 3, 2);
    for (let i = 0; i < 4; i++) {
      expect(o.edges[(i + 1) % 4]![0]).toEqual(o.edges[i]![9]);
    }
  });

  it('border edges are straight, inner edges have a tab', () => {
    const corner = pieceOutline(shape, 0, 0);
    expect(corner.edges[0].every((p) => p.y === 0)).toBe(true);
    expect(corner.edges[3].every((p) => p.x === 0)).toBe(true);
    const inner = pieceOutline(shape, 4, 3);
    for (const e of inner.edges) {
      const start = e[0]!, end = e[9]!;
      const offLine = e.some((p) =>
        Math.abs((end.x - start.x) * (p.y - start.y) - (end.y - start.y) * (p.x - start.x)) > 1e-6,
      );
      expect(offLine).toBe(true);
    }
  });

  it('every point stays within the pad around its cell', () => {
    for (let row = 0; row < 6; row++) {
      for (let col = 0; col < 9; col++) {
        for (const e of pieceOutline(shape, col, row).edges) {
          for (const p of e) {
            expect(p.x).toBeGreaterThanOrEqual(col * shape.cellW - shape.pad);
            expect(p.x).toBeLessThanOrEqual((col + 1) * shape.cellW + shape.pad);
            expect(p.y).toBeGreaterThanOrEqual(row * shape.cellH - shape.pad);
            expect(p.y).toBeLessThanOrEqual((row + 1) * shape.cellH + shape.pad);
          }
        }
      }
    }
    expect(shape.pad).toBeGreaterThanOrEqual(Math.max(shape.cellW, shape.cellH) * TAB_REACH);
  });

  it('the same seed gives the same shapes; another seed does not', () => {
    const again = makeShape({ cols: 9, rows: 6 }, 2400, 1600, 12345);
    const other = makeShape({ cols: 9, rows: 6 }, 2400, 1600, 999);
    expect(pieceOutline(again, 4, 3)).toEqual(pieceOutline(shape, 4, 3));
    expect(pieceOutline(other, 4, 3)).not.toEqual(pieceOutline(shape, 4, 3));
  });
});
