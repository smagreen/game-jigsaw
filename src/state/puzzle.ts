import type { Grid } from '../geometry/grid';
import { makeRng } from '../geometry/rng';

/**
 * Puzzle play state (spec §5): pure data plus pure-ish functions that change it.
 * World coordinates are image pixels; the frame's top-left is at (0, 0), so a
 * piece's true place is (col * cellW, row * cellH).
 */

export interface Piece {
  id: number;
  col: number;
  row: number;
  /** World position of the piece's cell top-left. */
  x: number;
  y: number;
  group: number;
  placed: boolean;
  /** In the tray, not on the table. Tray pieces are never in a group with others. */
  tray: boolean;
}

export type Layout = 'tray' | 'scatter';

export interface PuzzleState {
  grid: Grid;
  cellW: number;
  cellH: number;
  pieces: Piece[];
  layout: Layout;
  /** Loose group ids on the table, bottom to top. Placed pieces are drawn under all of them. */
  order: number[];
  /** Piece ids in the tray, left to right. */
  trayOrder: number[];
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The table: the frame plus a margin all round for loose pieces. */
export function tableRect(width: number, height: number): Rect {
  return marginRect(width, height, 0.5);
}

/** The frame grown by `m` × its own size on every side. */
function marginRect(width: number, height: number, m: number): Rect {
  return { x: -width * m, y: -height * m, w: width * (1 + 2 * m), h: height * (1 + 2 * m) };
}

/**
 * What "Fit" shows: the frame plus every loose piece on the table (tabs
 * included), with a small margin all round.
 */
export function contentRect(s: PuzzleState, width: number, height: number, pad: number): Rect {
  let x0 = 0, y0 = 0, x1 = width, y1 = height;
  for (const p of s.pieces) {
    if (p.tray || p.placed) continue;
    x0 = Math.min(x0, p.x - pad);
    y0 = Math.min(y0, p.y - pad);
    x1 = Math.max(x1, p.x + s.cellW + pad);
    y1 = Math.max(y1, p.y + s.cellH + pad);
  }
  const m = Math.max(width, height) * 0.04;
  return { x: x0 - m, y: y0 - m, w: x1 - x0 + 2 * m, h: y1 - y0 + 2 * m };
}

export function newPuzzle(
  grid: Grid, width: number, height: number, seed: number, layout: Layout = 'scatter',
): PuzzleState {
  const cellW = width / grid.cols;
  const cellH = height / grid.rows;
  const rng = makeRng(seed ^ 0x9e3779b9);
  // Scatter a little closer in than the table's edge, so the starting view is
  // bigger; the rest of the table is still there to spread pieces out.
  const scatter = marginRect(width, height, 0.3);
  const pieces: Piece[] = [];
  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      const id = pieces.length;
      const { x, y } = scatterPoint(rng, scatter, width, height, cellW, cellH);
      pieces.push({ id, col, row, x, y, group: id, placed: false, tray: layout === 'tray' });
    }
  }
  const shuffled = shuffle(pieces.map((p) => p.id), rng);
  return layout === 'tray'
    ? { grid, cellW, cellH, pieces, layout, order: [], trayOrder: shuffled }
    : { grid, cellW, cellH, pieces, layout, order: shuffled, trayOrder: [] };
}

/** A random spot on the table outside the frame (phase 1 has no tray yet). */
function scatterPoint(rng: () => number, t: Rect, w: number, h: number, cw: number, ch: number) {
  for (;;) {
    const x = t.x + rng() * (t.w - cw);
    const y = t.y + rng() * (t.h - ch);
    const overlapsFrame = x + cw > -cw * 0.2 && x < w + cw * 0.2 && y + ch > -ch * 0.2 && y < h + ch * 0.2;
    if (!overlapsFrame) return { x, y };
  }
}

function shuffle<T>(a: T[], rng: () => number): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export function groupPieces(s: PuzzleState, group: number): Piece[] {
  return s.pieces.filter((p) => p.group === group && !p.tray);
}

