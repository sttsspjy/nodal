// The world behind the game: the workshop, the Earth, space. It owns three layers:
//   scene  (2D canvas, full window): the room / globe / sky, redrawn only when something changed
//   lights (WebGL2, full window): owned instruments as orbiting lights, one draw call
//   plate  (WebGL2, the camera's frame): the real plate, placed where the camera puts it
// and the plate box (hit area, number pops, stations) that follows the plate on screen.
//
// The camera frames whatever is open (layout.ts). A new instrument opens a new corner and the
// camera pulls back; a new stage zooms out of the old place and into the new one.
//
// Performance: the static scene is drawn into an offscreen layer when the camera or the content
// changes, and the visible canvas is a blit of it plus the few things that move. Stage 1 has
// nothing that moves, so an idle workshop costs nothing per frame. The lights are a single
// buffer uploaded when the set changes; the shader moves them.

import * as G from '../../game';
import { game } from '../game.svelte';
import { onFrame, type FrameInfo } from '../loop';
import { isReduced } from '../motion/reduced';
import { instrumentName, countStr } from '../copy';
import {
  viewFor, viewBounds, plateFor, owned, revealed, contentRect, WORKSHOP, EARTH_VOICES, AREAS, BENCH, FORK_TRAY, GLASS_TRAY,
  EARTH_R, SUN_R, skyDiscRadius, type View, type Rect,
} from './layout';
import { drawRoom, POP_S, type Arrivals } from './room';
import { drawEarthStatic, drawEarthMoving, cities, buildGlobe, useGlobeStandIn, landVersion, loadLand, type EarthFrame } from './earth';
import { drawSkyStatic, drawSkyMoving, milkyWay, buildMilkyWay, useBandStandIn, BAND_W, BAND_H, bandAlpha, blackHoleAt, earthPos, type SkyFrame } from './sky';
import { Lights, FLOATS, type LightsView } from './lights';
import { clamp, hash, lerp, rng, smooth, TAU, hex, mix, type RGB } from './math';
import { fieldFor } from '../../plate';

export interface WorldEls {
  root: HTMLElement;
  scene: HTMLCanvasElement;
  lights: HTMLCanvasElement;
  plateCanvas: HTMLCanvasElement;
  plateBox: HTMLElement;
  hit: HTMLElement;
  labels: HTMLElement;
  slot: HTMLElement;
}

interface Cam {
  x: number;
  y: number;
  /** CSS px per world unit. */
  k: number;
}

