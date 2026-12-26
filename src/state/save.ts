import { gridFor, pieceCount } from '../geometry/grid';
import type { Layout, Piece, PuzzleState } from './puzzle';

/**
 * The one save slot (spec §7). Pure: turns a game into plain JSON-able data and
 * back, checking everything on the way in, so a damaged or out-of-date save is
 * refused rather than crashing the game.
 */

export const SAVE_KEY = 'jigsaw.save.v1';
export const BROKEN_KEY = 'jigsaw.save.broken';
const VERSION = 1;

/** Where the table view was: the world point at the centre, and the zoom. */
export interface SavedView {
  cx: number;
  cy: number;
  scale: number;
}

export interface SaveMeta {
  imageId: string;
  target: number;
  seed: number;
  layout: Layout;
}

export interface SaveData extends SaveMeta {
  v: number;
  cols: number;
  rows: number;
  /** Per piece, in id order: [x, y, group, where] with where 0 = table, 1 = tray, 2 = placed. */
  pieces: Array<[number, number, number, number]>;
  order: number[];
  trayOrder: number[];
  view: SavedView | null;
  timeMs: number;
}

export interface Loaded {
  meta: SaveMeta;
  state: PuzzleState;
  view: SavedView | null;
  timeMs: number;
}

const round = (n: number) => Math.round(n * 10) / 10;

export function toSave(meta: SaveMeta, s: PuzzleState, view: SavedView | null, timeMs: number): SaveData {
  return {
    v: VERSION,
    ...meta,
    cols: s.grid.cols,
    rows: s.grid.rows,
    pieces: s.pieces.map((p) => [round(p.x), round(p.y), p.group, p.placed ? 2 : p.tray ? 1 : 0]),
    order: [...s.order],
    trayOrder: [...s.trayOrder],
    view: view && { cx: round(view.cx), cy: round(view.cy), scale: view.scale },
    timeMs: Math.round(timeMs),
  };
}

/** The image a save refers to: its size decides the grid and the cell size. */
export interface ImageInfo {
  width: number;
  height: number;
}

class BadSave extends Error {}
function check(ok: unknown, why: string): asserts ok {
  if (!ok) throw new BadSave(why);
}
const isInt = (n: unknown): n is number => Number.isInteger(n);
const isNum = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/**
 * Rebuild a game from saved data. Returns an error message instead if the save
 * is damaged, from another version, or for an image we no longer have.
 */
export function fromSave(raw: unknown, findImage: (id: string) => ImageInfo | undefined): Loaded | string {
  try {
    const d = raw as Partial<SaveData>;
    check(d && typeof d === 'object', 'not an object');
    check(d.v === VERSION, `version ${String(d.v)}`);
    check(typeof d.imageId === 'string', 'no image id');
    const image = findImage(d.imageId);
    check(image, `unknown image ${d.imageId}`);
    check(isInt(d.target) && isInt(d.seed) && (d.layout === 'tray' || d.layout === 'scatter'), 'bad meta');
    const grid = gridFor(d.target, image.width / image.height);
    check(d.cols === grid.cols && d.rows === grid.rows, 'grid does not match image');
    const n = pieceCount(grid);
    check(Array.isArray(d.pieces) && d.pieces.length === n, 'wrong number of pieces');
    check(Array.isArray(d.order) && Array.isArray(d.trayOrder), 'no order');

    const cellW = image.width / grid.cols;
    const cellH = image.height / grid.rows;
    const pieces: Piece[] = d.pieces.map((e, id) => {
      check(Array.isArray(e) && e.length === 4, `piece ${id}`);
      const [x, y, group, where] = e;
      check(isNum(x) && isNum(y) && isInt(group) && (where === 0 || where === 1 || where === 2), `piece ${id}`);
      return {
        id, col: id % grid.cols, row: Math.floor(id / grid.cols),
        x, y, group: where === 2 ? -1 : group, placed: where === 2, tray: where === 1,
      };
    });

    // Tray: exactly the tray pieces, each once; tray pieces are always alone.
    const trayIds = pieces.filter((p) => p.tray).map((p) => p.id);
    check(sameSet(d.trayOrder, trayIds), 'tray order does not match the tray');
    for (const p of pieces) if (p.tray) check(p.group === p.id, `tray piece ${p.id} in a group`);
    check(d.layout === 'tray' || trayIds.length === 0, 'tray pieces in a scattered game');

    // Table: every loose group listed once, and each group named after one of its pieces.
    const groups = new Set(pieces.filter((p) => !p.tray && !p.placed).map((p) => p.group));
    check(sameSet(d.order, [...groups]), 'table order does not match the groups');
    for (const g of groups) check(pieces[g] && pieces[g]!.group === g && !pieces[g]!.tray, `group ${g}`);

    // Placed pieces sit exactly in their place.
    for (const p of pieces) {
      if (p.placed) {
        p.x = p.col * cellW;
        p.y = p.row * cellH;
      }
    }

    let view: SavedView | null = null;
    if (d.view) {
      check(isNum(d.view.cx) && isNum(d.view.cy) && isNum(d.view.scale) && d.view.scale > 0, 'bad view');
      view = { cx: d.view.cx, cy: d.view.cy, scale: d.view.scale };
    }
    check(isNum(d.timeMs) && d.timeMs >= 0, 'bad time');

    return {
      meta: { imageId: d.imageId, target: d.target, seed: d.seed, layout: d.layout },
      state: { grid, cellW, cellH, pieces, layout: d.layout, order: [...d.order], trayOrder: [...d.trayOrder] },
      view,
      timeMs: d.timeMs,
    };
  } catch (e) {
    if (e instanceof BadSave) return e.message;
    return `unreadable: ${String(e)}`;
  }
}

function sameSet(list: unknown[], ids: number[]): boolean {
  if (list.length !== ids.length) return false;
  const want = new Set(ids);
  const seen = new Set<unknown>();
  for (const v of list) {
    if (!want.has(v as number) || seen.has(v)) return false;
    seen.add(v);
  }
  return true;
}
