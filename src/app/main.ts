import { gridFor, pieceCount, PIECE_TARGETS } from '../geometry/grid';
import { randomSeed } from '../geometry/rng';
import { isEdgePiece, makeShape, type PuzzleShape } from '../geometry/shapes';
import { drawTestPattern } from '../images/testPattern';
import {
  CATEGORIES, creditLine, findPicture, inCategory, LIBRARY, loadPicture, testPicture, type Picture,
} from '../images/library';
import { makeSprites, type PieceSprite } from '../render/pieces';
import { drawScene, type SceneExtras, type TrayView } from '../render/scene';
import {
  clampScroll, inTray, insertAt, pageSize, slotAt, slotLeft, trayLayout, type TrayLayout,
} from '../render/trayLayout';
import { clampView, fitView, toScreen, toWorld, zoomAt, zoomLimits, type View } from '../render/view';
import {
  canReturnToTray, contentRect, drop, groupPieces, isComplete, moveGroup, newPuzzle, raise, returnToTray,
  tableRect, takeFromTray, type Layout, type PuzzleState,
} from '../state/puzzle';
import { BROKEN_KEY, fromSave, SAVE_KEY, toSave, type Loaded, type SaveMeta } from '../state/save';
import { makeReferencePanel } from './reference';
import { setUpFullscreen } from './fullscreen';
import { chime, click, setSound, unlockSound } from './sound';
import { formatTime } from './time';
import { applyTheme, DEFAULT_THEME, THEMES, themeById } from './themes';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('table');
const ctx = canvas.getContext('2d')!;
const hitCtx = document.createElement('canvas').getContext('2d')!;

// Safari: stop pinch and double-tap from zooming the page.
for (const ev of ['gesturestart', 'gesturechange', 'dblclick']) {
  document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
}

// The picture being made, and its decoded image.
let picture: Picture = testPicture();
let image: CanvasImageSource = drawTestPattern();

// ---- Settings (kept between visits) ---------------------------------------

interface Settings {
  layout: Layout;
  ghost: boolean;
  theme: string;
  category: string;
  sound: boolean;
  timer: boolean;
}
const SETTINGS_KEY = 'jigsaw.settings';
function loadSettings(): Settings {
  const d: Settings = { layout: 'tray', ghost: false, theme: DEFAULT_THEME, category: CATEGORIES[0]!.id, sound: true, timer: false };
  try {
    const raw = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<Settings>;
    return {
      layout: raw.layout === 'scatter' ? 'scatter' : d.layout,
      ghost: raw.ghost === true,
      sound: raw.sound !== false,
      timer: raw.timer === true,
      theme: typeof raw.theme === 'string' ? themeById(raw.theme).id : d.theme,
      category: CATEGORIES.some((c) => c.id === raw.category) ? raw.category! : d.category,
    };
  } catch {
    return d;
  }
}
const settings = loadSettings();
setSound(settings.sound);
function saveSettings(): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage full or blocked: settings just won't be remembered.
  }
}

// ---- Game state -------------------------------------------------------------

interface Game {
  meta: SaveMeta;
  shape: PuzzleShape;
  state: PuzzleState;
  sprites: PieceSprite[];
}
let game: Game | null = null;
let view: View = { scale: 1, ox: 0, oy: 0 };
let fitted = true; // view is "whole table fits": keep it so on resize
let cssW = 0, cssH = 0, dpr = 1;
const extras: SceneExtras = { dragging: null, glow: null, flash: 0, ghost: null, palette: applyTheme(settings.theme) };

let tray: TrayLayout = trayLayout(0, 0);
let edgesOnly = false;
let trayScroll = 0;
let trayVel = 0; // px per ms, for momentum after a swipe
let trayTarget: number | null = null; // eased scroll after ◀ / ▶
let trayGap: number | null = null; // open slot while a piece is carried over the tray

const hasTray = () => game?.state.layout === 'tray';
const areaH = () => (hasTray() ? tray.top : cssH);

function visibleTray(): number[] {
  if (!game) return [];
  const { state, shape } = game;
  if (!edgesOnly) return state.trayOrder;
  return state.trayOrder.filter((id) => {
    const p = state.pieces[id]!;
    return isEdgePiece(shape, p.col, p.row);
  });
}

/** trayOrder index for a drop at visible index `i` (the Edges filter hides some). */
function trayIndexFor(i: number): number {
  const state = game!.state;
  const vis = visibleTray();
  if (i < vis.length) return state.trayOrder.indexOf(vis[i]!);
  return vis.length ? state.trayOrder.indexOf(vis[vis.length - 1]!) + 1 : state.trayOrder.length;
}

