import { describe, expect, it } from 'vitest';
import { contentRect, drop, groupPieces, isComplete, newPuzzle, pieceAt, tableRect, type PuzzleState } from '../src/state/puzzle';

const W = 2400, H = 1600;
function puzzle(): PuzzleState {
  return newPuzzle({ cols: 9, rows: 6 }, W, H, 42);
}
const SNAP = 50;

/** Put piece (col,row) at the given offset from its true place. */
function setAt(s: PuzzleState, col: number, row: number, ox: number, oy: number) {
  const p = pieceAt(s, col, row)!;
  p.x = col * s.cellW + ox;
  p.y = row * s.cellH + oy;
  return p;
}

describe('new puzzle', () => {
  it('has every piece loose, on the table and outside the frame', () => {
    const s = puzzle();
    const t = tableRect(W, H);
    expect(s.pieces).toHaveLength(54);
    expect(s.order).toHaveLength(54);
    for (const p of s.pieces) {
      expect(p.placed).toBe(false);
      expect(p.x).toBeGreaterThanOrEqual(t.x);
      expect(p.x + s.cellW).toBeLessThanOrEqual(t.x + t.w);
      expect(p.y).toBeGreaterThanOrEqual(t.y);
      expect(p.y + s.cellH).toBeLessThanOrEqual(t.y + t.h);
      const inFrame = p.x + s.cellW > 0 && p.x < W && p.y + s.cellH > 0 && p.y < H;
      expect(inFrame).toBe(false);
    }
  });
});

describe('drop', () => {
  it('joins neighbours that line up within the snap distance, exactly', () => {
    const s = puzzle();
    const a = setAt(s, 3, 3, -1000, 900);
    const b = setAt(s, 4, 3, -1000 + 20, 900 - 15);
    const r = drop(s, b.group, SNAP);
    expect(r).toEqual({ joins: 1, placed: false });
    expect(b.group).toBe(a.group);
    expect(b.x - a.x).toBeCloseTo(s.cellW);
    expect(b.y - a.y).toBeCloseTo(0);
    expect(s.order).not.toContain(4 + 3 * 9);
  });

  it('does not join pieces that are too far apart or not neighbours', () => {
    const s = puzzle();
    setAt(s, 3, 3, -1000, 900);
    const far = setAt(s, 4, 3, -1000 + 80, 900);
    expect(drop(s, far.group, SNAP).joins).toBe(0);
    // (5,3) is exactly two cells right of (3,3): lined up, but they don't touch.
    const notNeighbour = setAt(s, 5, 3, -1000, 900);
    expect(drop(s, notNeighbour.group, SNAP).joins).toBe(0);
  });

  it('a joined group moves and places as one', () => {
    const s = puzzle();
    setAt(s, 0, 0, 500, 2000);
    const b = setAt(s, 1, 0, 500, 2000);
    drop(s, b.group, SNAP);
    const g = b.group;
    expect(groupPieces(s, g)).toHaveLength(2);
    for (const p of groupPieces(s, g)) { p.x -= 500 - 10; p.y -= 2000 + 10; }
    const r = drop(s, g, SNAP);
    expect(r.placed).toBe(true);
    expect(pieceAt(s, 0, 0)).toMatchObject({ x: 0, y: 0, placed: true });
    expect(pieceAt(s, 1, 0)).toMatchObject({ x: s.cellW, y: 0, placed: true });
  });

  it('places a piece dropped near its true place, and joining a placed piece places it', () => {
    const s = puzzle();
    const a = setAt(s, 2, 2, 30, -20);
    expect(drop(s, a.group, SNAP)).toEqual({ joins: 0, placed: true });
    expect(a).toMatchObject({ placed: true, x: 2 * s.cellW, y: 2 * s.cellH });
    // (3,2) lined up with the placed (2,2): it joins it and so is placed too.
    const b = setAt(s, 3, 2, 25, 25);
    expect(drop(s, b.group, SNAP).placed).toBe(true);
    expect(b.placed).toBe(true);
  });

  it('finishes when every piece is placed', () => {
    const s = puzzle();
    for (const p of s.pieces) {
      p.x = p.col * s.cellW + 5;
      p.y = p.row * s.cellH + 5;
    }
    expect(isComplete(s)).toBe(false);
    for (const p of s.pieces) if (!p.placed) drop(s, p.group, SNAP);
    expect(isComplete(s)).toBe(true);
    expect(s.order).toHaveLength(0);
  });
});

describe('contentRect (what Fit shows)', () => {
  it('is just the frame plus a small margin when no pieces are on the table', () => {
    const s = newPuzzle({ cols: 9, rows: 6 }, W, H, 42, 'tray');
    const r = contentRect(s, W, H, 90);
    expect(r.x).toBeCloseTo(-96);
    expect(r.w).toBeCloseTo(W + 192);
    expect(r.h).toBeCloseTo(H + 192);
  });

  it('grows to include loose pieces, tabs and all, but not placed or tray pieces', () => {
    const s = newPuzzle({ cols: 9, rows: 6 }, W, H, 42, 'tray');
    const p = s.pieces[0]!;
    p.tray = false;
    p.x = -800;
    p.y = 2000;
    const r = contentRect(s, W, H, 90);
    expect(r.x).toBeCloseTo(-800 - 90 - 96);
    expect(r.y + r.h).toBeCloseTo(2000 + s.cellH + 90 + 96);
  });

  it('scattered pieces start within 30% of the frame size round it', () => {
    const s = newPuzzle({ cols: 21, rows: 14 }, W, H, 7, 'scatter');
    for (const p of s.pieces) {
      expect(p.x).toBeGreaterThanOrEqual(-W * 0.3);
      expect(p.x + s.cellW).toBeLessThanOrEqual(W * 1.3);
      expect(p.y).toBeGreaterThanOrEqual(-H * 0.3);
      expect(p.y + s.cellH).toBeLessThanOrEqual(H * 1.3);
    }
  });
});
