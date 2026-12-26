import { describe, expect, it } from 'vitest';
import { clampView, fitView, toScreen, toWorld, zoomAt, zoomLimits } from '../src/render/view';
import { tableRect } from '../src/state/puzzle';

const table = tableRect(2400, 1600);

describe('view', () => {
  it('fit shows the whole table, centred', () => {
    const v = fitView(table, 1180, 640);
    const tl = toScreen(v, table.x, table.y);
    const br = toScreen(v, table.x + table.w, table.y + table.h);
    expect(Math.min(tl.x, tl.y)).toBeGreaterThanOrEqual(-1e-9);
    expect(br.x).toBeLessThanOrEqual(1180 + 1e-9);
    expect(br.y).toBeLessThanOrEqual(640 + 1e-9);
    expect(tl.x + br.x).toBeCloseTo(1180);
  });

  it('zooming keeps the point under the pointer still', () => {
    const v = fitView(table, 1180, 640);
    const l = zoomLimits(table, 1180, 640, 114);
    const before = toWorld(v, 300, 200);
    const z = zoomAt(v, 1.7, 300, 200, l);
    const after = toWorld(z, 300, 200);
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
  });

  it('zoom stops at its limits', () => {
    const v = fitView(table, 1180, 640);
    const l = zoomLimits(table, 1180, 640, 114);
    expect(l.min).toBeCloseTo(v.scale);
    expect(zoomAt(v, 0.1, 0, 0, l).scale).toBeCloseTo(l.min);
    expect(zoomAt(v, 1000, 0, 0, l).scale).toBeCloseTo(l.max);
    // 300 pieces: zooming in far enough makes a piece ~150 px wide.
    expect(l.max * 114).toBeGreaterThanOrEqual(149);
    expect(l.max).toBeLessThanOrEqual(2);
  });

  it('panning can’t lose the table off screen', () => {
    const v = fitView(table, 1180, 640);
    const c = clampView({ ...v, ox: v.ox + 1e5, oy: v.oy - 1e5 }, table, 1180, 640);
    const tl = toScreen(c, table.x, table.y);
    const br = toScreen(c, table.x + table.w, table.y + table.h);
    expect(tl.x).toBeLessThanOrEqual(1180 * 0.75 + 1e-6);
    expect(br.y).toBeGreaterThanOrEqual(640 * 0.25 - 1e-6);
  });
});
