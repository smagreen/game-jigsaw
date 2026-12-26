/**
 * Background colour choices (spec §4). Each theme sets the page's CSS variables
 * and the colours the canvas draws with. The frame always contrasts clearly with
 * the table around it.
 */
export interface Palette {
  table: string;
  frame: string; // the empty board inside the frame
  frameEdge: string;
  tray: string;
  trayEdge: string;
  slot: string; // faint square behind each tray piece
}

export interface Theme {
  id: string;
  name: string;
  palette: Palette;
  ui: {
    bg: string; // top bar and page
    text: string;
    border: string;
    card: string;
    btn2: string; // secondary buttons
    overlay: string; // dimming behind cards
    handle: string; // reference panel resize grip
  };
}

export const THEMES: Theme[] = [
  {
    id: 'linen', name: 'Linen',
    palette: { table: '#e0d3bb', frame: '#fdfaf4', frameEdge: '#9c8460', tray: '#d3c4a8', trayEdge: 'rgba(0,0,0,0.10)', slot: 'rgba(255,255,255,0.40)' },
    ui: { bg: '#f4eee3', text: '#3a3128', border: '#d6c9b2', card: '#fbf8f2', btn2: '#e6dccb', overlay: 'rgba(60,45,30,0.30)', handle: 'rgba(0,0,0,0.35)' },
  },
  {
    id: 'sage', name: 'Sage',
    palette: { table: '#cbdac4', frame: '#f8fbf6', frameEdge: '#6f8f67', tray: '#bccdb4', trayEdge: 'rgba(0,0,0,0.10)', slot: 'rgba(255,255,255,0.40)' },
    ui: { bg: '#edf3ea', text: '#2c3a2a', border: '#c6d5c0', card: '#f8fbf7', btn2: '#d9e5d4', overlay: 'rgba(30,50,30,0.30)', handle: 'rgba(0,0,0,0.35)' },
  },
  {
    id: 'sky', name: 'Sky',
    palette: { table: '#c9dae8', frame: '#f8fbfd', frameEdge: '#6c89a6', tray: '#b8cde0', trayEdge: 'rgba(0,0,0,0.10)', slot: 'rgba(255,255,255,0.40)' },
    ui: { bg: '#ecf2f8', text: '#243444', border: '#c3d3e2', card: '#f8fbfd', btn2: '#d6e3ef', overlay: 'rgba(25,40,60,0.30)', handle: 'rgba(0,0,0,0.35)' },
  },
  {
    id: 'blush', name: 'Blush',
    palette: { table: '#e8d2d0', frame: '#fffafa', frameEdge: '#a77d7a', tray: '#dcc3c1', trayEdge: 'rgba(0,0,0,0.10)', slot: 'rgba(255,255,255,0.40)' },
    ui: { bg: '#f8eeed', text: '#45302f', border: '#e0c9c7', card: '#fdf8f8', btn2: '#efdddb', overlay: 'rgba(60,30,30,0.30)', handle: 'rgba(0,0,0,0.35)' },
  },
  {
    id: 'slate', name: 'Slate (dark)',
    palette: { table: '#3a4a40', frame: '#1b221e', frameEdge: 'rgba(255,255,255,0.55)', tray: '#26302a', trayEdge: 'rgba(255,255,255,0.10)', slot: 'rgba(255,255,255,0.05)' },
    ui: { bg: '#1f2722', text: '#f3efe6', border: '#36423a', card: '#26302a', btn2: '#3a463e', overlay: 'rgba(10,14,12,0.55)', handle: 'rgba(255,255,255,0.45)' },
  },
];

export const DEFAULT_THEME = 'linen';

export function themeById(id: string): Theme {
  return THEMES.find((t) => t.id === id) ?? THEMES[0]!;
}

/** Apply a theme's page colours; returns the canvas palette. */
export function applyTheme(id: string): Palette {
  const t = themeById(id);
  const root = document.documentElement.style;
  for (const [k, v] of Object.entries(t.ui)) root.setProperty(`--${k}`, v);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t.ui.bg);
  return t.palette;
}
