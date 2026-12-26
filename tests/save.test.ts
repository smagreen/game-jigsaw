import { describe, expect, it } from 'vitest';
import { gridFor } from '../src/geometry/grid';
import { drop, newPuzzle, pieceAt, takeFromTray, type PuzzleState } from '../src/state/puzzle';
import { fromSave, toSave, type SaveMeta } from '../src/state/save';

const IMG = { width: 2400, height: 1600 };
const find = (id: string) => (id === 'test-pattern' ? IMG : undefined);

function midGame(): { meta: SaveMeta; s: PuzzleState } {
  const meta: SaveMeta = { imageId: 'test-pattern', target: 50, seed: 77, layout: 'tray' };
  const s = newPuzzle(gridFor(50, 1.5), IMG.width, IMG.height, 77, 'tray');
  // Two pieces placed, two joined on the table, one loose, the rest in the tray.
  const a = pieceAt(s, 0, 0)!, b = pieceAt(s, 1, 0)!;
  takeFromTray(s, a.id, 3, -2);
  drop(s, a.id, 50);
  takeFromTray(s, b.id, s.cellW + 1, 1);
  drop(s, b.id, 50);
  const c = pieceAt(s, 4, 4)!, d = pieceAt(s, 5, 4)!, e = pieceAt(s, 7, 2)!;
  takeFromTray(s, c.id, -900, -700);
  takeFromTray(s, d.id, -900 + s.cellW + 5, -703);
  drop(s, d.id, 50);
  takeFromTray(s, e.id, 2500, 1700);
  return { meta, s };
}

const roundTrip = (data: unknown) => JSON.parse(JSON.stringify(data));

describe('save and load', () => {
  it('a game comes back exactly as it was', () => {
    const { meta, s } = midGame();
    const view = { cx: 1200, cy: 800, scale: 0.42 };
    const loaded = fromSave(roundTrip(toSave(meta, s, view, 123456)), find);
    if (typeof loaded === 'string') throw new Error(loaded);
    expect(loaded.meta).toEqual(meta);
    expect(loaded.view).toEqual(view);
    expect(loaded.timeMs).toBe(123456);
    expect(loaded.state.trayOrder).toEqual(s.trayOrder);
    expect(loaded.state.order).toEqual(s.order);
    expect(loaded.state.pieces.map((p) => [p.group, p.placed, p.tray])).toEqual(
      s.pieces.map((p) => [p.group, p.placed, p.tray]),
    );
    for (const [i, p] of loaded.state.pieces.entries()) {
      expect(p.x).toBeCloseTo(s.pieces[i]!.x, 1);
      expect(p.y).toBeCloseTo(s.pieces[i]!.y, 1);
    }
    expect(loaded.state.pieces.filter((p) => p.placed)).toHaveLength(2);
  });

  it('is small: a 300-piece game fits in about 15 KB', () => {
    const s = newPuzzle(gridFor(300, 1.5), IMG.width, IMG.height, 5, 'scatter');
    const json = JSON.stringify(toSave({ imageId: 'test-pattern', target: 300, seed: 5, layout: 'scatter' }, s, null, 0));
    expect(json.length).toBeLessThan(15_000);
  });

  it('refuses damaged, old or unknown saves with a reason, never throws', () => {
    const { meta, s } = midGame();
    const good = roundTrip(toSave(meta, s, null, 0));
    const cases: Array<[string, (d: any) => unknown]> = [
      ['null', () => null],
      ['a string', () => 'hello'],
      ['another version', (d) => ({ ...d, v: 2 })],
      ['an unknown image', (d) => ({ ...d, imageId: 'gone' })],
      ['a grid for another count', (d) => ({ ...d, target: 100 })],
      ['a missing piece', (d) => ({ ...d, pieces: d.pieces.slice(1) })],
      ['a bad number', (d) => { d.pieces[3][0] = 'x'; return d }],
      ['a tray piece missing from the tray', (d) => ({ ...d, trayOrder: d.trayOrder.slice(1) })],
      ['a tray piece listed twice', (d) => ({ ...d, trayOrder: [...d.trayOrder.slice(1), d.trayOrder[2]] })],
      ['a table group missing from the order', (d) => ({ ...d, order: [] })],
      ['a negative time', (d) => ({ ...d, timeMs: -1 })],
    ];
    for (const [name, damage] of cases) {
      const r = fromSave(damage(roundTrip(good)), find);
      expect(typeof r, name).toBe('string');
    }
  });

  it('puts placed pieces exactly in place even if the save rounded them', () => {
    const { meta, s } = midGame();
    const data = roundTrip(toSave(meta, s, null, 0));
    const placedId = s.pieces.find((p) => p.placed)!.id;
    data.pieces[placedId][0] += 0.3;
    const loaded = fromSave(data, find);
    if (typeof loaded === 'string') throw new Error(loaded);
    const p = loaded.state.pieces[placedId]!;
    expect(p.x).toBe(p.col * loaded.state.cellW);
  });
});
