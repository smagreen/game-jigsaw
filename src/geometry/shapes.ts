import { makeRng, uniform, type Rng } from './rng';
import type { Grid } from './grid';

/**
 * Piece outlines (spec §3.2). Every internal edge is one curve shared by the two
 * pieces either side of it, so neighbours always fit exactly. All coordinates are
 * in image pixels.
 */

export interface Pt {
  x: number;
  y: number;
}

/** Random shape of one internal edge. */
export interface EdgeParams {
  flip: boolean; // which side the tab sticks out of
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
}

export interface PuzzleShape {
  grid: Grid;
  width: number; // image width, px
  height: number;
  cellW: number;
  cellH: number;
  /** Margin around a cell that a tab can reach into, px. */
  pad: number;
  /** horizontal[row][col]: edge along the top of row `row` (rows 1..rows-1). */
  horizontal: EdgeParams[][];
  /** vertical[col][row]: edge along the left of column `col` (cols 1..cols-1). */
  vertical: EdgeParams[][];
}

const TAB = 0.1; // tab size, relative to cell size
const JITTER = 0.04;
/** Furthest a tab reaches past the cell edge, relative to cell size. */
export const TAB_REACH = 3 * TAB + JITTER;

function edgeParams(rng: Rng): EdgeParams {
  const j = () => uniform(rng, -JITTER, JITTER);
  return { flip: rng() < 0.5, a: j(), b: j(), c: j(), d: j(), e: j() };
}

export function makeShape(grid: Grid, width: number, height: number, seed: number): PuzzleShape {
  const rng = makeRng(seed);
  const horizontal: EdgeParams[][] = [];
  for (let r = 0; r <= grid.rows; r++) {
    horizontal.push(Array.from({ length: grid.cols }, () => edgeParams(rng)));
  }
  const vertical: EdgeParams[][] = [];
  for (let c = 0; c <= grid.cols; c++) {
    vertical.push(Array.from({ length: grid.rows }, () => edgeParams(rng)));
  }
  const cellW = width / grid.cols;
  const cellH = height / grid.rows;
  return {
    grid, width, height, cellW, cellH,
    pad: Math.ceil(Math.max(cellW, cellH) * TAB_REACH) + 4,
    horizontal, vertical,
  };
}

/**
 * The 10 points (start, then 3 cubic Béziers) of a tab edge, in (u, v): u runs
 * along the edge 0..1, v is perpendicular, as a fraction of the cell size.
 */
function tabPoints(p: EdgeParams): Array<[number, number]> {
  const t = TAB;
  const s = p.flip ? -1 : 1;
  const raw: Array<[number, number]> = [
    [0, 0],
    [0.2, p.a],
    [0.5 + p.b + p.d, -t + p.c],
    [0.5 - t + p.b, t + p.c],
    [0.5 - 2 * t + p.b - p.d, 3 * t + p.c],
    [0.5 + 2 * t + p.b - p.d, 3 * t + p.c],
    [0.5 + t + p.b, t + p.c],
    [0.5 + p.b + p.d, -t + p.c],
    [0.8, p.e],
    [1, 0],
  ];
  return raw.map(([u, v]) => [u, v * s]);
}

/**
 * Points of an edge in image px, in its forward direction: horizontal edges run
 * left to right, vertical edges top to bottom. A border edge is a straight line,
 * given as 10 points too, so every edge has the same layout.
 */
export function edgePoints(shape: PuzzleShape, kind: 'h' | 'v', line: number, index: number): Pt[] {
  const { cellW, cellH, grid } = shape;
  const border = kind === 'h' ? line === 0 || line === grid.rows : line === 0 || line === grid.cols;
  const params = kind === 'h' ? shape.horizontal[line]![index]! : shape.vertical[line]![index]!;
  const uv: Array<[number, number]> = border
    ? [0, 1 / 9, 2 / 9, 3 / 9, 4 / 9, 5 / 9, 6 / 9, 7 / 9, 8 / 9, 1].map((u) => [u, 0])
    : tabPoints(params);
  return uv.map(([u, v]) =>
    kind === 'h'
      ? { x: (index + u) * cellW, y: line * cellH + v * cellH }
      : { x: line * cellW + v * cellW, y: (index + u) * cellH },
  );
}

export interface Outline {
  /** Four edges in clockwise order (top, right, bottom, left), each 10 points. */
  edges: [Pt[], Pt[], Pt[], Pt[]];
}

export function pieceOutline(shape: PuzzleShape, col: number, row: number): Outline {
  const top = edgePoints(shape, 'h', row, col);
  const right = edgePoints(shape, 'v', col + 1, row);
  const bottom = edgePoints(shape, 'h', row + 1, col).reverse();
  const left = edgePoints(shape, 'v', col, row).reverse();
  return { edges: [top, right, bottom, left] };
}

export function isBorderEdge(shape: PuzzleShape, col: number, row: number, side: 0 | 1 | 2 | 3): boolean {
  const { cols, rows } = shape.grid;
  return side === 0 ? row === 0 : side === 1 ? col === cols - 1 : side === 2 ? row === rows - 1 : col === 0;
}

export function isEdgePiece(shape: PuzzleShape, col: number, row: number): boolean {
  return ([0, 1, 2, 3] as const).some((s) => isBorderEdge(shape, col, row, s));
}

/** Trace the outline onto a canvas path (CanvasRenderingContext2D or Path2D). */
export function traceOutline(
  o: Outline,
  path: { moveTo(x: number, y: number): void; bezierCurveTo(...a: number[]): void; closePath(): void },
  dx = 0,
  dy = 0,
): void {
  const first = o.edges[0][0]!;
  path.moveTo(first.x + dx, first.y + dy);
  for (const e of o.edges) {
    for (let i = 1; i < 10; i += 3) {
      const [p1, p2, p3] = [e[i]!, e[i + 1]!, e[i + 2]!];
      path.bezierCurveTo(p1.x + dx, p1.y + dy, p2.x + dx, p2.y + dy, p3.x + dx, p3.y + dy);
    }
  }
  path.closePath();
}