// ---- Starting a puzzle -----------------------------------------------------

/** Start a new puzzle from a picture whose image is already loaded. */
function startPuzzle(
  pic: Picture, img: CanvasImageSource, target: number, seed = randomSeed(), layout: Layout = settings.layout,
): void {
  const grid = gridFor(target, pic.width / pic.height);
  const state = newPuzzle(grid, pic.width, pic.height, seed, layout);
  begin(pic, img, { imageId: pic.id, target, seed, layout }, state, null, 0);
  saveNow();
}

/** Load a picture's image, showing "Getting the picture ready" if it takes a moment. */
let loadingFor = 0;
async function fetchPicture(pic: Picture): Promise<CanvasImageSource | null> {
  const ticket = ++loadingFor;
  const slow = window.setTimeout(() => ($('loading').hidden = false), 150);
  try {
    const img = await loadPicture(pic);
    return ticket === loadingFor ? img : null; // a later choice wins
  } catch {
    if (ticket === loadingFor) toast("Couldn't load that picture. Check the connection and try again.");
    return null;
  } finally {
    clearTimeout(slow);
    if (ticket === loadingFor) $('loading').hidden = true;
  }
}

async function startWith(pic: Picture, target: number): Promise<void> {
  const img = await fetchPicture(pic);
  if (img) startPuzzle(pic, img, target);
  else openPicker();
}

function begin(
  pic: Picture, img: CanvasImageSource, meta: SaveMeta, state: PuzzleState, saved: Loaded['view'], timeMs: number,
): void {
  picture = pic;
  image = img;
  const shape = makeShape(state.grid, pic.width, pic.height, meta.seed);
  game = { meta, shape, state, sprites: makeSprites(shape, image) };
  playedMs = timeMs;
  tickFrom = performance.now();
  extras.dragging = null;
  extras.glow = null;
  extras.flash = 0;
  gesture = { kind: 'none' };
  trayScroll = 0;
  trayVel = 0;
  trayTarget = null;
  edgesOnly = false;
  $('title').textContent = pic.title;
  $('done').hidden = true;
  for (const id of ['picker', 'start', 'credits', 'paused']) $(id).hidden = true;
  paused = false;
  reference.setImage(image, pic.width, pic.height);
  fitted = saved === null;
  resize();
  if (saved) {
    // Put the saved centre point back in the middle, at the saved zoom.
    const l = limits();
    const scale = Math.min(l.max, Math.max(l.min, saved.scale));
    view = clampView(
      { scale, ox: cssW / 2 - saved.cx * scale, oy: areaH() / 2 - saved.cy * scale }, table(), cssW, areaH(),
    );
  }
  updateUi();
}

// ---- Saving (spec §7) -------------------------------------------------------

let playedMs = 0; // time spent with this puzzle on screen
let tickFrom = 0; // when the current stretch of play started
let saveTimer: number | null = null;
let lastSave = 0;

let paused = false; // the timer's pause button

function timePlayed(): number {
  const running = game && !isComplete(game.state) && !paused && document.visibilityState === 'visible';
  return playedMs + (running ? performance.now() - tickFrom : 0);
}

/** Save soon: at most once a second, and always after the latest change. */
function saveSoon(): void {
  if (saveTimer !== null) return;
  const wait = Math.max(0, 1000 - (performance.now() - lastSave));
  saveTimer = window.setTimeout(saveNow, wait);
}

function saveNow(): void {
  if (saveTimer !== null) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  if (!game) return;
  lastSave = performance.now();
  try {
    if (isComplete(game.state)) {
      localStorage.removeItem(SAVE_KEY); // nothing left to resume
      return;
    }
    const c = toWorld(view, cssW / 2, areaH() / 2);
    const data = toSave(game.meta, game.state, { cx: c.x, cy: c.y, scale: view.scale }, timePlayed());
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    toast("Couldn't save your progress on this device (storage is full or blocked).");
  }
}

