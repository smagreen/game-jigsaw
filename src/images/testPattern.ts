import { makeRng } from '../geometry/rng';

/**
 * Phase 1's built-in picture: drawn in code, so it has no licence to track.
 * The real image library arrives in phase 4. Lots of colour and detail
 * everywhere, so it makes a fair puzzle.
 */
export const TEST_IMAGE = { id: 'test-pattern', title: 'Hills at sunset (test picture)', width: 2400, height: 1600 };

export function drawTestPattern(): HTMLCanvasElement {
  const { width: W, height: H } = TEST_IMAGE;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const rng = makeRng(7);

  const sky = g.createLinearGradient(0, 0, 0, H * 0.6);
  sky.addColorStop(0, '#1d2b64');
  sky.addColorStop(0.55, '#c0417a');
  sky.addColorStop(1, '#f8b26a');
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);

  // Stars and clouds so the sky isn't plain.
  for (let i = 0; i < 260; i++) {
    g.fillStyle = `rgba(255,255,230,${0.3 + rng() * 0.7})`;
    g.beginPath();
    g.arc(rng() * W, rng() * H * 0.35, 1 + rng() * 3, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 14; i++) {
    const x = rng() * W, y = H * (0.12 + rng() * 0.3), r = 60 + rng() * 140;
    g.fillStyle = `hsla(${300 + rng() * 60},70%,${70 + rng() * 20}%,0.35)`;
    for (let k = 0; k < 6; k++) {
      g.beginPath();
      g.ellipse(x + (k - 3) * r * 0.45, y + Math.sin(k) * r * 0.15, r * 0.6, r * 0.28, 0, 0, Math.PI * 2);
      g.fill();
    }
  }

  // The sun.
  const sun = g.createRadialGradient(W * 0.68, H * 0.5, 10, W * 0.68, H * 0.5, 260);
  sun.addColorStop(0, '#fff6c2');
  sun.addColorStop(0.4, '#ffd166');
  sun.addColorStop(1, 'rgba(255,170,80,0)');
  g.fillStyle = sun;
  g.fillRect(0, 0, W, H);

  // Layers of hills, each with its own colour and texture.
  const hues = [265, 285, 320, 20, 95, 130];
  hues.forEach((hue, layer) => {
    const base = H * (0.45 + layer * 0.1);
    g.fillStyle = `hsl(${hue},${45 + layer * 6}%,${28 + layer * 6}%)`;
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W; x += 20) {
      const y = base + Math.sin(x / (180 + layer * 40) + layer) * 50 + Math.sin(x / 63 + layer * 2) * 14;
      g.lineTo(x, y);
    }
    g.lineTo(W, H);
    g.fill();
    for (let i = 0; i < 400; i++) {
      g.fillStyle = `hsla(${hue + (rng() - 0.5) * 60},70%,${35 + rng() * 40}%,0.6)`;
      g.fillRect(rng() * W, base + 40 + rng() * (H - base), 3 + rng() * 8, 3 + rng() * 8);
    }
  });

  // Trees and flowers in the front.
  for (let i = 0; i < 70; i++) {
    const x = rng() * W, y = H * (0.72 + rng() * 0.25), s = 30 + rng() * 70;
    g.fillStyle = '#4a2c1a';
    g.fillRect(x - s * 0.06, y - s * 0.2, s * 0.12, s * 0.5);
    g.fillStyle = `hsl(${90 + rng() * 70},55%,${25 + rng() * 25}%)`;
    g.beginPath();
    g.moveTo(x, y - s * 1.3);
    g.lineTo(x - s * 0.45, y);
    g.lineTo(x + s * 0.45, y);
    g.fill();
  }
  for (let i = 0; i < 500; i++) {
    g.fillStyle = `hsl(${rng() * 360},85%,65%)`;
    g.beginPath();
    g.arc(rng() * W, H * (0.85 + rng() * 0.15), 3 + rng() * 6, 0, Math.PI * 2);
    g.fill();
  }
  return c;
}
