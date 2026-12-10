// Helpers for the orchestrated moments (DESIGN 6.3, 13.4-13.6): the order voices leave in, the
// plate's idle drive, a small cue timeline, and where things sit on screen.

import * as G from '../../game';
import type { Look } from '../motion/look';

/**
 * Each voice's register at the home root (AUDIO_API "The chord: registers and tuning"), so a
 * ring-out can let the highest voices go first and the hum last, as a real bell does.
 */
const REGISTER: Record<G.VoiceId, number> = {
  earth: 55, perseus: 55,
  pipe: 110, first: 110, storm: 110, nave: 110,
  string: 220, bowl: 220, bell: 220, choir: 220, whale: 220,
  fork: 440, sun: 440, pulsar: 440,
  glass: 880,
};

export type Voice = { id: G.VoiceId; ratio: number; level: number };

export function highestFirst(chord: readonly Voice[]): Voice[] {
  return chord
    .filter((v) => v.level > 0)
    .slice()
    .sort((a, b) => REGISTER[b.id] * b.ratio - REGISTER[a.id] * a.ratio);
}

/**
 * A staggered ring-out: voice k (highest first) starts to decay at start + span·k/(n−1) and falls
 * with time constant tau (seconds). Returns the chord to send at time t.
 */
export function ringingOut(ordered: readonly Voice[], t: number, start: number, span: number, tau: number): Voice[] {
  const n = ordered.length;
  const out: Voice[] = [];
  for (let k = 0; k < n; k++) {
    const v = ordered[k];
    const tk = start + (n > 1 ? (span * k) / (n - 1) : 0);
    const level = t <= tk ? v.level : v.level * Math.exp(-(t - tk) / tau);
    if (level > 0.012) out.push({ id: v.id, ratio: v.ratio, level });
  }
  return out;
}

/** The plate's idle hum for a production rate (the same curve as the shell's plate bridge). */
export function idleDrive(total: number): number {
  if (!(total > 0)) return 0.04;
  const x = Math.min(1, Math.log10(1 + total) / 45);
  return 0.24 + 0.22 * Math.pow(x, 0.6);
}

export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const smooth = (t: number) => {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
};

// ---------------------------------------------------------------------------
// Timeline: cues at fixed times plus per-frame updaters, on its own requestAnimationFrame.

export class Timeline {
  private cues: { at: number; fn: () => void; done: boolean }[] = [];
  private updaters: ((t: number, dt: number) => void)[] = [];
  private raf = 0;
  private last = 0;
  /** performance.now() at t = 0. */
  readonly t0: number;
  stopped = false;

  constructor(t0: number) {
    this.t0 = t0;
  }

  get t(): number {
    return (performance.now() - this.t0) / 1000;
  }

  at(seconds: number, fn: () => void): void {
    this.cues.push({ at: seconds, fn, done: false });
    this.cues.sort((a, b) => a.at - b.at);
  }

  every(fn: (t: number, dt: number) => void): void {
    this.updaters.push(fn);
  }

  start(): void {
    this.last = performance.now();
    const frame = (now: number) => {
      if (this.stopped) return;
      const t = (now - this.t0) / 1000;
      const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
      this.last = now;
      for (const c of this.cues) {
        if (c.done || t < c.at) continue;
        c.done = true;
        try {
          c.fn();
        } catch (e) {
          console.error(e);
        }
        if (this.stopped) return;
      }
      for (const u of this.updaters) {
        try {
          u(t, dt);
        } catch (e) {
          console.error(e);
        }
      }
      this.raf = requestAnimationFrame(frame);
    };
    this.raf = requestAnimationFrame(frame);
  }

  /** Drop every cue not yet played (a skip), keeping the clock. */
  clearCues(): void {
    for (const c of this.cues) c.done = true;
  }

  stop(): void {
    this.stopped = true;
    cancelAnimationFrame(this.raf);
  }
}