const MIN_HIT = 200;
/** Label positions to try, in half-widths (x) and rows (y) from where it belongs. */
const LABEL_TRIES: [number, number][] = [[0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]];
/** Run work when the browser is idle (or soon, where idle callbacks are missing). */
function idle(fn: () => void): void {
  const ric = (window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (ric) ric(fn, { timeout: 3000 });
  else setTimeout(fn, 500);
}

/** Run a sliced job (one slice per idle callback) until it says it is done. */
function idleSlices(step: () => boolean): void {
  const run = () => {
    if (!step()) idle(run);
  };
  idle(run);
}

/** Star colours by alpha in 1/32 steps (no string building per star). */
const STAR_STYLES = Array.from({ length: 33 }, (_, q) => `rgba(226,234,248,${(q / 32).toFixed(3)})`);
const SCENE_DPR = 2;
const LIGHTS_DPR = 1.5;

const GOLD: [RGB, RGB] = [hex('#F2C46D'), hex('#F7E6C4')];
const TEAL: [RGB, RGB] = [hex('#5FC9B9'), hex('#B5EEE2')];

export function lookView(s: G.GameState): View {
  return viewFor(s);
}

export class World {
  private g: CanvasRenderingContext2D;
  private base: HTMLCanvasElement;
  private bg: CanvasRenderingContext2D;
  private lights: Lights | null = null;
  private unsub: (() => void) | null = null;
  private unsubEv: (() => void) | null = null;
  private ro: ResizeObserver;

  // viewport (CSS px) and slot
  private vw = 1;
  private vh = 1;
  private dpr = 1;
  private slot = { x: 0, y: 0, w: 1, h: 1 };

  // camera
  private cam: Cam = { x: 0, y: 0, k: 1 };
  private vel = { x: 0, y: 0, lk: 0 };
  private snapped = false;
  private lastCam: Cam = { x: NaN, y: NaN, k: NaN };

  // content
  private view: View = 'room';
  private stateRef: G.GameState | null = null;
  private sig = NaN;
  private counts: Partial<Record<G.VoiceId, number>> = {};
  private arrivals: Arrivals = { at: {} };
  private popsUntil = 0;
  private wasPopping = false;
  private snapshot: G.GameState | null = null;
  private snapAt = -1;
  private flash: Partial<Record<G.VoiceId, number>> = {};
  private baseDirty = true;
  private sceneDirty = true;
  private lightsDirty = true;
  private labelsDirty = true;
  private landV = -1;
  private prewarmed = false;
  /** The stage whose next stage has been prepared at idle (pattern, Milky Way). */
  private nextWarmed = 0;
  /** The workshop as it was when the zoom out began: scaled each frame instead of redrawn. */
  private leaveImg: HTMLCanvasElement | null = null;
  /** 0: the coming places not drawn yet; 1: scheduled; 2: done (see warmGpu). */
  private gpuWarm = 0;
  private bandQueued = false;
  /** When the current place came into view (seconds, world clock). */
  private viewAt = 0;

  // transitions between views
  private trans: { from: View; to: View; t0: number; fromCam: Cam; fromState: G.GameState } | null = null;

  // lights buffer
  private lightData = new Float32Array(0);
  private lightAlpha = 0;

  // labels
  private labelEls = new Map<string, HTMLElement>();
  private placed: { el: HTMLElement; x: number; y: number; center: boolean; onPlate: boolean }[] = [];
  /** The plate on screen (CSS px): centre and side. Labels keep off it. */
  private plateScr = { x: 0, y: 0, s: 0 };
  private avoid: number[] = [];
  private lightsDrawn = 0;
  private avoidAt = -1e9;

  private t0 = performance.now();
  private stars: Float32Array;
  private plateKey = '';
  private metal = 1;
  private surface: View | '' = '';
  private plateVis = 1;

  constructor(private els: WorldEls) {
    this.g = els.scene.getContext('2d', { alpha: false })!;
    this.base = document.createElement('canvas');
    this.bg = this.base.getContext('2d', { alpha: false })!;
    try {
      this.lights = new Lights(els.lights);
    } catch {
      this.lights = null;
    }
    // Screen-space stars: x, y (0..1), size, alpha.
    const r = rng(21);
    this.stars = new Float32Array(900 * 4);
    for (let i = 0; i < 900; i++) {
      this.stars[i * 4] = r();
      this.stars[i * 4 + 1] = r();
      this.stars[i * 4 + 2] = r() < 0.08 ? 1.6 : r() < 0.4 ? 1.1 : 0.8;
      this.stars[i * 4 + 3] = 0.25 + r() * 0.6;
    }
    this.ro = new ResizeObserver(() => this.measure());
    this.ro.observe(els.slot);
    this.ro.observe(document.documentElement);
    this.measure();
    this.unsub = onFrame((f) => this.frame(f));
    this.unsubEv = game.on((e) => this.onEvent(e));
    this.view = lookView(game.s);
  }

  destroy(): void {
    this.unsub?.();
    this.unsubEv?.();
    this.ro.disconnect();
    this.lights?.destroy();
  }

  // ------------------------------------------------------------------ geometry

  private measure(): void {
    this.vw = Math.max(1, window.innerWidth);
    this.vh = Math.max(1, window.innerHeight);
    this.dpr = Math.min(SCENE_DPR, window.devicePixelRatio || 1);
    const r = this.els.slot.getBoundingClientRect();
    this.slot = { x: r.left, y: r.top, w: Math.max(40, r.width), h: Math.max(40, r.height) };
    const W = Math.round(this.vw * this.dpr);
    const H = Math.round(this.vh * this.dpr);
    for (const c of [this.els.scene, this.base]) {
      if (c.width !== W || c.height !== H) {
        c.width = W;
        c.height = H;
      }
    }
    const ld = Math.min(LIGHTS_DPR, window.devicePixelRatio || 1);
    this.lights?.resize(Math.round(this.vw * ld), Math.round(this.vh * ld));
    const rs = this.els.root.style;
    rs.setProperty('--slot-x', `${this.slot.x}px`);
    rs.setProperty('--slot-y', `${this.slot.y}px`);
    rs.setProperty('--slot-w', `${this.slot.w}px`);
    rs.setProperty('--slot-h', `${this.slot.h}px`);
    const pc = this.els.plateCanvas;
    pc.style.transform = `translate(${this.slot.x}px, ${this.slot.y}px)`;
    pc.style.width = `${this.slot.w}px`;
    pc.style.height = `${this.slot.h}px`;
    this.plateKey = '';
    this.baseDirty = true;
    this.labelsDirty = true;
    this.lastCam.k = NaN;
  }

  /** The camera that frames a view's bounds in the slot. */
  private fit(b: Rect): Cam {
    // On a narrow screen the globe matters more than the ring around it: let the ring run off
    // the sides.
    if (this.view === 'earth' && this.slot.w < 600) b = { x0: b.x0 * 0.74, x1: b.x1 * 0.74, y0: b.y0 * 0.9, y1: b.y1 * 0.9 };
    // Leave room for the "Hold" prompt at the bottom. In the workshop it sits in the empty
    // middle of the bottom row once that row is open, so the room can use the full height.
    const top = this.view === 'room' ? 10 : 6;
    // On Earth the mics replace the "Hold" prompt.
    const bottom = this.view === 'earth' ? 12 : this.view === 'room' && b.y1 > BENCH.y1 + 20 ? 6 : 44;
    const h = Math.max(40, this.slot.h - top - bottom);
    const k = Math.min(this.slot.w / (b.x1 - b.x0), h / (b.y1 - b.y0));
    return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 - (top - bottom) / (2 * k), k };
  }

  private toScreen(c: Cam, wx: number, wy: number, out: [number, number]): [number, number] {
    out[0] = this.slot.x + this.slot.w / 2 + (wx - c.x) * c.k;
    out[1] = this.slot.y + this.slot.h / 2 + (wy - c.y) * c.k;
    return out;
  }

  // ------------------------------------------------------------------ events

  private onEvent(e: G.GameEvent): void {
    if (game.catchingUp) return;
    if (e.type === 'milestone') {
      this.flash[e.id] = 1;
      this.baseDirty = true;
    }
  }

  // ------------------------------------------------------------------ content signature

  private signature(s: G.GameState): number {
    let h = s.movement * 7919 + (s.ended ? 13 : 0) + s.depth * 31 + s.stations.length * 17;
    for (const id of G.VOICE_IDS) {
      const v = s.voices[id];
      h = (h * 31 + (v.revealed ? 1 : 0) + Math.min(1e6, Math.floor(v.owned)) * 3) % 2147483647;
    }
    // The door's light: Stage 2 progress in 5 % steps.
    if (s.movement === 1 && s.voices.bell.revealed) h = (h * 31 + Math.round(this.stageProgress(s) * 20)) % 2147483647;
    return h;
  }

  private stageProgress(s: G.GameState): number {
    if (s.movement === 3) return 0;
    if (G.canRest(s)) return 1;
    return G.logProgress(s.runEarned, G.REST[s.movement as 1 | 2].runEarned);
  }

  /** Record which objects just arrived (they land with a little bounce). */
  private trackArrivals(s: G.GameState, now: number, quiet: boolean): void {
    for (const id of G.VOICE_IDS) {
      const n = Math.floor(s.voices[id].owned);
      const prev = this.counts[id] ?? 0;
      if (n === prev) continue;
      this.counts[id] = n;
      if (n < prev || quiet) {
        // A start-over (or a load): nothing to animate.
        const a = this.arrivals.at[id];
        if (a && quiet) a.fill(-1e9, 0, Math.min(a.length, n));
        continue;
      }
      let a = this.arrivals.at[id];
      const need = Math.min(n, 4000);
      if (!a || a.length < need) {
        const b = new Float64Array(Math.max(need, (a?.length ?? 0) * 2, 64)).fill(-1e9);
        if (a) b.set(a);
        this.arrivals.at[id] = b;
        a = b;
      }
      // Big batches: only the last 60 bounce, the rest appear.
      const from = Math.max(prev, n - 60);
      for (let i = prev; i < Math.min(n, a.length); i++) a[i] = i >= from ? now - 0.001 * (n - i) : -1e9;
      this.popsUntil = Math.max(this.popsUntil, now + POP_S + 0.1);
    }
  }

  // ------------------------------------------------------------------ frame

  private frame(f: FrameInfo): void {
    const s = game.s;
    const now = (performance.now() - this.t0) / 1000;
    const reduced = isReduced();
    const time = reduced ? 0 : now;

    // A new state (load, debug jump, erase): no landings, snap the camera.
    const fresh = s !== this.stateRef;
    if (fresh) {
      this.stateRef = s;
      this.trans = null;
      this.leaveImg = null;
      this.view = lookView(s);
      this.snapped = false;
      this.counts = {};
      this.trackArrivals(s, now, true);
      this.baseDirty = this.lightsDirty = this.labelsDirty = true;
    } else {
      this.trackArrivals(s, now, game.catchingUp);
    }

    // A new stage: zoom out of the old place into the new one. The old place is drawn as it was
    // (a Rest has already emptied the counts), from the last snapshot.
    const v = lookView(s);
    if (v !== this.view) {
      if (!reduced) {
        const from = this.snapshot ?? G.cloneState(s);
        from.movement = (this.view === 'room' ? 1 : this.view === 'earth' ? 2 : 3) as G.Movement;
        this.trans = { from: this.view, to: v, t0: now, fromCam: { ...this.cam }, fromState: from };
      }
      this.view = v;
      this.viewAt = now;
      this.snapped = false; // the new place's camera starts framed; the transition supplies the motion
      this.snapshot = null;
      this.baseDirty = this.lightsDirty = this.labelsDirty = true;
    }

    const sg = this.signature(s);
    if (sg !== this.sig) {
      this.sig = sg;
      this.baseDirty = this.lightsDirty = this.labelsDirty = true;
      if (!fresh && now - this.snapAt > 0.5) {
        this.snapshot = G.cloneState(s);
        this.snapAt = now;
      }
    }
    // Load the land outlines before the Earth is needed (once the bell is in the room).
    if (!this.prewarmed && (s.movement >= 2 || s.voices.bell.revealed)) {
      this.prewarmed = true;
      loadLand();
      // The next stage's pattern list (Bessel zeros, ~110 ms) is memoised by the engine:
      // build it now, at idle, so the move to the Earth does not stall on the click.
      if (s.movement === 1) idle(() => G.figureList('circle'));
    }
    // Right after the first frames, while the page is still starting (its own GPU set-up stalls
    // the first second anyway), so the two stalls are one.
    if (this.gpuWarm === 0 && this.vw > 1) {
      this.gpuWarm = 1;
      window.setTimeout(() => this.warmGpu(), 0);
    }
    // The goal is ready: prepare the next stage at idle (its first pattern's field and listening
    // spots, the Milky Way) so the click that moves there does not stall.
    if (this.nextWarmed !== s.movement && s.movement < 3 && G.canRest(s)) {
      this.nextWarmed = s.movement;
      const st = G.cloneState(s);
      idle(() => {
        G.rest(st);
        const fig = G.currentFigure(st);
        fieldFor(fig);
        G.antinodeSpots(fig, Math.max(st.stations.length, 4));
      });
    }
    // On the Earth, build the Milky Way in slices at idle, long before space is needed.
    if (s.movement === 2 && !this.bandQueued && !this.trans && now - this.viewAt > 8) {
      this.bandQueued = true;
      idleSlices(() => buildMilkyWay(8));
    }
    if (this.landV !== landVersion()) {
      this.landV = landVersion();
      this.baseDirty = true;
      // Build the globe texture (~50 ms) while the player is still in the workshop, so the
      // move to the Earth does not stall on its first frame.
      if (this.prewarmed && this.view === 'room' && this.landV > 0) idleSlices(() => buildGlobe(8));
    }
    for (const id in this.flash) {
      const k = id as G.VoiceId;
      const v2 = (this.flash[k] ?? 0) - f.dt / 1.2;
      if (v2 <= 0) delete this.flash[k];
      else this.flash[k] = v2;
      this.baseDirty = true;
    }
    // Landing objects: the room redraws while they bounce; elsewhere the static layer takes them
    // in once they have landed.
    const popping = now < this.popsUntil;
    if (popping && this.view === 'room') this.baseDirty = true;
    if (!popping && this.wasPopping) this.baseDirty = true;
    this.wasPopping = popping;

    // Camera.
    const target = this.fit(viewBounds(s, this.view));
    if (!this.snapped || reduced) {
      this.cam = { ...target };
      this.vel = { x: 0, y: 0, lk: 0 };
      this.snapped = true;
    } else {
      const dt = Math.min(f.dt, 1 / 20);
      const w = 2.6; // rad/s: a slow, cinematic pull-back
      const ax = w * w * (target.x - this.cam.x) - 2 * w * this.vel.x;
      const ay = w * w * (target.y - this.cam.y) - 2 * w * this.vel.y;
      const lk = Math.log(this.cam.k);
      const alk = w * w * (Math.log(target.k) - lk) - 2 * w * this.vel.lk;
      this.vel.x += ax * dt;
      this.vel.y += ay * dt;
      this.vel.lk += alk * dt;
      this.cam.x += this.vel.x * dt;
      this.cam.y += this.vel.y * dt;
      this.cam.k = Math.exp(lk + this.vel.lk * dt);
      if (Math.abs(target.x - this.cam.x) < 0.01 / target.k && Math.abs(target.y - this.cam.y) < 0.01 / target.k && Math.abs(target.k / this.cam.k - 1) < 1e-4) {
        this.cam = { ...target };
        this.vel = { x: 0, y: 0, lk: 0 };
      }
    }
    const moved = this.cam.x !== this.lastCam.x || this.cam.y !== this.lastCam.y || this.cam.k !== this.lastCam.k;
    if (moved) {
      this.lastCam = { ...this.cam };
      this.baseDirty = true;
      this.labelsDirty = true;
    }

    // Transition progress.
    let tw = 1;
    if (this.trans) {
      // A long frame (the stage change builds sounds and the new plate) pauses the zoom instead
      // of letting it jump.
      if (f.dt > 0.05) this.trans.t0 += f.dt - 1 / 60;
      tw = clamp((now - this.trans.t0) / 2.8, 0, 1);
      this.baseDirty = true;
      this.labelsDirty = true;
      if (tw >= 1) {
        this.trans = null;
        this.leaveImg = null;
      }
    }
    const e = smooth(tw);

    this.placePlate(e);

    const moving = this.view !== 'room' || !!this.trans;
    if (this.baseDirty) {
      this.renderBase(s, now, e);
      this.baseDirty = false;
      this.sceneDirty = true;
    }
    if (this.sceneDirty || (moving && !reduced)) {
      this.renderScene(s, now, time, e);
      this.sceneDirty = false;
    }

    // Lights.
    if (this.lights) {
      if (this.lightsDirty) {
        this.buildLights(s);
        this.lightsDirty = false;
      }
      const want = this.view === 'room' ? 0 : 1;
      const a = this.trans ? (this.trans.to === this.view ? e : 1 - e) * want : want;
      const n = this.lights.size;
      // Draw while there are lights, and once more after the last one goes (a start-over).
      if (this.lightAlpha !== a || n > 0 || this.lightsDrawn > 0) {
        this.lightAlpha = a;
        this.drawLights(time, a, e);
        this.lightsDrawn = n;
      }
    }

    if (this.labelsDirty || (this.view === 'sky' && !reduced)) {
      this.updateLabels(s, time);
      this.labelsDirty = false;
    }
  }

  // ------------------------------------------------------------------ the plate

  /** Put the WebGL plate (and its hit box) where the camera says the plate is. */
  private placePlate(e: number): void {
    const p = plateFor(this.view);
    const a: [number, number] = [0, 0];
    let cam = this.cam;
    let size = p.size * cam.k;
    if (this.trans) {
      // Ease the plate from where it was in the old place to where it is in the new one.
      const fp = plateFor(this.trans.from);
      const fc = this.transCam(this.trans.from, e, true);
      const tc = this.transCam(this.view, e, false);
      const b: [number, number] = [0, 0];
      this.toScreen(fc, fp.x, fp.y, b);
      this.toScreen(tc, p.x, p.y, a);
      const fs = fp.size * fc.k;
      const ts = p.size * tc.k;
      a[0] = lerp(b[0], a[0], e);
      a[1] = lerp(b[1], a[1], e);
      size = Math.exp(lerp(Math.log(Math.max(1, fs)), Math.log(Math.max(1, ts)), e));
      cam = tc;
    } else {
      this.toScreen(cam, p.x, p.y, a);
    }
    // During a move the plate hides through the middle: the old surface fades out before the
    // camera's morph peaks, and the new one fades in once the sand has formed its new figure.
    // Its surface (plate, sand on the globe, the Sun) swaps while it is hidden.
    const shown: View = this.trans ? (e < 0.5 ? this.trans.from : this.view) : this.view;
    const vis = this.trans ? Math.round(20 * Math.max(1 - smooth(clamp((e - 0.03) / 0.2, 0, 1)), smooth(clamp((e - 0.78) / 0.2, 0, 1)))) / 20 : 1;
    // On Earth the plate's metal is see-through (only the sand shows on the globe).
    const metal = shown === 'earth' ? 0 : 1;
    const key = `${a[0].toFixed(1)}:${a[1].toFixed(1)}:${size.toFixed(1)}:${shown}:${vis}`;
    if (key === this.plateKey) return;
    this.plateKey = key;
    const sl = this.slot;
    const fit = size / Math.min(sl.w, sl.h);
    game.plate?.setLayout({ fit, center: [(a[0] - sl.x) / sl.w, (a[1] - sl.y) / sl.h] });
    if (metal !== this.metal) {
      this.metal = metal;
      game.plate?.setMetal(metal);
    }
    if (shown !== this.surface) {
      this.surface = shown;
      game.plate?.setSurface({ globe: shown === 'earth' ? 1 : 0, sun: shown === 'sky' ? 1 : 0 });
    }
    if (vis !== this.plateVis) {
      this.plateVis = vis;
      this.els.plateCanvas.style.opacity = vis >= 1 ? '' : String(vis);
    }
    this.plateScr.x = a[0];
    this.plateScr.y = a[1];
    this.plateScr.s = size;
    const box = this.els.plateBox;
    box.style.transform = `translate(${(a[0] - size / 2).toFixed(1)}px, ${(a[1] - size / 2).toFixed(1)}px)`;
    box.style.width = `${size.toFixed(1)}px`;
    box.style.height = `${size.toFixed(1)}px`;
    const pad = Math.max(0, (MIN_HIT - size) / 2);
    this.els.hit.style.inset = `${-pad}px`;
    this.els.hit.style.borderRadius = this.view === 'room' ? '18%' : '50%';
  }

  /** Camera of a view during a transition: the old place shrinks away, the new one grows in. */
  private transCam(v: View, e: number, leaving: boolean): Cam {
    if (!this.trans) return this.cam;
    if (leaving) {
      const c = this.trans.fromCam;
      return { x: c.x, y: c.y, k: c.k * Math.exp(lerp(0, Math.log(1 / 14), e)) };
    }
    const c = this.fit(viewBounds(game.s, v));
    return { x: c.x, y: c.y, k: c.k * Math.exp(lerp(Math.log(3.2), 0, e)) };
  }

  // ------------------------------------------------------------------ drawing

  /** Device transform for a camera: world units to device pixels. */
  private setWorld(g: CanvasRenderingContext2D, c: Cam): void {
    const d = this.dpr;
    const k = c.k * d;
    g.setTransform(k, 0, 0, k, (this.slot.x + this.slot.w / 2) * d - c.x * k, (this.slot.y + this.slot.h / 2) * d - c.y * k);
  }

  private visibleRect(c: Cam): Rect {
    const l = this.slot.x + this.slot.w / 2;
    const t = this.slot.y + this.slot.h / 2;
    return { x0: c.x - l / c.k, x1: c.x + (this.vw - l) / c.k, y0: c.y - t / c.k, y1: c.y + (this.vh - t) / c.k };
  }

  private drawStars(g: CanvasRenderingContext2D, count: number, alpha: number): void {
    const d = this.dpr;
    g.setTransform(1, 0, 0, 1, 0, 0);
    const W = this.vw * d;
    const H = this.vh * d;
    const n = Math.min(900, count);
    let last = -1;
    for (let i = 0; i < n; i++) {
      const q = Math.min(32, Math.round(this.stars[i * 4 + 3] * alpha * 32));
      if (q !== last) {
        g.fillStyle = STAR_STYLES[q];
        last = q;
      }
      const sz = this.stars[i * 4 + 2] * d;
      g.fillRect(this.stars[i * 4] * W, this.stars[i * 4 + 1] * H, sz, sz);
    }
  }

  /** One view into the static layer at a camera, with an alpha. */
  private drawViewStatic(g: CanvasRenderingContext2D, v: View, s: G.GameState, c: Cam, alpha: number, now: number): void {
    g.globalAlpha = alpha;
    if (v === 'room') {
      this.setWorld(g, c);
      const ppc = c.k * this.dpr;
      drawRoom(g, {
        s, ppc, view: this.visibleRect(c), now, arrivals: this.arrivals, flash: this.flash,
        next: nextWorkshopVoice(s), stageProgress: this.stageProgress(s),
      });
    } else if (v === 'earth') {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#05080F';
      g.fillRect(0, 0, this.vw * this.dpr, this.vh * this.dpr);
      this.drawStars(g, 320, 0.75);
      this.setWorld(g, c);
      drawEarthStatic(g, this.earthFrame(s, c, now), true);
    } else {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.fillStyle = '#04060C';
      g.fillRect(0, 0, this.vw * this.dpr, this.vh * this.dpr);
      const ba = bandAlpha(s);
      if (ba > 0) {
        // Cover-fit: the band keeps its shape on any window (a phone crops its ends).
        const W = this.vw * this.dpr;
        const H = this.vh * this.dpr;
        const k = Math.max(W / BAND_W, H / BAND_H);
        g.globalAlpha = alpha * ba;
        g.globalCompositeOperation = 'lighter';
        g.drawImage(milkyWay(), (W - BAND_W * k) / 2, (H - BAND_H * k) / 2, BAND_W * k, BAND_H * k);
        g.globalCompositeOperation = 'source-over';
        g.globalAlpha = alpha;
      }
      this.drawStars(g, Math.round(360 + s.depth * 8), 0.85);
      this.setWorld(g, c);
      // The galaxy's glow: it grows with the disc.
      const R = skyDiscRadius(s);
      const cg = g.createRadialGradient(0, 0, SUN_R, 0, 0, R * 1.05);
      cg.addColorStop(0, 'rgba(242,196,109,0.10)');
      cg.addColorStop(0.45, 'rgba(95,201,185,0.045)');
      cg.addColorStop(1, 'rgba(95,201,185,0)');
      g.fillStyle = cg;
      g.save();
      g.scale(1, 0.42);
      g.beginPath();
      g.arc(0, 0, R * 1.05, 0, TAU);
      g.fill();
      g.restore();
      drawSkyStatic(g, this.skyFrame(s, c, now));
    }
    g.globalAlpha = 1;
  }

  private earthFrame(s: G.GameState, c: Cam, now: number): EarthFrame {
    return { s, px: 1 / c.k, now, bornChoir: this.arrivals.at.choir ?? null, bornNave: this.arrivals.at.nave ?? null };
  }

  private skyFrame(s: G.GameState, c: Cam, now: number): SkyFrame {
    return { s, px: 1 / c.k, now, bornSun: this.arrivals.at.sun ?? null, bornPulsar: this.arrivals.at.pulsar ?? null };
  }

  private renderBase(s: G.GameState, now: number, e: number): void {
    const g = this.bg;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.fillStyle = '#05080F';
    g.fillRect(0, 0, this.base.width, this.base.height);
    if (this.trans) {
      if (this.trans.from === 'room') this.drawLeavingRoom(g, e, now);
      else this.drawViewStatic(g, this.trans.from, this.trans.fromState, this.transCam(this.trans.from, e, true), 1 - e, now);
      this.drawViewStatic(g, this.view, s, this.transCam(this.view, e, false), e, now);
    } else {
      this.drawViewStatic(g, this.view, s, this.cam, 1, now);
    }
  }

  /**
   * The first time the canvas draws the Earth or the sky, the GPU builds its programs for those
   * kinds of drawing, and that frame stalls by 50 to 150 ms. While the page is starting (where a
   * lost frame goes unseen) the coming places are drawn once out of sight, so the stage move
   * itself runs smoothly.
   */
  private warmGpu(): void {
    this.gpuWarm = 2;
    const s = game.s;
    if (s.movement >= 3 || this.base.width < 2) return;
    const mk = () => {
      const c = document.createElement('canvas');
      c.width = this.base.width;
      c.height = this.base.height;
      return c;
    };
    // The GPU's programs depend on what is drawn together, so this replays the real frames of each
    // coming move (the middle of the zoom, and the settled place) into two stand-in canvases.
    const bc = mk();
    const sc = mk();
    const saved = { g: this.g, bg: this.bg, base: this.base, trans: this.trans, view: this.view, cam: this.cam, leaveImg: this.leaveImg };
    const now = (performance.now() - this.t0) / 1000;
    const moves: [View, View][] = s.movement === 1 ? [['room', 'earth'], ['earth', 'sky']] : [['earth', 'sky']];
    useGlobeStandIn(true);
    useBandStandIn(true);
    try {
      this.base = bc;
      this.bg = bc.getContext('2d', { alpha: false })!;
      this.g = sc.getContext('2d', { alpha: false })!;
      for (const [from, to] of moves) {
        const fromSt = G.cloneState(s);
        fromSt.movement = (from === 'room' ? 1 : 2) as G.Movement;
        const st = G.cloneState(s);
        st.movement = (to === 'earth' ? 2 : 3) as G.Movement;
        for (const e of [0.5, 1]) {
          this.view = from;
          const fromCam = this.fit(viewBounds(fromSt, from));
          this.view = to;
          this.cam = this.fit(viewBounds(st, to));
          this.trans = e < 1 ? { from, to, t0: 0, fromCam, fromState: fromSt } : null;
          this.leaveImg = null;
          this.renderBase(st, now, e);
          this.renderScene(st, now, now, e);
          // A snapshot makes the GPU render it now, without this thread waiting for it.
          if (typeof createImageBitmap === 'function') {
            void createImageBitmap(sc, 0, 0, 1, 1)
              .then((b) => b.close())
              .catch(() => undefined);
          }
        }
      }
    } finally {
      Object.assign(this, saved);
      useGlobeStandIn(false);
      useBandStandIn(false);
      this.baseDirty = this.sceneDirty = true;
    }
  }

  /**
   * The workshop shrinking away. Thousands of instruments would be drawn again every frame of the
   * zoom; instead they are drawn once, as the zoom begins, and the picture is scaled about the
   * world's centre (the same motion the camera makes).
   */
  private drawLeavingRoom(g: CanvasRenderingContext2D, e: number, now: number): void {
    const tr = this.trans!;
    if (!this.leaveImg || this.leaveImg.width !== this.base.width || this.leaveImg.height !== this.base.height) {
      const c = this.leaveImg ?? document.createElement('canvas');
      c.width = this.base.width;
      c.height = this.base.height;
      const lg = c.getContext('2d', { alpha: false })!;
      lg.setTransform(1, 0, 0, 1, 0, 0);
      lg.fillStyle = '#05080F';
      lg.fillRect(0, 0, c.width, c.height);
      this.drawViewStatic(lg, 'room', tr.fromState, tr.fromCam, 1, now);
      lg.globalAlpha = 1;
      this.leaveImg = c;
    }
    const d = this.dpr;
    const sc = Math.exp(lerp(0, Math.log(1 / 14), e));
    const cx = (this.slot.x + this.slot.w / 2) * d;
    const cy = (this.slot.y + this.slot.h / 2) * d;
    g.setTransform(sc, 0, 0, sc, cx - cx * sc, cy - cy * sc);
    g.globalAlpha = 1 - e;
    g.drawImage(this.leaveImg, 0, 0);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
  }

  private renderScene(s: G.GameState, now: number, time: number, e: number): void {
    const g = this.g;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.drawImage(this.base, 0, 0);
    const views: [View, G.GameState, Cam, number][] = this.trans
      ? [[this.trans.from, this.trans.fromState, this.transCam(this.trans.from, e, true), 1 - e], [this.view, s, this.transCam(this.view, e, false), e]]
      : [[this.view, s, this.cam, 1]];
    for (const [v, st, c, a] of views) {
      if (a <= 0.01 || v === 'room') continue;
      g.globalAlpha = a;
      this.setWorld(g, c);
      if (v === 'earth') {
        const ef = this.earthFrame(st, c, now);
        drawEarthMoving(g, ef, time);
        cities(g, ef, true);
      } else {
        drawSkyMoving(g, this.skyFrame(st, c, now), time);
      }
    }
    g.globalAlpha = 1;
    // A soft vignette keeps the eye in the middle.
    g.setTransform(1, 0, 0, 1, 0, 0);
  }

  // ------------------------------------------------------------------ lights

  private buildLights(s: G.GameState): void {
    if (!this.lights) return;
    const v = this.view;
    if (v === 'room') {
      this.lights.upload(this.lightData, 0);
      return;
    }
    const groups: { id: G.VoiceId; n: number; k: number; of: number; pal: [RGB, RGB]; band: 'ring' | 'inner' | 'outer' }[] = [];
    const ws = WORKSHOP.filter((id) => revealed(s, id));
    ws.forEach((id, k) => groups.push({ id, n: Math.min(owned(s, id), v === 'earth' ? 1500 : 1400), k, of: ws.length, pal: GOLD, band: v === 'earth' ? 'ring' : 'inner' }));
    if (v === 'sky') {
      const es = EARTH_VOICES.filter((id) => revealed(s, id));
      es.forEach((id, k) => groups.push({ id, n: Math.min(owned(s, id), 1200), k, of: es.length, pal: TEAL, band: 'outer' }));
    }
    let total = 0;
    for (const gr of groups) total += gr.n;
    if (this.lightData.length < total * FLOATS) this.lightData = new Float32Array(Math.ceil(total * 1.3) * FLOATS);
    const d = this.lightData;
    const t0 = this.t0;
    let o = 0;
    const R = v === 'earth' ? EARTH_R : SUN_R;
    const disc = skyDiscRadius(s);
    const depthK = clamp(s.depth / 57, 0, 1);
    for (const gr of groups) {
      const born = this.arrivals.at[gr.id];
      const col = mix(gr.pal[0], gr.pal[1], gr.of > 1 ? gr.k / (gr.of - 1) : 0);
      const seed = G.VOICE_IDS.indexOf(gr.id) * 7919;
      for (let i = 0; i < gr.n; i++) {
        const h1 = hash(seed + i * 3);
        const h2 = hash(seed + i * 3 + 1);
        const h3 = hash(seed + i * 3 + 2);
        let r: number;
        let size: number;
        let spiral = 0;
        if (gr.band === 'ring') {
          r = R * (1.2 + 0.07 * gr.k + (h1 - 0.5) * 0.05);
          size = 1.25 + 0.22 * gr.k + h3 * 0.5;
        } else if (gr.band === 'inner') {
          const lo = R * 1.35;
          const hi = lerp(R * 2.4, disc * 0.72, 0.4 + 0.6 * depthK);
          r = lo + (hi - lo) * Math.sqrt((gr.k + h1) / gr.of);
          size = 1.1 + h3 * 0.7;
          spiral = 0.18 + 0.32 * depthK;
        } else {
          const lo = R * 1.8;
          const hi = disc;
          r = lo + (hi - lo) * Math.sqrt((gr.k + h1) / gr.of);
          size = 1.0 + h3 * 0.8;
          spiral = 0.22 + 0.34 * depthK;
        }
        // Evenly round the orbit, then nudged so it does not look like a ruled circle.
        const a0 = (i / Math.max(1, gr.n)) * TAU * 0.999 + h2 * 0.35 + gr.k * 1.7;
        const w = (gr.band === 'ring' ? 0.05 : 0.035) * Math.pow((R * 1.3) / r, 1.4);
        const b = born && i < born.length ? born[i] : -1e9;
        const bt = b > -1e8 ? b : -1e3;
        d[o++] = r;
        d[o++] = a0;
        d[o++] = w;
        d[o++] = size;
        d[o++] = col[0] / 255;
        d[o++] = col[1] / 255;
        d[o++] = col[2] / 255;
        d[o++] = bt;
        d[o++] = spiral;
        d[o++] = h3 * 6.28;
      }
    }
    void t0;
    this.lights.upload(d, total);
  }

  private drawLights(time: number, alpha: number, e: number): void {
    if (!this.lights) return;
    const ld = this.els.lights.width / this.vw;
    const c = this.trans ? this.transCam(this.view, e, false) : this.cam;
    const v = this.view;
    const now = (performance.now() - this.t0) / 1000;
    const lv: LightsView = {
      res: [this.els.lights.width, this.els.lights.height],
      origin: [(this.slot.x + this.slot.w / 2) * ld, (this.slot.y + this.slot.h / 2) * ld],
      cam: [c.x, c.y, c.k * ld],
      cosI: v === 'earth' ? 0.3 : 0.42,
      occ: [0, 0, v === 'earth' ? EARTH_R : SUN_R],
      alpha,
      sizeK: ld * clamp(Math.sqrt(c.k * 2.2), 0.75, 1.6),
      r0: SUN_R * 1.3,
      twinkle: isReduced() ? 0 : 0.35,
      spin: isReduced() ? 0 : 1,
    };
    // Born times are stored on the world clock; the shader compares them with uTime.
    this.lights.draw(isReduced() ? now : time || now, lv);
  }

  // ------------------------------------------------------------------ labels

  private label(key: string, title: string, value: string, x: number, y: number, tone: '' | 'dim' | 'earth' | 'sky' = '', align: 'left' | 'center' = 'left', onPlate = false): void {
    let el = this.labelEls.get(key);
    if (!el) {
      el = document.createElement('div');
      el.className = 'wl';
      el.innerHTML = '<span class="t"></span><span class="v num"></span>';
      this.els.labels.appendChild(el);
      this.labelEls.set(key, el);
    }
    el.dataset.seen = '1';
    const t = el.firstElementChild as HTMLElement;
    const vv = el.lastElementChild as HTMLElement;
    if (t.textContent !== title) {
      t.textContent = title;
      delete el.dataset.w;
    }
    if (vv.textContent !== value) {
      vv.textContent = value;
      vv.hidden = !value;
      delete el.dataset.w;
    }
    const cls = `wl${tone ? ` ${tone}` : ''}`;
    if (el.dataset.cls !== cls) {
      el.dataset.cls = cls;
      el.className = cls + (el.classList.contains('hid') ? ' hid' : '');
    }
    this.placed.push({ el, x, y, center: align === 'center', onPlate });
  }

  /** Keeps labels on screen and drops the less important one where two would overlap. */
  private resolveLabels(): void {
    const kept: number[] = [];
    // Screen furniture the labels must not cover (auto-play chip, the "Hold" prompt).
    const now = performance.now();
    if (now - this.avoidAt > 400) {
      this.avoidAt = now;
      this.avoid.length = 0;
      for (const el of this.els.root.querySelectorAll<HTMLElement>('[data-avoid]')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0) this.avoid.push(r.left, r.top, r.right, r.bottom);
      }
    }
    for (const v of this.avoid) kept.push(v);
    const H = 24;
    const pad = 4;
    for (const p of this.placed) {
      const el = p.el;
      let w = Number(el.dataset.w);
      if (!w) {
        w = el.offsetWidth || 80;
        el.dataset.w = String(w);
      }
      // Inside the world's column: never under the shop card beside it.
      const xLo = Math.max(8, this.slot.x - 16);
      const xHi = Math.min(this.vw - 8, this.slot.x + this.slot.w + 8) - w;
      const x0 = Math.min(Math.max(p.center ? p.x - w / 2 : p.x, xLo), xHi);
      const y0 = Math.min(Math.max(p.y, this.slot.y - 4), this.vh - 8 - H);
      // Where it belongs, else a step up, down or to the side; hidden if none is free.
      let x = x0;
      let y = y0;
      let hit = true;
      for (let c = 0; c < LABEL_TRIES.length && hit; c++) {
        x = Math.min(Math.max(x0 + LABEL_TRIES[c][0] * (w * 0.5 + 6), xLo), xHi);
        y = Math.min(Math.max(y0 + LABEL_TRIES[c][1] * (H + 6), this.slot.y - 4), this.vh - 8 - H);
        hit = !p.onPlate && this.overPlate(x, y, w, H);
        for (let i = 0; !hit && i < kept.length; i += 4) {
          if (x < kept[i + 2] + pad && x + w + pad > kept[i] && y < kept[i + 3] + pad && y + H + pad > kept[i + 1]) hit = true;
        }
      }
      if (hit) {
        x = x0;
        y = y0;
      }
      el.classList.toggle('hid', hit);
      if (!hit) kept.push(x, y, x + w, y + H);
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
    this.placed.length = 0;
  }

  /** Would a label (CSS px rect) cover the plate? Square in the workshop, round elsewhere. */
  private overPlate(x: number, y: number, w: number, h: number): boolean {
    const P = this.plateScr;
    if (P.s <= 0) return false;
    // The plate's own square, inside its shadow and rim.
    const r = P.s * 0.46;
    if (this.view === 'room') return x < P.x + r && x + w > P.x - r && y < P.y + r && y + h > P.y - r;
    const cx = Math.max(x, Math.min(P.x, x + w));
    const cy = Math.max(y, Math.min(P.y, y + h));
    return (cx - P.x) ** 2 + (cy - P.y) ** 2 < (r * 0.98) ** 2;
  }

  private updateLabels(s: G.GameState, time: number): void {
    for (const el of this.labelEls.values()) el.dataset.seen = '';
    this.placed.length = 0;
    const show = !this.trans;
    if (show) {
      const c = this.cam;
      const p: [number, number] = [0, 0];
      const name = (id: G.VoiceId) => instrumentName(id);
      if (this.view === 'room') {
        const near = c.k > 2.4;
        const sl = this.slot;
        const at = (key: string, id: G.VoiceId, r: Rect, value: string, below = false) => {
          // Labels sit above a corner's objects; in the bottom row they sit under them, so they
          // never cover the bench and the plate.
          // The label sits on the edge of the corner's rug, like a name plate.
          this.toScreen(c, r.x0 - 6, below ? r.y1 + 6 : r.y0 - 6, p);
          if (p[0] < sl.x - 40 || p[0] > sl.x + sl.w || p[1] < sl.y - 40 || p[1] > sl.y + sl.h + 30) return;
          this.label(key, name(id), value, p[0] + 8, p[1] - 12);
        };
        const trayRect = (t: { x0: number; x1: number; y0: number; y1: number }): Rect => ({ x0: t.x0, x1: t.x1, y0: t.y0, y1: t.y1 });
        // Forks and glasses: on the bench when close, on the wall racks once they spill over.
        const fw = contentRect(s, 'fork');
        if (near || !fw) at('fork', 'fork', trayRect(FORK_TRAY), countStr(owned(s, 'fork')));
        else at('fork', 'fork', fw, countStr(owned(s, 'fork')));
        if (revealed(s, 'glass')) {
          const gw = contentRect(s, 'glass');
          if (near || !gw) at('glass', 'glass', trayRect(GLASS_TRAY), countStr(owned(s, 'glass')));
          else at('glass', 'glass', gw, countStr(owned(s, 'glass')));
        }
        // The other instruments: a label once their corner holds something.
        for (const id of ['string', 'bowl', 'pipe', 'bell'] as G.VoiceId[]) {
          const r = contentRect(s, id);
          if (r) at(id, id, r, countStr(owned(s, id)), id === 'bowl');
        }
        if (owned(s, 'bell') > 0) {
          const ar = AREAS.door;
          this.toScreen(c, (ar.x0 + ar.x1) / 2, ar.y1, p);
          const pr = this.stageProgress(s);
          this.label('door', 'Stage 2: Earth', pr >= 1 ? 'Ready' : `${Math.floor(pr * 100)}%`, p[0], p[1] - 34, 'earth', 'center');
        }
      } else if (this.view === 'earth') {
        let n = 0;
        for (const id of WORKSHOP) n += owned(s, id);
        this.toScreen(c, EARTH_R * 1.3 * Math.cos(-0.5), EARTH_R * 1.3 * Math.sin(-0.5) * 0.3, p);
        if (n > 0) this.label('ring', 'Workshop instruments', countStr(n), p[0] + 12, p[1] - 13);
        // The list of Earth instruments down the left side, where there is room for it.
        if (this.slot.w >= 560) {
          let k = 0;
          for (const id of EARTH_VOICES) {
            if (!revealed(s, id) || owned(s, id) <= 0) continue;
            this.label(`e-${id}`, name(id), countStr(owned(s, id)), this.slot.x + 8, this.slot.y + 44 + k * 32, 'earth');
            k++;
          }
        }
        this.toScreen(c, 0, -0.27 * EARTH_R, p);
        this.label('pin', 'Your workshop', '', p[0] + 12, p[1] - 13, '', 'left', true);
      } else {
        // The Earth first: its label wins over the others where they meet.
        const [ex, ey] = earthPos(time);
        this.toScreen(c, ex, ey, p);
        this.label('earthp', 'Earth', '', p[0] + 18, p[1] - 13);
        this.toScreen(c, SUN_R * 0.78, SUN_R * 0.78, p);
        if (revealed(s, 'sun')) this.label('sun', name('sun'), countStr(owned(s, 'sun')), p[0] + 6, p[1]);
        let n = 0;
        for (const id of [...WORKSHOP, ...EARTH_VOICES]) n += owned(s, id);
        if (n > 0) {
          const R = skyDiscRadius(s);
          this.toScreen(c, -R * 0.62, -R * 0.42 * 0.62, p);
          this.label('disc', 'Your instruments', countStr(n), p[0], p[1], '', 'center');
        }
        const [bx, by] = blackHoleAt(s);
        this.toScreen(c, bx, by, p);
        // Above the black hole: the Earth's orbit runs below it.
        if (revealed(s, 'perseus')) this.label('bh', name('perseus'), countStr(owned(s, 'perseus')), p[0], p[1] - 58, '', 'center');
        else this.label('bh', name('perseus'), 'Depth 57', p[0], p[1] - 58, 'dim', 'center');
        if (owned(s, 'pulsar') > 0) {
          const R = skyDiscRadius(s);
          const a = hash(1) * TAU;
          const d = 0.55 + 0.4 * hash(2);
          this.toScreen(c, Math.cos(a) * R * d, Math.sin(a) * R * d * 0.42, p);
          this.label('pulsar', name('pulsar'), countStr(owned(s, 'pulsar')), p[0] + 14, p[1] - 30);
        }
      }
    }
    for (const [k, el] of this.labelEls) {
      if (!el.dataset.seen) {
        el.remove();
        this.labelEls.delete(k);
      }
    }
    this.resolveLabels();
  }
}

/** The next workshop instrument still to be revealed. */
export function nextWorkshopVoice(s: G.GameState): G.VoiceId | null {
  for (const id of WORKSHOP) if (!revealed(s, id)) return id;
  return null;
}