/** Open the saved game if there is a good one. A bad one is set aside, not lost. */
async function tryResume(): Promise<boolean> {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(SAVE_KEY);
  } catch {
    return false;
  }
  if (raw === null) return false;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = undefined;
  }
  const loaded = fromSave(parsed, findPicture);
  if (typeof loaded === 'string') {
    try {
      localStorage.setItem(BROKEN_KEY, raw);
      localStorage.removeItem(SAVE_KEY);
    } catch {
      // Nothing more we can do; the picker opens either way.
    }
    console.warn(`Saved puzzle not loaded: ${loaded}`);
    toast("Your saved puzzle couldn't be opened, so it has been put aside. Pick a new one.");
    return false;
  }
  const pic = findPicture(loaded.meta.imageId)!;
  const img = await fetchPicture(pic);
  if (!img) return false; // offline? the save is kept for next time
  begin(pic, img, loaded.meta, loaded.state, loaded.view, loaded.timeMs);
  return true;
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    playedMs = timePlayed();
    saveNow();
  } else {
    tickFrom = performance.now();
  }
});
window.addEventListener('pagehide', () => saveNow());

let toastTimer: number | null = null;
function toast(text: string): void {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  if (toastTimer !== null) clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => (t.hidden = true), 6000);
}

// ---- Choosing a picture (spec §6.1) ---------------------------------------------

const inProgress = () => game !== null && !isComplete(game.state);

function openPicker(): void {
  showCategory(settings.category);
  const cont = $('continue');
  cont.hidden = !inProgress();
  if (game && inProgress()) {
    const st = game.state;
    $<HTMLImageElement>('continue-thumb').src = picture.thumb || '';
    $('continue-title').textContent = picture.title;
    const placed = st.pieces.filter((p) => p.placed).length;
    $('continue-progress').textContent = `${placed} of ${st.pieces.length} pieces in place`;
  }
  $('picker-close').hidden = game === null;
  $('start').hidden = true;
  $('done').hidden = true;
  $('picker').hidden = false;
}

function showCategory(id: string): void {
  settings.category = id;
  saveSettings();
  const tabs = $('cats');
  tabs.replaceChildren(
    ...CATEGORIES.map((c) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.dataset.category = c.id;
      b.setAttribute('aria-selected', String(c.id === id));
      b.textContent = c.name;
      b.onclick = () => showCategory(c.id);
      return b;
    }),
  );
  $('grid').replaceChildren(
    ...inCategory(id).map((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.picture = p.id;
      const img = document.createElement('img');
      img.src = p.thumb;
      img.alt = '';
      img.loading = 'lazy';
      img.width = 480;
      img.height = 320;
      const t = document.createElement('span');
      t.textContent = p.title;
      b.append(img, t);
      b.onclick = () => openStart(p);
      return b;
    }),
  );
  $('grid').scrollTop = 0;
}

$('picker-close').onclick = () => ($('picker').hidden = true);
$('continue-btn').onclick = () => ($('picker').hidden = true);

function showCredits(): void {
  $('credits-list').replaceChildren(
    ...LIBRARY.map((p) => {
      const li = document.createElement('li');
      const t = document.createElement('strong');
      t.textContent = p.title;
      li.append(t, document.createTextNode(`${p.creator} · `));
      const lic = p.licenceUrl ? document.createElement('a') : document.createElement('span');
      lic.textContent = p.licence;
      if (lic instanceof HTMLAnchorElement) {
        lic.href = p.licenceUrl;
        lic.target = '_blank';
        lic.rel = 'noopener';
      }
      const src = document.createElement('a');
      src.href = p.sourcePage;
      src.target = '_blank';
      src.rel = 'noopener';
      src.textContent = 'source';
      li.append(lic, document.createTextNode(' · '), src);
      return li;
    }),
  );
  $('credits').hidden = false;
}
$('picker-credits').onclick = showCredits;
$('settings-credits').onclick = showCredits;
$('credits-close').onclick = () => ($('credits').hidden = true);

let chosen = 150;
let choice: Picture = testPicture();
function openStart(pic: Picture = choice): void {
  choice = pic;
  const aspect = pic.width / pic.height;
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
  showLayoutChoice();
  $('start-image').textContent = pic.title;
  $('start-credit').textContent = creditLine(pic);
  const prev = $<HTMLImageElement>('start-preview');
  prev.hidden = !pic.thumb;
  if (pic.thumb) prev.src = pic.thumb;
  $('picker').hidden = true;
  $('start').hidden = false;
}
function showLayoutChoice(): void {
  for (const b of $('layouts').querySelectorAll<HTMLButtonElement>('button')) {
    b.setAttribute('aria-pressed', String(b.dataset.layout === settings.layout));
  }
}
for (const b of $('layouts').querySelectorAll<HTMLButtonElement>('button')) {
  b.onclick = () => {
    settings.layout = b.dataset.layout === 'scatter' ? 'scatter' : 'tray';
    saveSettings();
    showLayoutChoice();
  };
}

