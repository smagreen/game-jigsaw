import { gridFor, pieceCount, PIECE_TARGETS } from '../geometry/grid';
import { randomSeed } from '../geometry/rng';
import { makeShape, type PuzzleShape } from '../geometry/shapes';
import { drawTestPattern, TEST_IMAGE } from '../images/testPattern';
import { makeSprites, type PieceSprite } from '../render/pieces';
import { drawTable, type DrawExtras } from '../render/table';
import { fitView, toScreen, toWorld, type View } from '../render/view';
import {
  drop, groupPieces, isComplete, moveGroup, newPuzzle, raise, tableRect, type PuzzleState,
} from '../state/puzzle';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('table');
const ctx = canvas.getContext('2d')!;
const hitCtx = document.createElement('canvas').getContext('2d')!;

// Safari: stop pinch and double-tap from zooming the page.
for (const ev of ['gesturestart', 'gesturechange', 'dblclick']) {
  document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
}

const image = drawTestPattern();

interface Game {
  shape: PuzzleShape;
  state: PuzzleState;
  sprites: PieceSprite[];
}
let game: Game | null = null;
let view: View = { scale: 1, ox: 0, oy: 0 };
let cssW = 0, cssH = 0, dpr = 1;
const extras: DrawExtras = { dragging: null, glow: null, flash: 0 };

// ---- Starting a puzzle -----------------------------------------------------

function startPuzzle(target: number, seed = randomSeed()): void {
  const grid = gridFor(target, TEST_IMAGE.width / TEST_IMAGE.height);
  const shape = makeShape(grid, TEST_IMAGE.width, TEST_IMAGE.height, seed);
  const state = newPuzzle(grid, TEST_IMAGE.width, TEST_IMAGE.height, seed);
  game = { shape, state, sprites: makeSprites(shape, image) };
  extras.dragging = null;
  extras.glow = null;
  extras.flash = 0;
  $('title').textContent = TEST_IMAGE.title;
  $('done').hidden = true;
  resize();
  updateProgress();
}

let chosen = 150;
function openStart(): void {
  const aspect = TEST_IMAGE.width / TEST_IMAGE.height;
  const counts = $('counts');
  counts.replaceChildren(
    ...PIECE_TARGETS.map((n) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.target = String(n);
      b.setAttribute('aria-pressed', String(n === chosen));
      b.innerHTML = `${n}<small>${pieceCount(gridFor(n, aspect))} pieces</small>`;
      b.onclick = () => {
        chosen = n;
        for (const o of counts.querySelectorAll('button')) o.setAttribute('aria-pressed', String(o === b));
      };
      return b;
    }),
  );
  $('start-image').textContent = TEST_IMAGE.title;
  $('start-cancel').hidden = game === null;
  $('start').hidden = false;
}

$('new-btn').onclick = openStart;
$('done-new').onclick = openStart;
$('start-cancel').onclick = () => ($('start').hidden = true);
$('start-go').onclick = () => {
  $('start').hidden = true;
  startPuzzle(chosen);
};
$('done-admire').onclick = () => ($('done').hidden = true);

function updateProgress(): void {
  if (!game) return;
  const placed = game.state.pieces.filter((p) => p.placed).length;
  $('progress').textContent = `${placed} / ${game.state.pieces.length}`;
}

// ---- Layout and drawing --------------------------------------------------

function resize(): void {
  const r = canvas.getBoundingClientRect();
  dpr = window.devicePixelRatio || 1;
  cssW = r.width;
  cssH = r.height;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  if (game) view = fitView(tableRect(game.shape.width, game.shape.height), cssW, cssH);
  requestDraw();
}
window.addEventListener('resize', resize);

let drawQueued = false;
function requestDraw(): void {
  if (drawQueued) return;
  drawQueued = true;
  requestAnimationFrame(frame);
}
function frame(now: number): void {
  drawQueued = false;
  if (!game) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#2f3b33';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return;
  }
  drawTable(ctx, cssW, cssH, dpr, view, game.shape, game.state, game.sprites, extras, now);
  // Keep animating while a glow or the finish flash is fading.
  if ((extras.glow && now < extras.glow.until) || extras.flash > 0) requestDraw();
  if (flashStart !== null) {
    const t = (now - flashStart) / 700;
    extras.flash = t < 1 ? Math.sin(Math.PI * t) : 0;
    if (t >= 1) {
      flashStart = null;
      showDone();
    }
    requestDraw();
  }
}

let flashStart: number | null = null;
function showDone(): void {
  if (!game) return;
  $('done-text').textContent = `${TEST_IMAGE.title} · ${game.state.pieces.length} pieces`;
  $('done').hidden = false;
}

