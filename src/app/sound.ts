/**
 * Small sounds, made in code with Web Audio (no sound files): a soft wooden
 * click when pieces join, a fuller one when they lock into the frame, and a
 * gentle chime at the finish (spec §5).
 *
 * Browsers (Safari especially) only allow sound after the player has touched
 * the page, so the audio context is started on the first press.
 */
let ctx: AudioContext | null = null;
let enabled = true;

type Ctor = typeof AudioContext;
function audio(): AudioContext | null {
  if (!enabled) return null;
  if (!ctx) {
    const C = (window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext) as
      | Ctor
      | undefined;
    if (!C) return null;
    try {
      ctx = new C();
    } catch {
      return null;
    }
  }
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  return ctx;
}

export function setSound(on: boolean): void {
  enabled = on;
}

/** Call from a user gesture (pointerdown) so later sounds are allowed. */
export function unlockSound(): void {
  audio();
}

let noise: AudioBuffer | null = null;
function noiseBuffer(a: AudioContext): AudioBuffer {
  if (!noise || noise.sampleRate !== a.sampleRate) {
    noise = a.createBuffer(1, Math.round(a.sampleRate * 0.05), a.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
  }
  return noise;
}

/** A click: a short filtered tap plus a low knock. `place` is deeper and fuller. */
export function click(kind: 'join' | 'place'): void {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.005;
  const out = a.createGain();
  out.gain.value = kind === 'place' ? 0.35 : 0.25;
  out.connect(a.destination);

  const tap = a.createBufferSource();
  tap.buffer = noiseBuffer(a);
  const band = a.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = kind === 'place' ? 1300 : 2200;
  band.Q.value = 1.2;
  tap.connect(band).connect(out);
  tap.start(t);

  const knock = a.createOscillator();
  knock.type = 'sine';
  knock.frequency.setValueAtTime(kind === 'place' ? 210 : 320, t);
  knock.frequency.exponentialRampToValueAtTime(kind === 'place' ? 110 : 180, t + 0.08);
  const env = a.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(0.6, t + 0.004);
  env.gain.exponentialRampToValueAtTime(0.0001, t + (kind === 'place' ? 0.12 : 0.07));
  knock.connect(env).connect(out);
  knock.start(t);
  knock.stop(t + 0.15);
}

/** A soft rising chime for a finished puzzle. */
export function chime(): void {
  const a = audio();
  if (!a) return;
  const t0 = a.currentTime + 0.02;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
    const t = t0 + i * 0.13;
    const o = a.createOscillator();
    o.type = 'triangle';
    o.frequency.value = f;
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
    o.connect(g).connect(a.destination);
    o.start(t);
    o.stop(t + 1.2);
  });
}