$('new-btn').onclick = openPicker;
$('done-new').onclick = openPicker;
$('start-cancel').onclick = openPicker;
$('start-go').onclick = () => {
  if (inProgress()) {
    $('replace').hidden = false; // ask first: this would lose the puzzle in progress
    return;
  }
  $('start').hidden = true;
  void startWith(choice, chosen);
};
$('replace-keep').onclick = () => {
  $('replace').hidden = true;
  $('start').hidden = true;
};
$('replace-go').onclick = () => {
  $('replace').hidden = true;
  $('start').hidden = true;
  void startWith(choice, chosen);
};
$('done-admire').onclick = () => ($('done').hidden = true);
$('fit-btn').onclick = () => fitTable();
setUpFullscreen($<HTMLButtonElement>('fs-btn'), () => {
  if (!window.matchMedia('(pointer: coarse)').matches) return; // Esc on a desktop is deliberate
  toast('Full screen ended (a swipe down from the top edge does that). Tap ⛶ to go back, or add Jigsaw to your Home Screen to stay full screen.');
});

// ---- Settings: background colour ---------------------------------------------

function showSwatches(): void {
  const box = $('swatches');
  box.replaceChildren(
    ...THEMES.map((t) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.theme = t.id;
      b.setAttribute('aria-pressed', String(t.id === settings.theme));
      const sw = document.createElement('span');
      sw.className = 'swatch';
      sw.style.background = t.palette.table;
      const fr = document.createElement('span');
      fr.style.background = t.palette.frame;
      fr.style.borderColor = t.palette.frameEdge;
      sw.append(fr);
      b.append(sw, t.name);
      b.onclick = () => {
        settings.theme = t.id;
        saveSettings();
        extras.palette = applyTheme(t.id);
        showSwatches();
        requestDraw();
      };
      return b;
    }),
  );
}
$('settings-btn').onclick = () => {
  showSwatches();
  $('settings').hidden = false;
};
$('settings-done').onclick = () => ($('settings').hidden = true);

const reference = makeReferencePanel((shown) => {
  $('ref-btn').setAttribute('aria-pressed', String(shown));
});
$('ref-btn').onclick = () => reference.toggle();
const ghostBox = $<HTMLInputElement>('ghost-box');
ghostBox.checked = settings.ghost;
ghostBox.onchange = () => {
  settings.ghost = ghostBox.checked;
  saveSettings();
  updateUi();
};

// ---- Sound and timer settings ------------------------------------------------

const soundBox = $<HTMLInputElement>('sound-box');
soundBox.checked = settings.sound;
soundBox.onchange = () => {
  settings.sound = soundBox.checked;
  setSound(settings.sound);
  saveSettings();
  if (settings.sound) playSound('join'); // a sample, so you know what it sounds like
};
const timerBox = $<HTMLInputElement>('timer-box');
timerBox.checked = settings.timer;
timerBox.onchange = () => {
  settings.timer = timerBox.checked;
  saveSettings();
  updateTimer();
};
document.addEventListener('pointerdown', unlockSound, { capture: true });

const soundLog: string[] = []; // for tests
function playSound(kind: 'join' | 'place' | 'chime'): void {
  if (!settings.sound) return;
  soundLog.push(kind);
  if (kind === 'chime') chime();
  else click(kind);
}

function updateTimer(): void {
  const show = settings.timer && game !== null;
  $('timer').hidden = !show;
  if (!show) return;
  $('timer-text').textContent = formatTime(timePlayed());
  const done = isComplete(game!.state);
  $<HTMLButtonElement>('pause-btn').hidden = done;
}
window.setInterval(() => {
  if (settings.timer && game && !paused && !isComplete(game.state)) updateTimer();
}, 500);

$('pause-btn').onclick = () => {
  if (!game || isComplete(game.state)) return;
  playedMs = timePlayed();
  paused = true;
  $('paused-text').textContent = `${formatTime(playedMs)} so far · ${picture.title}`;
  $('paused').hidden = false;
  saveNow();
};
$('resume-btn').onclick = () => {
  paused = false;
  tickFrom = performance.now();
  $('paused').hidden = true;
  updateTimer();
};