// ---------------------------------------------------------------------------
// Geometry

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The plate's square on screen (client px), or null. */
export function plateBox(plate: { plateRect(): { left: number; top: number; size: number } } | null): Box | null {
  const pr = plate?.plateRect();
  const hit = document.querySelector<HTMLElement>('[data-plate="hit"]')?.getBoundingClientRect();
  if (pr && pr.size > 4 && (!hit || Math.abs(pr.size - hit.width) < hit.width * 0.25)) return { x: pr.left, y: pr.top, w: pr.size, h: pr.size };
  if (hit && hit.width > 4) return { x: hit.left, y: hit.top, w: hit.width, h: hit.height };
  return null;
}

/** The score column on screen: where the title card and the finale's words go. */
export function columnBox(plate: Box | null, phone: boolean): Box {
  const W = window.innerWidth;
  const H = window.innerHeight;
  const score = document.querySelector<HTMLElement>('[data-anchor="score"]')?.getBoundingClientRect();
  if (phone) {
    const top = plate ? Math.min(H - 240, plate.y + plate.h + 28) : H * 0.5;
    return { x: 16, y: Math.max(16, top), w: W - 32, h: Math.max(200, H - Math.max(16, top) - 24) };
  }
  if (score && score.width > 200) return { x: score.left, y: score.top, w: score.width, h: score.height };
  const readout = document.querySelector<HTMLElement>('[data-anchor="readout"]')?.getBoundingClientRect();
  const left = readout && readout.width > 0 ? readout.left : plate ? plate.x + plate.w + 72 : W * 0.55;
  return { x: left, y: 36, w: Math.max(240, W - 48 - left), h: H - 64 };
}

/**
 * The box around the text inside `el` (its visible text nodes, not its block boxes, which run
 * the column's full width), or null.
 */
export function textBox(el: Element): Box | null {
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!n.textContent?.trim()) continue;
    const p = n.parentElement;
    if (p && getComputedStyle(p).visibility === 'hidden') continue;
    range.selectNodeContents(n);
    const q = range.getBoundingClientRect();
    if (q.width < 1 || q.height < 1) continue;
    l = Math.min(l, q.left);
    t = Math.min(t, q.top);
    r = Math.max(r, q.right);
    b = Math.max(b, q.bottom);
  }
  return r > l ? { x: l, y: t, w: r - l, h: b - t } : null;
}

/**
 * Where the readout's text is on screen, for the veil's hole while it shows "+14 overtones" (the
 * shell renders game.ui.readoutOverride in both places). On a phone with the plate docked the
 * readout has scrolled away; its place is then the dock's compact readout.
 */
export function readoutText(): Box | null {
  const H = window.innerHeight;
  const a = document.querySelector('[data-anchor="readout"]');
  if (a) {
    const r = a.getBoundingClientRect();
    if (r.width > 0 && r.top >= 40 && r.bottom <= H) return textBox(a);
  }
  const dock = document.querySelector<HTMLElement>('[data-anchor="dockbar"]');
  if (dock && parseFloat(getComputedStyle(dock).opacity) > 0.5) return textBox(dock);
  return null;
}

// ---------------------------------------------------------------------------
// Words

export const MOVEMENT_CARD: Record<2 | 3, { numeral: string; title: string; tempo: string; line: string; look: Look; rested: string }> = {
  2: {
    numeral: 'II.',
    title: 'The Earth',
    tempo: 'adagio',
    line: 'The plate is now a disc, like a bell seen from below. The voices are the size of rooms, oceans and storms.',
    look: '2',
    rested: 'The workshop rests. II. The Earth, adagio.',
  },
  3: {
    numeral: 'III.',
    title: 'The sky',
    tempo: 'grave',
    line: 'The plate becomes a sphere. The Sun’s surface rings like this, every five minutes.',
    look: '3',
    rested: 'The Earth rests. III. The sky, grave.',
  },
};

export const FINALE_COPY = {
  title: 'The first sound',
  tempo: 'senza misura',
  p1: '380,000 years after the beginning, the universe cooled to 3000 kelvin, about the colour of a lamp. The sound stopped moving and stayed where it was.',
  p2: 'It is still in the sky: a faint ring about 490 million light-years across.',
};