export function pieceAt(s: PuzzleState, col: number, row: number): Piece | undefined {
  if (col < 0 || row < 0 || col >= s.grid.cols || row >= s.grid.rows) return undefined;
  return s.pieces[row * s.grid.cols + col];
}

/** Bring a group to the top of the drawing order. */
export function raise(s: PuzzleState, group: number): void {
  s.order = s.order.filter((g) => g !== group);
  s.order.push(group);
}

export function moveGroup(s: PuzzleState, group: number, dx: number, dy: number): void {
  for (const p of s.pieces) {
    if (p.group === group) {
      p.x += dx;
      p.y += dy;
    }
  }
}

export interface DropResult {
  joins: number;
  placed: boolean;
}

const NEIGHBOURS: Array<[number, number]> = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * After a group is let go: join it to any correctly lined-up neighbour within
 * `snap` (world px), then lock it into the frame if it is within `snap` of its
 * true place. Joining a placed piece places the group too.
 */
export function drop(s: PuzzleState, group: number, snap: number): DropResult {
  let joins = 0;
  let placed = false;
  for (;;) {
    let best: { err: number; dx: number; dy: number; other: Piece } | undefined;
    for (const p of groupPieces(s, group)) {
      for (const [dc, dr] of NEIGHBOURS) {
        const q = pieceAt(s, p.col + dc, p.row + dr);
        if (!q || q.tray || q.group === group) continue;
        const dx = q.x - p.x - dc * s.cellW;
        const dy = q.y - p.y - dr * s.cellH;
        const err = Math.hypot(dx, dy);
        if (err <= snap && (!best || err < best.err)) best = { err, dx, dy, other: q };
      }
    }
    if (!best) break;
    moveGroup(s, group, best.dx, best.dy);
    const other = best.other;
    if (other.placed) {
      placeGroup(s, group);
      placed = true;
      joins++;
      break;
    }
    // Merge `group` into the other group, keeping the other group's id.
    for (const p of s.pieces) if (p.group === group) p.group = other.group;
    s.order = s.order.filter((g) => g !== group);
    group = other.group;
    raise(s, group);
    joins++;
  }
  if (!placed) {
    for (const p of groupPieces(s, group)) {
      const dx = p.col * s.cellW - p.x;
      const dy = p.row * s.cellH - p.y;
      if (Math.hypot(dx, dy) <= snap) {
        moveGroup(s, group, dx, dy);
        placeGroup(s, group);
        placed = true;
        break;
      }
    }
  }
  return { joins, placed };
}

/** Lock every piece of a group into its exact place in the frame. */
function placeGroup(s: PuzzleState, group: number): void {
  for (const p of s.pieces) {
    if (p.group !== group) continue;
    p.x = p.col * s.cellW;
    p.y = p.row * s.cellH;
    p.placed = true;
    p.group = -1;
  }
  s.order = s.order.filter((g) => g !== group);
}

/** Move a piece out of the tray onto the table, its cell top-left at (x, y), on top. */
export function takeFromTray(s: PuzzleState, id: number, x: number, y: number): void {
  const p = s.pieces[id]!;
  if (!p.tray) return;
  p.tray = false;
  p.x = x;
  p.y = y;
  p.group = id;
  s.trayOrder = s.trayOrder.filter((t) => t !== id);
  s.order.push(id);
}

/** Can this table group go back in the tray? Only a single loose piece can. */
export function canReturnToTray(s: PuzzleState, group: number): boolean {
  const ps = groupPieces(s, group);
  return ps.length === 1 && !ps[0]!.placed && !ps[0]!.tray;
}

/** Put a single loose piece back in the tray at position `index` of trayOrder. */
export function returnToTray(s: PuzzleState, group: number, index: number): boolean {
  if (!canReturnToTray(s, group)) return false;
  const p = groupPieces(s, group)[0]!;
  p.tray = true;
  s.order = s.order.filter((g) => g !== group);
  const i = Math.max(0, Math.min(index, s.trayOrder.length));
  s.trayOrder.splice(i, 0, p.id);
  return true;
}

export function isComplete(s: PuzzleState): boolean {
  return s.pieces.every((p) => p.placed);
}