$('edges-btn').onclick = () => {
  edgesOnly = !edgesOnly;
  trayScroll = 0;
  trayTarget = null;
  trayVel = 0;
  updateUi();
};
$('tray-prev').onclick = () => pageTray(-1);
$('tray-next').onclick = () => pageTray(1);
function pageTray(dir: number): void {
  trayVel = 0;
  trayTarget = clampScroll(tray, visibleTray().length, (trayTarget ?? trayScroll) + dir * pageSize(tray));
  requestDraw();
}

function updateUi(): void {
  if (!game) return;
  const st = game.state;
  const placed = st.pieces.filter((p) => p.placed).length;
  $('progress').textContent = `${placed} / ${st.pieces.length}`;
  $('tray-ui').hidden = !hasTray();
  $('edges-btn').setAttribute('aria-pressed', String(edgesOnly));
  const n = visibleTray().length;
  $('tray-count').textContent = edgesOnly ? `${n} edge${n === 1 ? '' : 's'}` : `${n} in tray`;
  extras.ghost = settings.ghost ? image : null;
  updateTimer();
  trayScroll = clampScroll(tray, n, trayScroll);
  requestDraw();
}

// ---- Layout, view and drawing -----------------------------------------------

function table() {
  return tableRect(game!.shape.width, game!.shape.height);
}
function limits() {
  return zoomLimits(table(), cssW, areaH(), Math.min(game!.state.cellW, game!.state.cellH));
}
function setView(v: View): void {
  view = clampView(v, table(), cssW, areaH());
  fitted = false;
  requestDraw();
  saveSoon();
}
/** Fit the frame and the loose pieces on the table, not the whole (mostly empty) table. */
function fitTable(): void {
  if (!game) return;
  const { state, shape } = game;
  view = clampView(fitView(contentRect(state, shape.width, shape.height, shape.pad), cssW, areaH()), table(), cssW, areaH());
  fitted = true;
  requestDraw();
}

function resize(): void {
  const r = canvas.getBoundingClientRect();
  dpr = window.devicePixelRatio || 1;
  cssW = r.width;
  cssH = r.height;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  tray = trayLayout(cssW, cssH);
  $('tray-ui').style.setProperty('--tray-h', `${tray.height}px`);
  if (game) {
    if (fitted) fitTable();
    else {
      const l = limits();
      view = clampView(zoomAt(view, 1, 0, 0, l), table(), cssW, areaH());
    }
  }
  requestDraw();
}
window.addEventListener('resize', resize);

let drawQueued = false;
let lastFrame = 0;
function requestDraw(): void {
  if (drawQueued) return;
  drawQueued = true;
  requestAnimationFrame(frame);
}
function frame(now: number): void {
  drawQueued = false;
  const dt = lastFrame ? Math.min(50, now - lastFrame) : 16;
  lastFrame = now;
  if (!game) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = extras.palette.table;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    return;
  }
  let animating = false;
  const n = visibleTray().length;
  if (trayTarget !== null) {
    trayScroll += (trayTarget - trayScroll) * Math.min(1, dt / 80);
    if (Math.abs(trayTarget - trayScroll) < 0.5) {
      trayScroll = trayTarget;
      trayTarget = null;
    } else animating = true;
  } else if (trayVel !== 0) {
    const next = clampScroll(tray, n, trayScroll + trayVel * dt);
    trayVel = next === trayScroll + trayVel * dt ? trayVel * Math.pow(0.94, dt / 16) : 0;
    trayScroll = next;
    if (Math.abs(trayVel) < 0.02) trayVel = 0;
    else animating = true;
  }
  const trayView: TrayView | null = hasTray()
    ? { layout: tray, ids: visibleTray(), scroll: trayScroll, gapAt: trayGap }
    : null;
  drawScene(ctx, cssW, cssH, dpr, view, game.shape, game.state, game.sprites, trayView, extras, now);
  if ((extras.glow && now < extras.glow.until) || extras.flash > 0) animating = true;
  if (flashStart !== null) {
    const t = (now - flashStart) / 700;
    extras.flash = t < 1 ? Math.sin(Math.PI * t) : 0;
    if (t >= 1) {
      flashStart = null;
      showDone();
    }
    animating = true;
  }
  if (animating) requestDraw();
  else lastFrame = 0;
}

let flashStart: number | null = null;
function showDone(): void {
  if (!game) return;
  const time = settings.timer ? ` · ${formatTime(timePlayed())}` : '';
  $('done-text').textContent = `${picture.title} · ${game.state.pieces.length} pieces${time}`;
  $('done-credit').textContent = creditLine(picture);
  $('done').hidden = false;
}

