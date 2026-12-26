import { describe, expect, it } from 'vitest';
import {
  clampScroll, insertAt, maxScroll, pageSize, slotAt, slotLeft, trayLayout, viewport,
} from '../src/render/trayLayout';
import {
  canReturnToTray, drop, newPuzzle, pieceAt, returnToTray, takeFromTray,
} from '../src/state/puzzle';

const t = trayLayout(1180, 760); // iPad landscape, less the top bar

describe('tray layout', () => {
  it('finds the slot under a point, and nothing in gaps or button areas', () => {
    const c = slotLeft(t, 3, 0) + t.slot / 2;
    expect(slotAt(t, 20, 0, c)).toBe(3);
    expect(slotAt(t, 20, 0, slotLeft(t, 3, 0) + t.slot + t.gap / 2)).toBe(-1);
    expect(slotAt(t, 20, 0, 10)).toBe(-1); // under the ◀ button
    expect(slotAt(t, 2, 0, slotLeft(t, 5, 0) + 5)).toBe(-1); // past the end
  });

  it('follows the scroll', () => {
    const s = 3 * (t.slot + t.gap);
    expect(slotAt(t, 20, s, slotLeft(t, 3, 0) + t.slot / 2)).toBe(6);
  });

  it('inserts at the slot a piece is dropped on', () => {
    expect(insertAt(t, 10, 0, slotLeft(t, 0, 0) + 2)).toBe(0);
    expect(insertAt(t, 10, 0, slotLeft(t, 4, 0) + t.slot / 2)).toBe(4);
    expect(insertAt(t, 10, 0, 5000)).toBe(10);
    expect(insertAt(t, 10, 0, 0)).toBe(0);
  });

  it('scroll stops at both ends', () => {
    expect(maxScroll(t, 3)).toBe(0);
    const n = 100;
    expect(maxScroll(t, n)).toBeCloseTo(n * (t.slot + t.gap) + t.gap - viewport(t));
    expect(clampScroll(t, n, -50)).toBe(0);
    expect(clampScroll(t, n, 1e9)).toBe(maxScroll(t, n));
    expect(pageSize(t)).toBeGreaterThan(0);
    expect(pageSize(t)).toBeLessThan(viewport(t));
  });
});

describe('tray state', () => {
  it('a tray puzzle starts with every piece in the tray, none on the table', () => {
    const s = newPuzzle({ cols: 9, rows: 6 }, 2400, 1600, 1, 'tray');
    expect(s.trayOrder).toHaveLength(54);
    expect(new Set(s.trayOrder).size).toBe(54);
    expect(s.order).toHaveLength(0);
    expect(s.pieces.every((p) => p.tray)).toBe(true);
  });

  it('takes a piece out and puts it back where asked', () => {
    const s = newPuzzle({ cols: 9, rows: 6 }, 2400, 1600, 1, 'tray');
    const id = s.trayOrder[5]!;
    takeFromTray(s, id, -500, -500);
    expect(s.trayOrder).not.toContain(id);
    expect(s.order).toEqual([id]);
    expect(s.pieces[id]).toMatchObject({ tray: false, x: -500, y: -500 });
    expect(returnToTray(s, id, 2)).toBe(true);
    expect(s.trayOrder[2]).toBe(id);
    expect(s.order).toHaveLength(0);
  });

  it('pieces in the tray never join, and joined groups cannot go back', () => {
    const s = newPuzzle({ cols: 9, rows: 6 }, 2400, 1600, 1, 'tray');
    const a = pieceAt(s, 2, 2)!;
    const b = pieceAt(s, 3, 2)!;
    takeFromTray(s, a.id, -900, -700);
    // b is still in the tray, sitting at exactly the right spot: no join.
    b.x = a.x + s.cellW;
    b.y = a.y;
    expect(drop(s, a.group, 50).joins).toBe(0);
    takeFromTray(s, b.id, a.x + s.cellW + 10, a.y);
    expect(drop(s, b.group, 50).joins).toBe(1);
    expect(canReturnToTray(s, a.group)).toBe(false);
    expect(returnToTray(s, a.group, 0)).toBe(false);
  });
});