// ---- Dragging --------------------------------------------------------------

/** Snap distance in world px: about a fifth of a piece, never under ~14 screen px. */
function snapDistance(): number {
  const cell = Math.min(game!.state.cellW, game!.state.cellH);
  return Math.min(cell * 0.35, Math.max(cell * 0.22, 14 / view.scale));
}

/** The topmost loose group whose piece shape is under the point, if any. */
function groupAt(wx: number, wy: number): number | null {
  const { state, sprites, shape } = game!;
  const pad = shape.pad;
  for (let i = state.order.length - 1; i >= 0; i--) {
    const group = state.order[i]!;
    for (const p of groupPieces(state, group)) {
      const lx = wx - (p.x - pad), ly = wy - (p.y - pad);
      const sp = sprites[p.id]!;
      if (lx < 0 || ly < 0 || lx > sp.canvas.width || ly > sp.canvas.height) continue;
      if (hitCtx.isPointInPath(sp.path, lx, ly)) return group;
    }
  }
  return null;
}

let drag: { pointer: number; group: number; lastX: number; lastY: number } | null = null;

canvas.addEventListener('pointerdown', (e) => {
  if (!game || drag || !e.isPrimary) return;
  const r = canvas.getBoundingClientRect();
  const sx = e.clientX - r.left, sy = e.clientY - r.top;
  const w = toWorld(view, sx, sy);
  const group = groupAt(w.x, w.y);
  if (group === null) return;
  e.preventDefault();
  canvas.setPointerCapture(e.pointerId);
  raise(game.state, group);
  drag = { pointer: e.pointerId, group, lastX: sx, lastY: sy };
  extras.dragging = group;
  requestDraw();
});

canvas.addEventListener('pointermove', (e) => {
  if (!game || !drag || e.pointerId !== drag.pointer) return;
  const r = canvas.getBoundingClientRect();
  const sx = e.clientX - r.left, sy = e.clientY - r.top;
  moveGroup(game.state, drag.group, (sx - drag.lastX) / view.scale, (sy - drag.lastY) / view.scale);
  drag.lastX = sx;
  drag.lastY = sy;
  requestDraw();
});

function endDrag(e: PointerEvent): void {
  if (!game || !drag || e.pointerId !== drag.pointer) return;
  finishDrop(drag.group);
  drag = null;
}
canvas.addEventListener('pointerup', endDrag);
canvas.addEventListener('pointercancel', endDrag);

function finishDrop(group: number): void {
  const state = game!.state;
  const before = new Set(groupPieces(state, group).map((p) => p.id));
  const result = drop(state, group, snapDistance());
  extras.dragging = null;
  if (result.joins > 0 || result.placed) {
    // Glow the pieces that moved together: the dropped ones plus whatever they joined.
    const ids = [...before];
    const first = state.pieces[ids[0]!]!;
    const joined = first.placed ? [...before] : groupPieces(state, first.group).map((p) => p.id);
    extras.glow = { group: joined, until: performance.now() + 500 };
  }
  updateProgress();
  if (isComplete(state)) flashStart = performance.now();
  requestDraw();
}

// ---- Test hook (not in production builds) ------------------------------

if (import.meta.env.MODE !== 'production') {
  (window as unknown as Record<string, unknown>).__jigsaw = {
    start: (target: number, seed?: number) => startPuzzle(target, seed),
    get state() { return game?.state; },
    /** Screen (client) position of the centre of a piece's cell. */
    pieceCentre(id: number) {
      const p = game!.state.pieces[id]!;
      const r = canvas.getBoundingClientRect();
      const s = toScreen(view, p.x + game!.state.cellW / 2, p.y + game!.state.cellH / 2);
      return { x: s.x + r.left, y: s.y + r.top };
    },
    /** Screen position of the centre of a piece's true place in the frame. */
    homeCentre(id: number) {
      const p = game!.state.pieces[id]!;
      const r = canvas.getBoundingClientRect();
      const st = game!.state;
      const s = toScreen(view, (p.col + 0.5) * st.cellW, (p.row + 0.5) * st.cellH);
      return { x: s.x + r.left, y: s.y + r.top };
    },
    /** Drop every loose piece into place, as if the player had. */
    solveAll() {
      const st = game!.state;
      for (const p of st.pieces) {
        if (p.placed) continue;
        moveGroup(st, p.group, p.col * st.cellW - p.x, p.row * st.cellH - p.y);
        finishDrop(p.group);
      }
    },
  };
}

resize();
openStart();