// ---- Pointer input ----------------------------------------------------------
//
// One gesture at a time. A press on a table piece carries it; on empty table it
// pans; a second finger turns a pan into a pinch. A press in the tray becomes a
// scroll (sideways) or pulls the piece out (upwards) once it has moved a little.

type Gesture =
  | { kind: 'none' }
  | { kind: 'piece'; pointer: number; group: number; lastX: number; lastY: number }
  | { kind: 'trayPress'; pointer: number; id: number | null; startX: number; startY: number }
  | { kind: 'trayScroll'; pointer: number; lastX: number; lastT: number; vel: number }
  | { kind: 'pan'; pointer: number; lastX: number; lastY: number }
  | { kind: 'pinch'; a: number; b: number; lastDist: number; lastMidX: number; lastMidY: number };
let gesture: Gesture = { kind: 'none' };
const pointers = new Map<number, { x: number; y: number; touch: boolean }>();

function local(e: PointerEvent | WheelEvent): { x: number; y: number } {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

/** Snap distance in world px: about a fifth of a piece, never under ~14 screen px. */
function snapDistance(): number {
  const cell = Math.min(game!.state.cellW, game!.state.cellH);
  return Math.min(cell * 0.35, Math.max(cell * 0.22, 14 / view.scale));
}

/** The topmost loose group whose piece shape is under the world point, if any. */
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

function startCarry(pointer: number, group: number, x: number, y: number): void {
  raise(game!.state, group);
  gesture = { kind: 'piece', pointer, group, lastX: x, lastY: y };
  extras.dragging = group;
  trayVel = 0;
  trayTarget = null;
  requestDraw();
}

canvas.addEventListener('pointerdown', (e) => {
  if (!game) return;
  const pt = local(e);
  pointers.set(e.pointerId, { ...pt, touch: e.pointerType === 'touch' });
  canvas.setPointerCapture(e.pointerId);
  e.preventDefault();

  if (gesture.kind === 'pan' && e.pointerType === 'touch' && pointers.get(gesture.pointer)?.touch) {
    const a = pointers.get(gesture.pointer)!;
    gesture = {
      kind: 'pinch', a: gesture.pointer, b: e.pointerId,
      lastDist: Math.max(1, Math.hypot(pt.x - a.x, pt.y - a.y)),
      lastMidX: (pt.x + a.x) / 2, lastMidY: (pt.y + a.y) / 2,
    };
    return;
  }
  if (gesture.kind !== 'none') return; // one gesture at a time

  if (hasTray() && inTray(tray, pt.x, pt.y)) {
    const vis = visibleTray();
    const i = slotAt(tray, vis.length, trayScroll, pt.x);
    trayVel = 0;
    trayTarget = null;
    gesture = { kind: 'trayPress', pointer: e.pointerId, id: i >= 0 ? vis[i]! : null, startX: pt.x, startY: pt.y };
    return;
  }
  const w = toWorld(view, pt.x, pt.y);
  const group = pt.y < areaH() ? groupAt(w.x, w.y) : null;
  if (group !== null) startCarry(e.pointerId, group, pt.x, pt.y);
  else gesture = { kind: 'pan', pointer: e.pointerId, lastX: pt.x, lastY: pt.y };
});

canvas.addEventListener('pointermove', (e) => {
  if (!game || !pointers.has(e.pointerId)) return;
  const pt = local(e);
  pointers.set(e.pointerId, { ...pt, touch: e.pointerType === 'touch' });
  const g = gesture;
  switch (g.kind) {
    case 'piece': {
      if (e.pointerId !== g.pointer) return;
      moveGroup(game.state, g.group, (pt.x - g.lastX) / view.scale, (pt.y - g.lastY) / view.scale);
      g.lastX = pt.x;
      g.lastY = pt.y;
      const overTray = hasTray() && inTray(tray, pt.x, pt.y) && canReturnToTray(game.state, g.group);
      trayGap = overTray ? insertAt(tray, visibleTray().length, trayScroll, pt.x) : null;
      requestDraw();
      return;
    }
    case 'trayPress': {
      if (e.pointerId !== g.pointer) return;
      const dx = pt.x - g.startX, dy = pt.y - g.startY;
      if (g.id !== null && dy < -8 && -dy > Math.abs(dx)) {
        // Pull the piece out: it appears under the pointer at table size.
        const w = toWorld(view, pt.x, pt.y);
        const st = game.state;
        takeFromTray(st, g.id, w.x - st.cellW / 2, w.y - st.cellH / 2);
        saveSoon();
        updateUi();
        startCarry(g.pointer, g.id, pt.x, pt.y);
      } else if (Math.abs(dx) > 8) {
        gesture = { kind: 'trayScroll', pointer: g.pointer, lastX: pt.x, lastT: e.timeStamp, vel: 0 };
        trayScroll = clampScroll(tray, visibleTray().length, trayScroll - dx);
        requestDraw();
      }
      return;
    }
    case 'trayScroll': {
      if (e.pointerId !== g.pointer) return;
      const dx = pt.x - g.lastX;
      const dt = Math.max(1, e.timeStamp - g.lastT);
      // Smoothed speed, capped at a brisk finger flick (~3 px/ms).
      g.vel = Math.max(-3, Math.min(3, 0.7 * g.vel + 0.3 * (-dx / dt)));
      g.lastX = pt.x;
      g.lastT = e.timeStamp;
      trayScroll = clampScroll(tray, visibleTray().length, trayScroll - dx);
      requestDraw();
      return;
    }
    case 'pan': {
      if (e.pointerId !== g.pointer) return;
      setView({ scale: view.scale, ox: view.ox + pt.x - g.lastX, oy: view.oy + pt.y - g.lastY });
      g.lastX = pt.x;
      g.lastY = pt.y;
      return;
    }
    case 'pinch': {
      const a = pointers.get(g.a), b = pointers.get(g.b);
      if (!a || !b) return;
      const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      let v = zoomAt(view, dist / g.lastDist, mx, my, limits());
      v = { scale: v.scale, ox: v.ox + mx - g.lastMidX, oy: v.oy + my - g.lastMidY };
      setView(v);
      g.lastDist = dist;
      g.lastMidX = mx;
      g.lastMidY = my;
      return;
    }
  }
});

function pointerEnd(e: PointerEvent): void {
  if (!pointers.has(e.pointerId)) return;
  const pt = local(e);
  pointers.delete(e.pointerId);
  if (!game) return;
  const g = gesture;
  switch (g.kind) {
    case 'piece':
      if (e.pointerId !== g.pointer) return;
      gesture = { kind: 'none' };
      finishCarry(g.group, pt.x, pt.y);
      return;
    case 'trayPress':
      if (e.pointerId === g.pointer) gesture = { kind: 'none' };
      return;
    case 'trayScroll':
      if (e.pointerId !== g.pointer) return;
      gesture = { kind: 'none' };
      // Fling only if the finger was still moving when it lifted.
      trayVel = e.timeStamp - g.lastT < 60 ? g.vel : 0;
      requestDraw();
      return;
    case 'pan':
      if (e.pointerId === g.pointer) gesture = { kind: 'none' };
      return;
    case 'pinch': {
      if (e.pointerId !== g.a && e.pointerId !== g.b) return;
      // One finger lifted: carry on panning with the other.
      const rest = e.pointerId === g.a ? g.b : g.a;
      const p = pointers.get(rest);
      gesture = p ? { kind: 'pan', pointer: rest, lastX: p.x, lastY: p.y } : { kind: 'none' };
      return;
    }
  }
}
canvas.addEventListener('pointerup', pointerEnd);
canvas.addEventListener('pointercancel', pointerEnd);

/** A carried group is let go at screen point (sx, sy). */
function finishCarry(group: number, sx: number, sy: number): void {
  const st = game!.state;
  extras.dragging = null;
  trayGap = null;
  if (hasTray() && inTray(tray, sx, sy)) {
    if (canReturnToTray(st, group)) {
      returnToTray(st, group, trayIndexFor(insertAt(tray, visibleTray().length, trayScroll, sx)));
      saveSoon();
      updateUi();
      return;
    }
    // A joined group can't go back in the tray: leave it on the table just above it.
    const lift = (sy - tray.top) / view.scale + st.cellH;
    moveGroup(st, group, 0, -lift);
  }
  finishDrop(group);
}

function finishDrop(group: number): void {
  const state = game!.state;
  const before = groupPieces(state, group).map((p) => p.id);
  const result = drop(state, group, snapDistance());
  if (result.joins > 0 || result.placed) {
    // Glow the pieces that moved together: the dropped ones plus whatever they joined.
    const first = state.pieces[before[0]!]!;
    const ids = first.placed ? before : groupPieces(state, first.group).map((p) => p.id);
    extras.glow = { ids, until: performance.now() + 500 };
  }
  updateUi();
  if (isComplete(state)) playSound('chime');
  else if (result.placed) playSound('place');
  else if (result.joins > 0) playSound('join');
  if (isComplete(state)) {
    flashStart = performance.now();
    playedMs = timePlayed();
    saveNow(); // clears the save: a finished puzzle has nothing to resume
  } else {
    saveSoon();
  }
  requestDraw();
}

// ---- Wheel and keys ----------------------------------------------------------

canvas.addEventListener('wheel', (e) => {
  e.preventDefault(); // never scroll or zoom the page
  if (!game) return;
  const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? areaH() : 1;
  const dx = e.deltaX * unit, dy = e.deltaY * unit;
  const pt = local(e);
  if (hasTray() && inTray(tray, pt.x, pt.y) && !e.ctrlKey) {
    trayTarget = null;
    trayVel = 0;
    trayScroll = clampScroll(tray, visibleTray().length, trayScroll + (Math.abs(dx) > Math.abs(dy) ? dx : dy));
    requestDraw();
    return;
  }
  if (e.ctrlKey || e.metaKey) {
    // Ctrl + wheel, or a trackpad pinch (browsers send it as Ctrl + wheel).
    setView(zoomAt(view, Math.exp(-dy * 0.0025), pt.x, pt.y, limits()));
  } else {
    setView({ scale: view.scale, ox: view.ox - dx, oy: view.oy - dy });
  }
}, { passive: false });

window.addEventListener('keydown', (e) => {
  const overlay = ['picker', 'start', 'settings', 'replace', 'credits', 'loading', 'paused', 'done'].some((id) => !$(id).hidden);
  if (!game || overlay || e.target instanceof HTMLInputElement) return;
  if (e.ctrlKey || e.metaKey || e.altKey) return; // leave browser shortcuts alone
  const cx = cssW / 2, cy = areaH() / 2;
  if (e.key === '+' || e.key === '=') setView(zoomAt(view, 1.25, cx, cy, limits()));
  else if (e.key === '-' || e.key === '_') setView(zoomAt(view, 0.8, cx, cy, limits()));
  else if (e.key === '0') fitTable();
  else return;
  e.preventDefault();
});

// ---- Test hook (not in production builds) ------------------------------

if (import.meta.env.MODE !== 'production') {
  const client = (x: number, y: number) => {
    const r = canvas.getBoundingClientRect();
    return { x: x + r.left, y: y + r.top };
  };
  (window as unknown as Record<string, unknown>).__jigsaw = {
    /** Start on the drawn test picture (no download), straight away. */
    start: (target: number, seed?: number, layout?: Layout) =>
      startPuzzle(testPicture(), drawTestPattern(), target, seed, layout),
    get picture() { return picture.id; },
    get state() { return game?.state; },
    get view() { return { ...view }; },
    get trayScroll() { return trayScroll; },
    visibleTray: () => [...visibleTray()],
    /** Screen (client) position of the centre of a piece's cell. */
    pieceCentre(id: number) {
      const p = game!.state.pieces[id]!;
      const s = toScreen(view, p.x + game!.state.cellW / 2, p.y + game!.state.cellH / 2);
      return client(s.x, s.y);
    },
    /** Screen position of the centre of a piece's true place in the frame. */
    homeCentre(id: number) {
      const p = game!.state.pieces[id]!;
      const st = game!.state;
      const s = toScreen(view, (p.col + 0.5) * st.cellW, (p.row + 0.5) * st.cellH);
      return client(s.x, s.y);
    },
    /** Screen position of the centre of visible tray slot i. */
    slotCentre(i: number) {
      return client(slotLeft(tray, i, trayScroll) + tray.slot / 2, tray.top + tray.height / 2);
    },
    saveNow: () => saveNow(),
    get playedMs() { return timePlayed(); },
    get sounds() { return [...soundLog]; },
    get paused() { return paused; },
    /** Bring a loose piece's group to the top, so a test can grab it. */
    toTop(id: number) {
      raise(game!.state, game!.state.pieces[id]!.group);
      requestDraw();
    },
    /** Drop every loose piece into place, as if the player had. */
    solveAll() {
      const st = game!.state;
      for (const id of [...st.trayOrder]) takeFromTray(st, id, 0, 0);
      for (const p of st.pieces) {
        if (p.placed) continue;
        moveGroup(st, p.group, p.col * st.cellW - p.x, p.row * st.cellH - p.y);
        finishDrop(p.group);
      }
    },
  };
}

resize();
void tryResume().then((ok) => {
  if (!ok) openPicker();
});
