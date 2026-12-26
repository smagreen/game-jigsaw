import { describe, expect, it } from 'vitest';
import { gridFor, pieceCount, PIECE_TARGETS } from '../src/geometry/grid';

describe('gridFor', () => {
  it('matches the spec table for a 3:2 image', () => {
    const got = PIECE_TARGETS.map((n) => {
      const g = gridFor(n, 1.5);
      return [n, g.cols, g.rows, pieceCount(g)];
    });
    expect(got).toEqual([
      [50, 9, 6, 54],
      [100, 12, 8, 96],
      [150, 15, 10, 150],
      [200, 17, 12, 204],
      [250, 19, 13, 247],
      [300, 21, 14, 294],
    ]);
  });

  it('turns the grid round for a portrait image', () => {
    expect(gridFor(150, 2 / 3)).toEqual({ cols: 10, rows: 15 });
  });

  it('keeps every count within 10% of the target', () => {
    for (const aspect of [1.5, 2 / 3, 4 / 3, 16 / 9]) {
      for (const n of PIECE_TARGETS) {
        expect(Math.abs(pieceCount(gridFor(n, aspect)) - n) / n).toBeLessThanOrEqual(0.1);
      }
    }
  });
});
