// The plate: a WebGL2 renderer of a vibrating metal plate dusted with sand.
// Grains live in two GPU buffers updated by transform feedback; each frame they are
// splatted into a density buffer, blurred into a height field, and composited over a
// brushed-metal plate lit by a lamp. See docs/PLATE_API.md.

import { GLOBE_ROT, globeToPlate } from './globe';
import {
  CIRCLE_PROFILE_RANGE,
  FigureField,
  fieldFor,
  PROFILE_SAMPLES,
  normalizeFigure,
  sameFigure,
  sphereRotation,
  DEFAULT_SPHERE_VIEW,
  type Figure,
  type NormalizedFigure,
} from './field';
import { DEFAULT_PALETTE, resolvePalette, type PlatePalette } from './palette';
import * as SH from './shaders';
import { renderFigureThumbnail } from './thumbnail';
import {
  PlateUnavailableError,
  type Plate,
  type PlateLayout,
  type PlateOptions,
  type PlateStats,
  type SetFigureOptions,
  type ThumbnailOptions,
} from './types';

// ---------------------------------------------------------------------------
// Tunables (plate units: the plate spans [-1, 1]).

const FIELD_SIZE = 512;          // baked field texture (GPU path)
const FIELD_SIZE_CPU = 256;      // baked field texture (fallback path)
const CUBE_SIZE = 256;
const CUBE_SIZE_CPU = 64;
const GRAIN_R = 0.0014;          // grain radius
const N_REF = 131072;            // grain count at which grains have radius GRAIN_R
const MARGIN = 1.07;             // density buffer covers the plate plus hops past the rim
const Q_SQUARE = 14;             // superellipse exponent of the square plate (rounded corners)
const CLAMP_R = 0.044;           // centre clamp radius
const A0 = 0.05;                 // lift-off threshold
const RIDGE_W = 0.021;           // max ridge half-width (the fringe); the core is ~a third of it
const WARMUP_S = 2.5;            // ignore frame times this long after (re)start
const SETTLE_STEPS = 72;
const GRAIN_STEP = 4096;
const MIN_GRAINS = 16384;

type Domain = 0 | 1;

interface Prog {
  prog: WebGLProgram;
  loc: Map<string, WebGLUniformLocation>;
}

interface Anim { from: number; to: number; a: number; b: number }

interface Transition {
  t: number;
  dur: number;
  cross: boolean;
  toDomain: Domain;
  remapAt: number;
  remapped: boolean;
  newSlot: number;
  gainA: Anim;
  gainB: Anim;
  round: Anim;
  sphere: Anim;
  parity: Anim;
  back: Anim;
  clamp: Anim;
  boil: number;
  boost: number;
}

interface Target {
  tex: WebGLTexture;
  fbo: WebGLFramebuffer;
  w: number;
  h: number;
}

const smoother = (x: number) => x * x * x * (x * (x * 6 - 15) + 10);
function animAt(an: Anim, t: number): number {
  if (t <= an.a) return an.from;
  if (t >= an.b) return an.to;
  return an.from + (an.to - an.from) * smoother((t - an.a) / (an.b - an.a));
}
const hold = (v: number): Anim => ({ from: v, to: v, a: 0, b: 1 });
const qOf = (round: number) => 2 * Math.pow(Q_SQUARE / 2, 1 - round);

function isSmallTouch(): boolean {
  if (typeof window === 'undefined') return false;
  const touch = (navigator.maxTouchPoints ?? 0) > 0;
  return touch && Math.min(window.screen?.width ?? 1e4, window.screen?.height ?? 1e4) < 820;
}

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Brushed-metal grain: long streaks along x, fine variation across y. Tileable. */
function makeBrushNoise(size: number): Uint8Array {
  const R = mulberry32(0x51ed);
  const out = new Float32Array(size * size);
  const lat1 = 8, lat2 = 32;
  const v1 = new Float32Array(lat1), v2 = new Float32Array(lat2);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) {
    const rowA = R();
    const rowB = R();
    for (let k = 0; k < lat1; k++) v1[k] = R();
    for (let k = 0; k < lat2; k++) v2[k] = R();
    const ph1 = R() * lat1, ph2 = R() * lat2;
    for (let x = 0; x < size; x++) {
      const t1 = (x / size) * lat1 + ph1;
      const i1 = Math.floor(t1), f1 = smooth(t1 - i1);
      const a1 = v1[i1 % lat1], b1 = v1[(i1 + 1) % lat1];
      const t2 = (x / size) * lat2 + ph2;
      const i2 = Math.floor(t2), f2 = smooth(t2 - i2);
      const a2 = v2[i2 % lat2], b2 = v2[(i2 + 1) % lat2];
      const n1 = a1 + (b1 - a1) * f1;
      const n2 = a2 + (b2 - a2) * f2;
      out[y * size + x] = 0.42 * rowA + 0.18 * rowB * n1 + 0.26 * n1 + 0.14 * n2;
    }
  }
  // grooves a couple of texels wide
  const tmp = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    const ym = ((y - 1 + size) % size) * size, y0 = y * size, yp = ((y + 1) % size) * size;
    for (let x = 0; x < size; x++) tmp[y0 + x] = 0.25 * out[ym + x] + 0.5 * out[y0 + x] + 0.25 * out[yp + x];
  }
  let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < tmp.length; i++) { lo = Math.min(lo, tmp[i]); hi = Math.max(hi, tmp[i]); }
  const bytes = new Uint8Array(size * size);
  for (let i = 0; i < tmp.length; i++) bytes[i] = Math.round(((tmp[i] - lo) / (hi - lo)) * 255);
  return bytes;
}

function faceDir(face: number, s: number, t: number, out: number[]): void {
  const cx = s * 2 - 1, cy = t * 2 - 1;
  let x: number, y: number, z: number;
  switch (face) {
    case 0: x = 1; y = -cy; z = -cx; break;
    case 1: x = -1; y = -cy; z = cx; break;
    case 2: x = cx; y = 1; z = cy; break;
    case 3: x = cx; y = -1; z = -cy; break;
    case 4: x = cx; y = -cy; z = 1; break;
    default: x = -cx; y = -cy; z = -1;
  }
  const l = Math.hypot(x, y, z);
  out[0] = x / l; out[1] = y / l; out[2] = z / l;
}

// ---------------------------------------------------------------------------

export class PlateImpl implements Plate {
  readonly canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private opts: PlateOptions;

  // GL objects (rebuilt on context restore)
  private pSim!: Prog;
  private pSplat!: Prog;
  private pBakeFlat!: Prog;
  private pBakeCube!: Prog;
  private pBlendFlat!: Prog;
  private pBlendCube!: Prog;
  private pDown!: Prog;
  private pBlur!: Prog;
  private pComp!: Prog;
  private emptyVao!: WebGLVertexArrayObject;
  private bufs: WebGLBuffer[] = [];
  private vaos: WebGLVertexArrayObject[] = [];
  private tfs: WebGLTransformFeedback[] = [];
  private cur = 0;
  private flatTex: WebGLTexture[] = [];
  private flatFbo: WebGLFramebuffer[] = [];
  private cubeTex: WebGLTexture[] | null = null;
  private cubeFbo: WebGLFramebuffer | null = null;
  private cubePlaceholder!: WebGLTexture;
  private profileTex!: WebGLTexture;
  private brushTex!: WebGLTexture;
  private dens: Target | null = null;
  private halfA: Target | null = null;
  private halfB: Target | null = null;
  private quarA: Target | null = null;
  private quarB: Target | null = null;
  private dSize = 0;
  private floatOK = false;
  private fieldSize = FIELD_SIZE;
  private cubeSize = CUBE_SIZE;
  private slotGrad: number[][] = [[4, 4, 4], [4, 4, 4]]; // [domain][slot] mean |∇f| on the lines
  private cpuFlat: (Float32Array | null)[] = [null, null, null];
  private cpuCube: (Float32Array[] | null)[] = [null, null, null];
  private extTimer: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null = null;
  private query: WebGLQuery | null = null;
  private queryPending = false;

  // grains
  private maxGrains: number;
  private grains: number;
  private autoGrains: boolean;

  // figure + transition state
  private target: NormalizedFigure;
  private domain: Domain;
  private slotA = 0;
  private slotB = 1;
  private ga = 1;
  private gb = 0;
  private trans: Transition | null = null;
  private round = 0;          // 0 square .. 1 circle outline
  private sphereMix = 0;      // 0 flat .. 1 sphere shading
  private parityFade = 1;
  private backFade = 1;
  private sandFade = 1; // global sand opacity (reduced-motion figure swaps)
  private fadeSwap: { t: number; dur: number; swapped: boolean } | null = null;
  private clampVis = 1;
  private qPrev = Q_SQUARE;
  private qNow = Q_SQUARE;
  private remapFlag = 0;
  private boil = 0;
  private boost = 0;
  private ringdown = 0;

  // excitation
  private driveT = 0;
  private driveE = 0;
  private bowT = 0;
  private bowE = 0;
  private bowPlate = [0.97, -0.28];
  private kickG = 0;
  private kickL = 0;
  private kickPlate = [0, 0];
  private kickAge = 10;
  /** Seconds since a figure change finished: drives the shine that runs along the new lines. */
  private shineAge = 10;
  private kickStrength = 0;
  private reduced: boolean;
  /** Opacity of the bare metal: 1 = a plate, 0 = only the sand (drawn over a globe). */
  private metalA = 1;
  /** 0..1: the flat pattern is laid on a globe (Stage 2). */
  private globeK = 0;
  /** 0..1: the sphere is drawn as a star (Stage 3). */
  private sunK = 0;
  private globeTmp = [0, 0];

  // sphere
  private spin = DEFAULT_SPHERE_VIEW.spin;
  private rot = new Float32Array(9);
  private view = { ...DEFAULT_SPHERE_VIEW };

  // layout
  private fit: number;
  private center: [number, number];
  private W = 0;
  private H = 0;
  private dpr = 1;
  private half = 100;
  private cx = 0;
  private cyDown = 0;
  private maxDpr: number;
  private dprCap: number;

  // palette
  private palFrom = new Float32Array(32);
  private palTo = new Float32Array(32);
  private pal = new Float32Array(32);
  private palT = 1;
  private palDur = 0;
  private paletteSrc: PlatePalette;

  // loop
  private raf = 0;
  private running = false;
  private userPaused = false;
  private hiddenPaused = false;
  private lost = false;
  private destroyed = false;
  private lastNow = 0;
  private time = 0;
  private frame = 0;
  private resizePending = true;
  private ro: ResizeObserver | null = null;
  private mql: MediaQueryList | null = null;
  private fpsCount = 0;
  private fpsT0 = 0;
  private emaInterval = 16.7;
  private warm = 0;
  private slowFor = 0;
  private roomFor = 0;
  private statsObj: PlateStats;
  private scratch: number[] = [0, 0, 0];

  constructor(canvas: HTMLCanvasElement, opts: PlateOptions = {}) {
    this.canvas = canvas;
    this.opts = opts;
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    });
    if (!gl) throw new PlateUnavailableError('no-webgl2', 'WebGL2 is not available in this browser.');
    this.gl = gl;

    this.maxGrains = Math.max(MIN_GRAINS, Math.round((opts.maxGrains ?? 262144) / GRAIN_STEP) * GRAIN_STEP);
    this.autoGrains = opts.grains === undefined || opts.grains === 'auto';
    this.grains = this.autoGrains ? (isSmallTouch() ? 65536 : 131072) : this.clampGrains(opts.grains as number);
    this.grains = Math.min(this.grains, this.maxGrains);
    this.fit = opts.fit ?? 0.86;
    this.center = [opts.center?.[0] ?? 0.5, opts.center?.[1] ?? 0.5];
    this.maxDpr = opts.maxDpr ?? 2;
    this.dprCap = this.maxDpr;
    this.reduced = opts.reducedMotion ?? (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (opts.sphereTilt !== undefined) this.view.tilt = opts.sphereTilt;
    if (opts.sphereRoll !== undefined) this.view.roll = opts.sphereRoll;
    this.paletteSrc = { ...DEFAULT_PALETTE, ...(opts.palette ?? {}) } as PlatePalette;
    resolvePalette(this.paletteSrc, DEFAULT_PALETTE, this.pal);
    this.palTo.set(this.pal);
    this.palFrom.set(this.pal);

    this.target = normalizeFigure(opts.figure ?? { shape: 'square', m: 1, n: 2, variant: 0 });
    this.domain = this.target.shape === 'sphere' ? 1 : 0;
    this.applyShapeInstant();
    this.driveT = this.driveE = Math.max(0, Math.min(1, opts.drive ?? 0));

    this.statsObj = {
      fps: 0, frameMs: 0, gpuMs: null, cpuMs: 0, grains: this.grains, dpr: 1, platePx: 0, floatPipeline: false,
    };

    this.initGL();
    this.resize();
    this.bakeInto(this.target, this.domain, this.slotA);
    this.seed(opts.settled !== false);

    canvas.addEventListener('webglcontextlost', this.onLost, false);
    canvas.addEventListener('webglcontextrestored', this.onRestored, false);
    if (opts.autoResize !== false && typeof ResizeObserver !== 'undefined') {
      this.ro = new ResizeObserver(() => { this.resizePending = true; });
      this.ro.observe(canvas);
      this.watchDpr();
    }
    if (opts.pauseWhenHidden !== false && typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibility);
      this.hiddenPaused = document.visibilityState === 'hidden';
    }
    this.start();
  }

  // ------------------------------------------------------------------ public API

  get figure(): Figure {
    return { ...this.target };
  }

  get stats(): PlateStats {
    return this.statsObj;
  }

  setFigure(f: Figure, opts: SetFigureOptions = {}): void {
    const nf = normalizeFigure(f);
    if (sameFigure(nf, this.target)) return;
    this.target = nf;
    if (this.lost) return;
    if (this.reduced) {
      // Reduced motion: no flight, no boil. The sand fades out, the new figure is laid
      // down already settled, and it fades back in. A request that arrives before the
      // swap simply changes what is laid down.
      if (!this.fadeSwap || this.fadeSwap.swapped) this.fadeSwap = { t: 0, dur: 0.7, swapped: false };
      return;
    }
    this.fadeSwap = null;
    this.sandFade = 1;
    this.collapse();
    const toDomain: Domain = nf.shape === 'sphere' ? 1 : 0;
    const cross = toDomain !== this.domain;
    let ms = opts.ms ?? 2200;
    if (cross) ms = Math.max(ms, 1600);
    const dur = Math.max(0.05, ms / 1000);
    const roundT = nf.shape === 'square' ? 0 : 1;
    const sphT = toDomain;
    const clampT = this.opts.clamp === false || toDomain === 1 ? 0 : 1;

    if (!cross) {
      const slot = (this.slotA + 1) % 3;
      this.bakeInto(nf, this.domain, slot);
      this.slotB = slot;
      this.gb = 0;
      this.trans = {
        t: 0, dur, cross: false, toDomain, remapAt: 2, remapped: true, newSlot: slot,
        gainA: { from: this.ga, to: 0, a: 0, b: 0.62 },
        gainB: { from: 0, to: 1, a: 0.04, b: 0.66 },
        round: { from: this.round, to: roundT, a: 0, b: 0.85 },
        sphere: { from: this.sphereMix, to: sphT, a: 0, b: 0.6 },
        parity: { from: this.parityFade, to: 1, a: 0, b: 0.5 },
        back: { from: this.backFade, to: 1, a: 0, b: 0.5 },
        clamp: { from: this.clampVis, to: clampT, a: 0, b: 0.6 },
        boil: this.reduced ? 0 : 0.22,
        boost: this.reduced ? 0.7 : 1.0,
      };
    } else {
      const slot = 0;
      this.bakeInto(nf, toDomain, slot);
      const toSphere = toDomain === 1;
      const ra = 0.42;
      this.trans = {
        t: 0, dur, cross: true, toDomain, remapAt: ra, remapped: false, newSlot: slot,
        gainA: { from: this.ga, to: 0, a: 0, b: ra - 0.04 },
        gainB: { from: 0, to: 1, a: ra + 0.04, b: 1 },
        round: toSphere ? { from: this.round, to: 1, a: 0, b: ra - 0.06 } : { from: 1, to: roundT, a: ra + 0.08, b: 0.95 },
        sphere: toSphere ? { from: this.sphereMix, to: 1, a: 0.3, b: 0.66 } : { from: this.sphereMix, to: 0, a: 0.24, b: 0.58 },
        parity: toSphere ? { from: this.parityFade, to: 0, a: 0.1, b: ra - 0.02 } : hold(1),
        back: toSphere ? hold(1) : { from: 0, to: 1, a: ra + 0.02, b: 0.82 },
        clamp: { from: this.clampVis, to: clampT, a: toSphere ? 0 : ra, b: toSphere ? ra - 0.1 : 0.9 },
        boil: this.reduced ? 0.05 : 0.34,
        boost: this.reduced ? 0.6 : 0.9,
      };
    }
  }

  setDrive(level: number): void {
    this.driveT = Math.max(0, Math.min(1, Number(level) || 0));
  }

  bow(level: number, x?: number, y?: number): void {
    this.bowT = Math.max(0, Math.min(1, Number(level) || 0));
    if (x !== undefined && y !== undefined && Number.isFinite(x) && Number.isFinite(y)) {
      // The contact sits where the finger is (pulled inside the rim), so the glow and the
      // jumping sand start under it.
      const q = this.qNow;
      const ax = Math.abs(x), ay = Math.abs(y);
      const m = Math.max(ax, ay);
      const rho = m < 1e-6 ? 0 : m * Math.pow(Math.pow(ax / m, q) + Math.pow(ay / m, q), 1 / q);
      const k = rho > 0.9 ? 0.9 / rho : 1;
      this.bowPlate[0] = x * k;
      this.bowPlate[1] = y * k;
    }
  }

  kick(strength: number, x?: number, y?: number): void {
    const s = Math.max(0, Math.min(2, Number(strength) || 0));
    this.kickG = Math.min(1.6, this.kickG + s * 0.85);
    if (x !== undefined && y !== undefined && Number.isFinite(x) && Number.isFinite(y)) {
      this.kickPlate[0] = x;
      this.kickPlate[1] = y;
      this.kickL = Math.min(2, this.kickL + s * 1.3);
      this.kickAge = 0;
      this.kickStrength = Math.min(1.5, s);
    }
  }

  setPalette(p: Partial<PlatePalette>, opts: { ms?: number } = {}): void {
    this.paletteSrc = { ...this.paletteSrc, ...p } as PlatePalette;
    this.palFrom.set(this.pal);
    resolvePalette(this.paletteSrc, DEFAULT_PALETTE, this.palTo);
    const ms = this.reduced ? 0 : opts.ms ?? 0;
    this.palDur = ms / 1000;
    this.palT = ms > 0 ? 0 : 1;
    if (ms <= 0) this.pal.set(this.palTo);
  }

  setReducedMotion(on: boolean): void {
    this.reduced = !!on;
  }

  setMetal(alpha: number): void {
    this.metalA = Math.max(0, Math.min(1, alpha));
  }

  setSurface(s: { globe?: number; sun?: number }): void {
    if (s.globe !== undefined) this.globeK = Math.max(0, Math.min(1, Number(s.globe) || 0));
    if (s.sun !== undefined) this.sunK = Math.max(0, Math.min(1, Number(s.sun) || 0));
  }

  setGrains(n: number | 'auto'): void {
    if (n === 'auto') {
      this.autoGrains = true;
      return;
    }
    this.autoGrains = false;
    this.applyGrainCount(this.clampGrains(n));
  }

  setLayout(l: PlateLayout): void {
    if (l.fit !== undefined) this.fit = Math.max(0.05, Math.min(1.5, l.fit));
    if (l.center) this.center = [l.center[0], l.center[1]];
    this.layoutPlate();
  }

  resize(): void {
    this.resizePending = false;
    const c = this.canvas;
    const dpr = Math.min(this.dprCap, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);
    const cw = c.clientWidth || c.width || 300;
    const ch = c.clientHeight || c.height || 150;
    const W = Math.max(1, Math.round(cw * dpr));
    const H = Math.max(1, Math.round(ch * dpr));
    this.dpr = dpr;
    if (W !== this.W || H !== this.H) {
      this.W = W;
      this.H = H;
      c.width = W;
      c.height = H;
    }
    this.layoutPlate();
  }

  pause(): void {
    this.userPaused = true;
    this.stop();
  }

  resume(): void {
    this.userPaused = false;
    this.start();
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stop();
    this.canvas.removeEventListener('webglcontextlost', this.onLost, false);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored, false);
    this.ro?.disconnect();
    this.mql?.removeEventListener('change', this.onDpr);
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', this.onVisibility);
    if (!this.gl.isContextLost()) this.freeGL();
  }

  renderThumbnail(f: Figure, sizePx: number, opts: ThumbnailOptions = {}): HTMLCanvasElement {
    return renderFigureThumbnail(f, sizePx, { color: this.paletteSrc.sand, ...opts });
  }

  clientToPlate(clientX: number, clientY: number): { x: number; y: number; inside: boolean } {
    const r = this.canvas.getBoundingClientRect();
    const sx = r.width > 0 ? this.W / r.width : 1;
    const sy = r.height > 0 ? this.H / r.height : 1;
    const px = (clientX - r.left) * sx;
    const py = (clientY - r.top) * sy;
    const x = (px - this.cx) / this.half;
    const y = (py - this.cyDown) / this.half;
    const q = this.qNow;
    const ax = Math.abs(x), ay = Math.abs(y);
    const m = Math.max(ax, ay, 1e-9);
    const rho = m * Math.pow(Math.pow(ax / m, q) + Math.pow(ay / m, q), 1 / q);
    return { x, y, inside: rho <= 1 };
  }

  plateToClient(x: number, y: number): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    const sx = this.W > 0 ? r.width / this.W : 1;
    const sy = this.H > 0 ? r.height / this.H : 1;
    return { x: r.left + (this.cx + x * this.half) * sx, y: r.top + (this.cyDown + y * this.half) * sy };
  }

  plateRect(): { left: number; top: number; size: number } {
    const a = this.plateToClient(-1, -1);
    const b = this.plateToClient(1, 1);
    return { left: a.x, top: a.y, size: b.x - a.x };
  }

  settle(): void {
    if (this.lost) return;
    this.fadeSwap = null;
    this.sandFade = 1;
    this.snapTransition();
    this.seed(true);
  }

  /** Pour fresh sand evenly over the plate (it forms the figure when driven). */
  scatter(): void {
    if (this.lost) return;
    this.seed(false);
  }

  // ------------------------------------------------------------------ loop

  private start(): void {
    if (this.running || this.destroyed || this.userPaused || this.hiddenPaused || this.lost) return;
    this.running = true;
    this.lastNow = 0;
    this.warm = 0;
    this.slowFor = 0;
    this.roomFor = 0;
    this.raf = requestAnimationFrame(this.tick);
  }

  private stop(): void {
    this.running = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private tick = (now: number): void => {
    if (!this.running) return;
    this.raf = requestAnimationFrame(this.tick);
    const t0 = performance.now();
    let dt = this.lastNow ? (now - this.lastNow) / 1000 : 1 / 60;
    if (this.lastNow) this.measure(now - this.lastNow, dt);
    this.lastNow = now;
    dt = Math.min(Math.max(dt, 0), 1 / 20);
    if (this.lost) return;
    if (this.resizePending) this.resize();
    this.update(dt);
    this.render(dt);
    this.statsObj.cpuMs = this.statsObj.cpuMs * 0.9 + (performance.now() - t0) * 0.1;
  };

  private measure(intervalMs: number, dt: number): void {
    const st = this.statsObj;
    this.emaInterval = this.emaInterval * 0.92 + intervalMs * 0.08;
    st.frameMs = this.emaInterval;
    this.fpsCount++;
    const now = performance.now();
    if (!this.fpsT0) this.fpsT0 = now;
    if (now - this.fpsT0 >= 1000) {
      st.fps = (this.fpsCount * 1000) / (now - this.fpsT0);
      this.fpsCount = 0;
      this.fpsT0 = now;
    }
    if (!this.autoGrains) return;
    // ignore start-up hitches (shader compile, first bakes) and long stalls (tab switches, debugger)
    this.warm += dt;
    if (this.warm < WARMUP_S || intervalMs > 250) return;
    // adapt: step down when frames run long, up when the GPU has room
    if (this.emaInterval > 21) {
      this.slowFor += dt;
      this.roomFor = 0;
    } else {
      this.slowFor = Math.max(0, this.slowFor - dt * 0.5);
      const gpu = st.gpuMs;
      if (gpu !== null && gpu < 4.5 && this.emaInterval < 18.5) this.roomFor += dt;
      else this.roomFor = 0;
    }
    if (this.slowFor > 1.6) {
      this.slowFor = 0;
      if (this.grains > 32768) this.applyGrainCount(this.clampGrains(this.grains * 0.72));
      else if (this.dprCap > 1) {
        this.dprCap = Math.max(1, this.dprCap - 0.5);
        this.resizePending = true;
      }
    }
    if (this.roomFor > 6 && this.grains < Math.min(this.maxGrains, 196608)) {
      this.roomFor = 0;
      this.applyGrainCount(this.clampGrains(this.grains * 1.25));
    }
  }

  private update(dt: number): void {
    this.time += dt;
    this.frame = (this.frame + 1) >>> 0;
    // excitation envelopes
    this.driveE += (this.driveT - this.driveE) * (1 - Math.exp(-dt / 0.35));
    const tau = this.bowT > this.bowE ? 0.07 : 0.4;
    this.bowE += (this.bowT - this.bowE) * (1 - Math.exp(-dt / tau));
    this.kickG *= Math.exp(-dt / 0.22);
    this.kickL *= Math.exp(-dt / 0.16);
    this.kickAge += dt;
    this.shineAge += dt;
    // sphere
    const spinRate = this.reduced ? 0 : this.opts.sphereSpin ?? (2 * Math.PI) / 100;
    this.spin += dt * spinRate;
    this.view.spin = this.spin;
    sphereRotation(this.view, this.rot);

    // reduced-motion figure change: fade out, swap, fade in
    const fs = this.fadeSwap;
    if (fs) {
      fs.t = Math.min(1, fs.t + dt / fs.dur);
      if (!fs.swapped && fs.t >= 0.45) {
        fs.swapped = true;
        this.snapTransition();
        this.seed(true);
      }
      this.sandFade = fs.t < 0.45 ? 1 - smoother(fs.t / 0.45) : smoother(Math.max(0, fs.t - 0.55) / 0.45);
      if (fs.t >= 1) {
        this.fadeSwap = null;
        this.sandFade = 1;
      }
    }

    // transition
    this.boil = 0;
    const tr = this.trans;
    if (tr) {
      tr.t = Math.min(1, tr.t + dt / tr.dur);
      const t = tr.t;
      if (tr.cross && !tr.remapped && t >= tr.remapAt) {
        tr.remapped = true;
        this.domain = tr.toDomain;
        this.slotB = tr.newSlot;
        this.slotA = (tr.newSlot + 1) % 3;
        this.remapFlag = tr.toDomain === 1 ? 1 : 2;
      }
      if (tr.cross && !tr.remapped) {
        this.ga = animAt(tr.gainA, t);
        this.gb = 0;
      } else if (tr.cross) {
        this.ga = 0;
        this.gb = animAt(tr.gainB, t);
      } else {
        this.ga = animAt(tr.gainA, t);
        this.gb = animAt(tr.gainB, t);
      }
      this.round = animAt(tr.round, t);
      this.sphereMix = animAt(tr.sphere, t);
      this.parityFade = tr.cross && tr.remapped && tr.toDomain === 1 ? 1 : animAt(tr.parity, t);
      this.backFade = animAt(tr.back, t);
      this.clampVis = animAt(tr.clamp, t);
      // the plate is re-tuned: energy rises fast, holds through the morph, then rings down
      const rise = smoother(Math.min(1, t / 0.12));
      if (tr.cross) {
        const g = (t - tr.remapAt) / 0.22;
        this.boil = tr.boil * Math.exp(-g * g);
      } else {
        // a lift as the plate is re-tuned: sand leaves the old lines and spreads over each cell
        const g = (t - 0.2) / 0.13;
        this.boil = tr.boil * Math.exp(-g * g);
      }
      this.boost = tr.boost * rise;
      if (t >= 1) {
        this.slotA = this.slotB;
        this.ga = 1;
        this.gb = 0;
        this.slotB = (this.slotA + 1) % 3;
        this.ringdown = Math.max(this.ringdown, tr.boost);
        this.trans = null;
        if (!this.reduced) this.shineAge = 0;
      }
    } else {
      this.ringdown *= Math.exp(-dt / 1.1);
      this.boost = this.ringdown;
    }
    this.qPrev = this.qNow;
    this.qNow = qOf(this.round);

    // palette crossfade
    if (this.palT < 1) {
      this.palT = Math.min(1, this.palT + dt / Math.max(1e-3, this.palDur));
      const e = smoother(this.palT);
      for (let i = 0; i < 32; i++) this.pal[i] = this.palFrom[i] + (this.palTo[i] - this.palFrom[i]) * e;
    }
  }

  private energy(): number {
    return 0.5 * this.driveE + 1.15 * this.bowE + this.boost;
  }

  // ------------------------------------------------------------------ rendering

  private render(dt: number): void {
    const gl = this.gl;
    const timer = this.passProbe ? null : this.extTimer;
    if (timer && this.query) {
      if (this.queryPending) {
        const avail = gl.getQueryParameter(this.query, gl.QUERY_RESULT_AVAILABLE);
        if (avail) {
          const disjoint = gl.getParameter(timer.GPU_DISJOINT_EXT);
          if (!disjoint) this.statsObj.gpuMs = (gl.getQueryParameter(this.query, gl.QUERY_RESULT) as number) / 1e6;
          this.queryPending = false;
        }
      }
      if (!this.queryPending) gl.beginQuery(timer.TIME_ELAPSED_EXT, this.query);
    }

    if (this.passProbe) {
      this.probePasses(dt);
    } else {
      for (let k = 0; k < this.stress; k++) {
        this.simStep(dt / this.stress, false);
        this.splat();
        this.blur();
        this.composite();
      }
    }

    if (timer && this.query && !this.queryPending) {
      gl.endQuery(timer.TIME_ELAPSED_EXT);
      this.queryPending = true;
    }
  }

  // ---- debug: render the whole pipeline k times per frame, to measure throughput at full GPU clocks
  private stress = 1;
  debugStress(k: number): void {
    this.stress = Math.max(1, Math.min(64, Math.round(k)));
  }

  // ---- debug: per-pass GPU timing (timer queries cannot nest, so the frame query is skipped meanwhile)
  private passProbe: { frames: number; sums: number[]; n: number; resolve: (r: Record<string, number>) => void; pending: WebGLQuery[][] } | null = null;

  /** Debug only: mean GPU ms per pass over `frames` frames (needs EXT_disjoint_timer_query_webgl2). */
  debugPassTimes(frames = 60): Promise<Record<string, number> | null> {
    if (!this.extTimer) return Promise.resolve(null);
    return new Promise((resolve) => {
      this.passProbe = { frames, sums: [0, 0, 0, 0], n: 0, resolve: resolve as (r: Record<string, number>) => void, pending: [] };
    });
  }

  private probePasses(dt: number): void {
    const gl = this.gl;
    const pr = this.passProbe!;
    const T = this.extTimer!;
    // collect finished frames
    for (let i = pr.pending.length - 1; i >= 0; i--) {
      const qs = pr.pending[i];
      if (!qs.every((q) => gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE))) continue;
      if (!gl.getParameter(T.GPU_DISJOINT_EXT)) {
        qs.forEach((q, k) => (pr.sums[k] += (gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6));
        pr.n++;
      }
      qs.forEach((q) => gl.deleteQuery(q));
      pr.pending.splice(i, 1);
    }
    const passes = [() => this.simStep(dt, false), () => this.splat(), () => this.blur(), () => this.composite()];
    const qs: WebGLQuery[] = [];
    if (this.queryPending) {
      // the frame query is still in flight: collect it, render this frame untimed
      if (this.query && gl.getQueryParameter(this.query, gl.QUERY_RESULT_AVAILABLE)) this.queryPending = false;
      passes.forEach((f) => f());
    } else {
      for (const f of passes) {
        const q = gl.createQuery()!;
        gl.beginQuery(T.TIME_ELAPSED_EXT, q);
        f();
        gl.endQuery(T.TIME_ELAPSED_EXT);
        qs.push(q);
      }
      pr.pending.push(qs);
    }
    if (pr.n >= pr.frames) {
      const k = 1 / pr.n;
      pr.resolve({ sim: pr.sums[0] * k, splat: pr.sums[1] * k, blur: pr.sums[2] * k, composite: pr.sums[3] * k, frames: pr.n });
      pr.pending.forEach((q) => q.forEach((x) => gl.deleteQuery(x)));
      this.passProbe = null;
    }
  }

  private bindFields(p: Prog, unitBase: number): void {
    const gl = this.gl;
    const L = p.loc;
    const flatA = this.domain === 0 ? this.flatTex[this.slotA] : this.flatTex[0];
    const flatB = this.domain === 0 ? this.flatTex[this.slotB] : this.flatTex[0];
    const cubeA = this.domain === 1 && this.cubeTex ? this.cubeTex[this.slotA] : this.cubePlaceholder;
    const cubeB = this.domain === 1 && this.cubeTex ? this.cubeTex[this.slotB] : this.cubePlaceholder;
    gl.activeTexture(gl.TEXTURE0 + unitBase);
    gl.bindTexture(gl.TEXTURE_2D, flatA);
    gl.activeTexture(gl.TEXTURE0 + unitBase + 1);
    gl.bindTexture(gl.TEXTURE_2D, flatB);
    gl.activeTexture(gl.TEXTURE0 + unitBase + 2);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, cubeA);
    gl.activeTexture(gl.TEXTURE0 + unitBase + 3);
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, cubeB);
    gl.uniform1i(L.get('uFieldA') ?? null, unitBase);
    gl.uniform1i(L.get('uFieldB') ?? null, unitBase + 1);
    gl.uniform1i(L.get('uCubeA') ?? null, unitBase + 2);
    gl.uniform1i(L.get('uCubeB') ?? null, unitBase + 3);
    gl.uniform2f(L.get('uGain') ?? null, this.ga, this.gb);
    gl.uniform1i(L.get('uDomain') ?? null, this.domain);
    gl.uniformMatrix3fv(L.get('uRot') ?? null, false, this.rot);
  }

  /** Domain coordinates of a plate point (flat: as is; sphere: body frame of the visible point). */
  private toDomain(x: number, y: number, out: number[]): void {
    if (this.domain === 0) {
      if (this.globeK > 0.5) {
        // On the globe a point on screen shows a different plate point (see globe.ts).
        globeToPlate(x, y, this.globeTmp);
        out[0] = this.globeTmp[0]; out[1] = this.globeTmp[1]; out[2] = 0;
        return;
      }
      out[0] = x; out[1] = y; out[2] = 0;
      return;
    }
    const r2 = x * x + y * y;
    const s = r2 > 1 ? 1 / Math.sqrt(r2) : 1;
    const vx = x * s, vy = -y * s, vz = Math.sqrt(Math.max(0, 1 - r2 * s * s));
    const R = this.rot;
    out[0] = R[0] * vx + R[1] * vy + R[2] * vz;
    out[1] = R[3] * vx + R[4] * vy + R[5] * vz;
    out[2] = R[6] * vx + R[7] * vy + R[8] * vz;
  }

  private simStep(dt: number, settle: boolean): void {
    const gl = this.gl;
    const p = this.pSim;
    const L = p.loc;
    gl.useProgram(p.prog);
    this.bindFields(p, 0);
    gl.uniform1f(L.get('uDt') ?? null, dt);
    gl.uniform1ui(L.get('uFrame') ?? null, this.frame);
    gl.uniform1f(L.get('uEnergy') ?? null, this.energy());
    gl.uniform1f(L.get('uBoil') ?? null, this.boil);
    gl.uniform1f(L.get('uKickGlobal') ?? null, this.kickG);
    const s = this.scratch;
    this.toDomain(this.bowPlate[0], this.bowPlate[1], s);
    gl.uniform4f(L.get('uBow') ?? null, s[0], s[1], s[2], this.bowE > 0.01 ? 0.5 : 0);
    this.toDomain(this.kickPlate[0], this.kickPlate[1], s);
    gl.uniform4f(L.get('uKick') ?? null, s[0], s[1], s[2], this.kickL);
    gl.uniform2f(L.get('uQ') ?? null, this.qPrev, this.qNow);
    gl.uniform1i(L.get('uRemap') ?? null, settle ? 0 : this.remapFlag);
    gl.uniform1f(L.get('uReduced') ?? null, this.reduced ? 1 : 0);
    gl.uniform1i(L.get('uSettle') ?? null, settle ? 1 : 0);
    gl.uniform1f(L.get('uA0') ?? null, A0);
    gl.uniform1f(L.get('uRidgeW') ?? null, RIDGE_W);
    gl.uniform1f(L.get('uClampR') ?? null, this.clampVis > 0.5 && this.domain === 0 ? CLAMP_R * 1.06 : 0);
    const sg = this.slotGrad[this.domain];
    const gw = this.ga + this.gb;
    const lineGrad = gw > 1e-3 ? (sg[this.slotA] * this.ga + sg[this.slotB] * this.gb) / gw : sg[this.slotB];
    gl.uniform1f(L.get('uGFloor') ?? null, 0.6 * lineGrad * Math.min(1, gw));
    if (!settle) this.remapFlag = 0;
    if (!settle) this.qPrev = this.qNow;

    const src = this.cur, dst = 1 - this.cur;
    gl.bindVertexArray(this.vaos[src]);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, this.tfs[dst]);
    gl.enable(gl.RASTERIZER_DISCARD);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArrays(gl.POINTS, 0, this.grains);
    gl.endTransformFeedback();
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    gl.bindVertexArray(null);
    this.cur = dst;
  }

  private splat(): void {
    const gl = this.gl;
    const d = this.dens!;
    const p = this.pSplat;
    const L = p.loc;
    gl.bindFramebuffer(gl.FRAMEBUFFER, d.fbo);
    gl.viewport(0, 0, d.w, d.h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(p.prog);
    gl.uniform1i(L.get('uDomain') ?? null, this.domain);
    gl.uniformMatrix3fv(L.get('uRot') ?? null, false, this.rot);
    gl.uniform1f(L.get('uMarginInv') ?? null, this.marginInv());
    gl.uniform1f(L.get('uViewPx') ?? null, d.w);
    const ratio = Math.min(1.5, Math.max(0.8, Math.sqrt(N_REF / this.grains)));
    gl.uniform1f(L.get('uGrainPx') ?? null, GRAIN_R * this.half * ratio);
    const lx = -0.95, ly = -1.15, ll = Math.hypot(lx, ly);
    gl.uniform2f(L.get('uShadowDir') ?? null, (-lx / ll) * 1.1, (-ly / ll) * 1.1);
    gl.uniform1f(L.get('uParityFade') ?? null, this.parityFade);
    gl.uniform1f(L.get('uBackFade') ?? null, this.backFade);
    gl.uniform1f(L.get('uWeight') ?? null, (this.floatOK ? 1 : 1 / 8) * this.sandFade);
    gl.uniform1f(L.get('uGlobe') ?? null, this.domain === 0 ? this.globeK : 0);
    gl.uniformMatrix3fv(L.get('uGlobeRot') ?? null, false, GLOBE_ROT);
    gl.bindVertexArray(this.vaos[this.cur]);
    gl.uniform1i(L.get('uPass') ?? null, 1);
    gl.drawArrays(gl.POINTS, 0, this.grains);
    gl.uniform1i(L.get('uPass') ?? null, 0);
    gl.drawArrays(gl.POINTS, 0, this.grains);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  }

  private fsPass(t: Target): void {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo);
    gl.viewport(0, 0, t.w, t.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  private blur(): void {
    const gl = this.gl;
    gl.bindVertexArray(this.emptyVao);
    const down = this.pDown, bl = this.pBlur;
    gl.activeTexture(gl.TEXTURE0);
    // density → half
    gl.useProgram(down.prog);
    gl.uniform1i(down.loc.get('uSrc') ?? null, 0);
    gl.uniform1i(down.loc.get('uFromDensity') ?? null, 1);
    gl.bindTexture(gl.TEXTURE_2D, this.dens!.tex);
    this.fsPass(this.halfA!);
    // blur half
    gl.useProgram(bl.prog);
    gl.uniform1i(bl.loc.get('uSrc') ?? null, 0);
    gl.bindTexture(gl.TEXTURE_2D, this.halfA!.tex);
    gl.uniform2f(bl.loc.get('uStep') ?? null, 1 / this.halfA!.w, 0);
    this.fsPass(this.halfB!);
    gl.bindTexture(gl.TEXTURE_2D, this.halfB!.tex);
    gl.uniform2f(bl.loc.get('uStep') ?? null, 0, 1 / this.halfA!.h);
    this.fsPass(this.halfA!);
    // half → quarter
    gl.useProgram(down.prog);
    gl.uniform1i(down.loc.get('uFromDensity') ?? null, 0);
    gl.bindTexture(gl.TEXTURE_2D, this.halfA!.tex);
    this.fsPass(this.quarA!);
    gl.useProgram(bl.prog);
    gl.bindTexture(gl.TEXTURE_2D, this.quarA!.tex);
    gl.uniform2f(bl.loc.get('uStep') ?? null, 1 / this.quarA!.w, 0);
    this.fsPass(this.quarB!);
    gl.bindTexture(gl.TEXTURE_2D, this.quarB!.tex);
    gl.uniform2f(bl.loc.get('uStep') ?? null, 0, 1 / this.quarA!.h);
    this.fsPass(this.quarA!);
  }

  private composite(): void {
    const gl = this.gl;
    const p = this.pComp;
    const L = p.loc;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.W, this.H);
    gl.useProgram(p.prog);
    gl.bindVertexArray(this.emptyVao);
    this.bindFields(p, 4);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.dens!.tex);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.halfA!.tex);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, this.quarA!.tex);
    gl.activeTexture(gl.TEXTURE3);
    gl.bindTexture(gl.TEXTURE_2D, this.brushTex);
    gl.uniform1i(L.get('uDensity') ?? null, 0);
    gl.uniform1i(L.get('uBlur1') ?? null, 1);
    gl.uniform1i(L.get('uBlur2') ?? null, 2);
    gl.uniform1i(L.get('uBrush') ?? null, 3);
    gl.uniform2f(L.get('uRes') ?? null, this.W, this.H);
    gl.uniform2f(L.get('uCenter') ?? null, this.cx, this.H - this.cyDown);
    gl.uniform1f(L.get('uHalf') ?? null, this.half);
    gl.uniform1f(L.get('uMarginInv') ?? null, this.marginInv());
    gl.uniform1f(L.get('uQ') ?? null, this.qNow);
    gl.uniform1f(L.get('uRound') ?? null, this.round);
    gl.uniform1f(L.get('uSphere') ?? null, this.sphereMix);
    const P = this.pal;
    gl.uniform4f(L.get('uBg') ?? null, P[0], P[1], P[2], P[3]);
    gl.uniform3f(L.get('uPlateC') ?? null, P[4], P[5], P[6]);
    gl.uniform3f(L.get('uSheenC') ?? null, P[8], P[9], P[10]);
    gl.uniform3f(L.get('uSandC') ?? null, P[12], P[13], P[14]);
    gl.uniform3f(L.get('uShadeC') ?? null, P[16], P[17], P[18]);
    gl.uniform3f(L.get('uRidgeC') ?? null, P[20], P[21], P[22]);
    gl.uniform3f(L.get('uGlowC') ?? null, P[24], P[25], P[26]);
    gl.uniform3f(L.get('uClampC') ?? null, P[28], P[29], P[30]);
    gl.uniform1f(L.get('uClampR') ?? null, CLAMP_R * this.clampVis * (this.metalA > 0.5 ? 1 : 0));
    gl.uniform1f(L.get('uMetalA') ?? null, this.metalA);
    gl.uniform1f(L.get('uGlobe') ?? null, this.domain === 0 ? this.globeK : 0);
    gl.uniform1f(L.get('uSun') ?? null, this.sunK * this.sphereMix);
    gl.uniform1f(L.get('uEnergy') ?? null, this.energy());
    gl.uniform1f(L.get('uTime') ?? null, this.time);
    gl.uniform4f(L.get('uBow') ?? null, this.bowPlate[0], this.bowPlate[1], this.bowE, 0);
    gl.uniform4f(L.get('uKick') ?? null, this.kickPlate[0], this.kickPlate[1], this.kickAge, this.kickAge < 1.5 ? this.kickStrength : 0);
    gl.uniform1f(L.get('uDensityScale') ?? null, this.floatOK ? 1 : 8);
    gl.uniform1f(L.get('uE1') ?? null, 2 / this.half);
    gl.uniform1f(L.get('uShimmer') ?? null, this.reduced ? 0 : 1);
    {
      const SHINE_S = 1.1;
      const t = this.shineAge / SHINE_S;
      const on = t < 1 ? Math.sin(Math.PI * Math.min(1, t * 1.6)) * (1 - t * 0.5) : 0;
      gl.uniform2f(L.get('uShine') ?? null, -1.3 + 2.6 * Math.min(1, t), Math.max(0, on));
    }
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  private marginInv(): number {
    return (2 * this.half) / this.dSize;
  }

  // ------------------------------------------------------------------ figure state

  private applyShapeInstant(): void {
    const s = this.target.shape;
    this.round = s === 'square' ? 0 : 1;
    this.sphereMix = s === 'sphere' ? 1 : 0;
    this.clampVis = this.opts.clamp === false || s === 'sphere' ? 0 : 1;
    this.qNow = this.qPrev = qOf(this.round);
    this.parityFade = 1;
    this.backFade = 1;
  }

  /** Fold an in-flight transition into a single field in slot A. */
  private collapse(): void {
    const tr = this.trans;
    if (!tr) return;
    if (tr.cross && !tr.remapped) {
      this.gb = 0;
    } else if (this.ga <= 1e-4) {
      this.slotA = this.slotB;
      this.ga = this.gb;
      this.gb = 0;
    } else if (this.gb > 1e-4) {
      const spare = [0, 1, 2].find((i) => i !== this.slotA && i !== this.slotB)!;
      this.blendInto(spare);
      this.slotA = spare;
      this.ga = 1;
      this.gb = 0;
    }
    this.slotB = (this.slotA + 1) % 3;
    this.trans = null;
  }

  /** Jump straight to the target figure (context restore, settle). */
  private snapTransition(): void {
    this.trans = null;
    this.domain = this.target.shape === 'sphere' ? 1 : 0;
    this.slotA = 0;
    this.slotB = 1;
    this.ga = 1;
    this.gb = 0;
    this.applyShapeInstant();
    this.bakeInto(this.target, this.domain, this.slotA);
  }

  private blendInto(spare: number): void {
    const gl = this.gl;
    const sg = this.slotGrad[this.domain];
    sg[spare] = (sg[this.slotA] * this.ga + sg[this.slotB] * this.gb) / Math.max(1e-6, this.ga + this.gb);
    if (!this.floatOK) {
      if (this.domain === 0) {
        const a = this.cpuFlat[this.slotA], b = this.cpuFlat[this.slotB];
        if (!a || !b) return;
        const out = new Float32Array(a.length);
        for (let i = 0; i < a.length; i++) out[i] = a[i] * this.ga + b[i] * this.gb;
        this.cpuFlat[spare] = out;
        gl.bindTexture(gl.TEXTURE_2D, this.flatTex[spare]);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, this.fieldSize, this.fieldSize, gl.RGBA, gl.FLOAT, out);
      } else {
        const a = this.cpuCube[this.slotA], b = this.cpuCube[this.slotB];
        if (!a || !b || !this.cubeTex) return;
        const faces: Float32Array[] = [];
        gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.cubeTex[spare]);
        for (let f = 0; f < 6; f++) {
          const out = new Float32Array(a[f].length);
          for (let i = 0; i < out.length; i++) out[i] = a[f][i] * this.ga + b[f][i] * this.gb;
          faces.push(out);
          gl.texSubImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, 0, 0, 0, this.cubeSize, this.cubeSize, gl.RGBA, gl.FLOAT, out);
        }
        this.cpuCube[spare] = faces;
      }
      return;
    }
    gl.bindVertexArray(this.emptyVao);
    gl.disable(gl.BLEND);
    if (this.domain === 0) {
      const p = this.pBlendFlat;
      gl.useProgram(p.prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.flatTex[this.slotA]);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.flatTex[this.slotB]);
      gl.uniform1i(p.loc.get('uA') ?? null, 0);
      gl.uniform1i(p.loc.get('uB') ?? null, 1);
      gl.uniform2f(p.loc.get('uGain') ?? null, this.ga, this.gb);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.flatFbo[spare]);
      gl.viewport(0, 0, this.fieldSize, this.fieldSize);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else if (this.cubeTex && this.cubeFbo) {
      const p = this.pBlendCube;
      gl.useProgram(p.prog);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.cubeTex[this.slotA]);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.cubeTex[this.slotB]);
      gl.uniform1i(p.loc.get('uA') ?? null, 0);
      gl.uniform1i(p.loc.get('uB') ?? null, 1);
      gl.uniform2f(p.loc.get('uGain') ?? null, this.ga, this.gb);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.cubeFbo);
      gl.viewport(0, 0, this.cubeSize, this.cubeSize);
      for (let f = 0; f < 6; f++) {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, this.cubeTex[spare], 0);
        gl.uniform1i(p.loc.get('uFace') ?? null, f);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindVertexArray(null);
  }

  private bakeInto(fig: NormalizedFigure, domain: Domain, slot: number): void {
    const gl = this.gl;
    const field = fieldFor(fig);
    this.slotGrad[domain][slot] = field.lineGrad;
    if (domain === 1) this.ensureCubes();
    if (!this.floatOK) {
      this.bakeCPU(field, domain, slot);
      return;
    }
    gl.bindVertexArray(this.emptyVao);
    gl.disable(gl.BLEND);
    // always bind the profile on unit 0: the bake target may still sit on a unit from the last frame
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.profileTex);
    for (let u = 1; u < 8; u++) {
      gl.activeTexture(gl.TEXTURE0 + u);
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, null);
    }
    gl.activeTexture(gl.TEXTURE0);
    if (field.profile) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PROFILE_SAMPLES, 1, gl.RED, gl.FLOAT, field.profile);
    if (domain === 0) {
      const p = this.pBakeFlat;
      const L = p.loc;
      gl.useProgram(p.prog);
      gl.uniform1i(L.get('uProfile') ?? null, 0);
      gl.uniform1f(L.get('uProfileRange') ?? null, CIRCLE_PROFILE_RANGE);
      gl.uniform1i(L.get('uShape') ?? null, fig.shape === 'square' ? 0 : 1);
      gl.uniform1f(L.get('uM') ?? null, fig.m);
      gl.uniform1f(L.get('uN') ?? null, fig.n);
      gl.uniform1i(L.get('uVariant') ?? null, fig.variant);
      gl.uniform1f(L.get('uScale') ?? null, field.scale);
      gl.uniform1f(L.get('uH') ?? null, 1 / this.fieldSize);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.flatFbo[slot]);
      gl.viewport(0, 0, this.fieldSize, this.fieldSize);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else if (this.cubeTex && this.cubeFbo) {
      const p = this.pBakeCube;
      const L = p.loc;
      gl.useProgram(p.prog);
      gl.uniform1i(L.get('uProfile') ?? null, 0);
      gl.uniform1f(L.get('uProfileRange') ?? null, Math.PI);
      gl.uniform1f(L.get('uM') ?? null, fig.m);
      gl.uniform1i(L.get('uVariant') ?? null, fig.variant);
      gl.uniform1f(L.get('uH') ?? null, 0.0035);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.cubeFbo);
      gl.viewport(0, 0, this.cubeSize, this.cubeSize);
      for (let f = 0; f < 6; f++) {
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, this.cubeTex[slot], 0);
        gl.uniform1i(L.get('uFace') ?? null, f);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindVertexArray(null);
  }

  private bakeCPU(field: FigureField, domain: Domain, slot: number): void {
    const gl = this.gl;
    if (domain === 0) {
      const S = this.fieldSize;
      const data = new Float32Array(S * S * 4);
      const h = 1 / S;
      for (let j = 0; j < S; j++) {
        for (let i = 0; i < S; i++) {
          const x = ((i + 0.5) / S) * 2 - 1;
          const y = ((j + 0.5) / S) * 2 - 1;
          const o = (j * S + i) * 4;
          data[o] = field.flat(x, y);
          data[o + 1] = (field.flat(x + h, y) - field.flat(x - h, y)) / (2 * h);
          data[o + 2] = (field.flat(x, y + h) - field.flat(x, y - h)) / (2 * h);
        }
      }
      this.cpuFlat[slot] = data;
      gl.bindTexture(gl.TEXTURE_2D, this.flatTex[slot]);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, S, S, gl.RGBA, gl.FLOAT, data);
    } else if (this.cubeTex) {
      const S = this.cubeSize;
      const h = 0.01;
      const d = [0, 0, 0];
      const faces: Float32Array[] = [];
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.cubeTex[slot]);
      const fs = (x: number, y: number, z: number) => {
        const l = Math.hypot(x, y, z);
        return field.sphere(x / l, y / l, z / l);
      };
      for (let f = 0; f < 6; f++) {
        const data = new Float32Array(S * S * 4);
        for (let j = 0; j < S; j++) {
          for (let i = 0; i < S; i++) {
            faceDir(f, (i + 0.5) / S, (j + 0.5) / S, d);
            const [nx, ny, nz] = d;
            const ax = Math.abs(ny) < 0.99 ? [0, 1, 0] : [1, 0, 0];
            let t1x = ny * ax[2] - nz * ax[1], t1y = nz * ax[0] - nx * ax[2], t1z = nx * ax[1] - ny * ax[0];
            const tl = Math.hypot(t1x, t1y, t1z);
            t1x /= tl; t1y /= tl; t1z /= tl;
            const t2x = ny * t1z - nz * t1y, t2y = nz * t1x - nx * t1z, t2z = nx * t1y - ny * t1x;
            const d1 = (fs(nx + h * t1x, ny + h * t1y, nz + h * t1z) - fs(nx - h * t1x, ny - h * t1y, nz - h * t1z)) / (2 * h);
            const d2 = (fs(nx + h * t2x, ny + h * t2y, nz + h * t2z) - fs(nx - h * t2x, ny - h * t2y, nz - h * t2z)) / (2 * h);
            const o = (j * S + i) * 4;
            data[o] = field.sphere(nx, ny, nz);
            data[o + 1] = t1x * d1 + t2x * d2;
            data[o + 2] = t1y * d1 + t2y * d2;
            data[o + 3] = t1z * d1 + t2z * d2;
          }
        }
        faces.push(data);
        gl.texSubImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, 0, 0, 0, S, S, gl.RGBA, gl.FLOAT, data);
      }
      this.cpuCube[slot] = faces;
    }
  }

  // ------------------------------------------------------------------ grains

  private clampGrains(n: number): number {
    const v = Math.round((Number(n) || N_REF) / GRAIN_STEP) * GRAIN_STEP;
    return Math.max(MIN_GRAINS, Math.min(this.maxGrains, v));
  }

  private applyGrainCount(n: number): void {
    if (n === this.grains) return;
    const gl = this.gl;
    if (n > this.grains && !this.lost) {
      // new grains copy existing ones, so the figure just gets denser
      const src = this.bufs[this.cur];
      gl.bindBuffer(gl.COPY_READ_BUFFER, src);
      gl.bindBuffer(gl.COPY_WRITE_BUFFER, src);
      let filled = this.grains;
      while (filled < n) {
        const count = Math.min(filled, n - filled);
        gl.copyBufferSubData(gl.COPY_READ_BUFFER, gl.COPY_WRITE_BUFFER, 0, filled * 32, count * 32);
        filled += count;
      }
      gl.bindBuffer(gl.COPY_READ_BUFFER, null);
      gl.bindBuffer(gl.COPY_WRITE_BUFFER, null);
    }
    this.grains = n;
    this.statsObj.grains = n;
    this.opts.onQualityChange?.(n);
  }

  /** Fill the grain buffers evenly over the plate; optionally project them into the figure. */
  private seed(settled: boolean): void {
    const gl = this.gl;
    const N = this.maxGrains;
    const data = new Float32Array(N * 8);
    const R = mulberry32((Math.random() * 1e9) | 0);
    const q = this.qNow;
    for (let i = 0; i < N; i++) {
      const o = i * 8;
      if (this.domain === 0) {
        let x = 0, y = 0;
        for (let k = 0; k < 16; k++) {
          x = R() * 2 - 1;
          y = R() * 2 - 1;
          const ax = Math.abs(x), ay = Math.abs(y), m = Math.max(ax, ay, 1e-9);
          if (m * Math.pow(Math.pow(ax / m, q) + Math.pow(ay / m, q), 1 / q) < 0.995) break;
        }
        data[o] = x;
        data[o + 1] = y;
      } else {
        const z = R() * 2 - 1, a = R() * Math.PI * 2, r = Math.sqrt(1 - z * z);
        data[o] = r * Math.cos(a);
        data[o + 1] = z;
        data[o + 2] = r * Math.sin(a);
      }
    }
    for (const b of this.bufs) {
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    if (settled) {
      const keep = this.grains;
      this.grains = this.maxGrains;
      for (let i = 0; i < SETTLE_STEPS; i++) {
        this.frame = (this.frame + 1) >>> 0;
        this.simStep(1 / 60, true);
      }
      this.grains = keep;
    }
  }

  // ------------------------------------------------------------------ layout

  private layoutPlate(): void {
    const W = this.W, H = this.H;
    if (!W || !H) return;
    const size = this.fit * Math.min(W, H);
    this.half = Math.max(8, Math.round(size / 2));
    this.cx = Math.round(this.center[0] * W);
    this.cyDown = Math.round(this.center[1] * H);
    const maxTex = Math.min(this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE) as number, 4096);
    const need = Math.min(maxTex, Math.ceil((2 * this.half * MARGIN) / 8) * 8);
    // Shrink only when much smaller: the camera animates the plate's size and reallocating
    // the targets every few frames would stutter.
    if (!this.dens || need > this.dSize || need < this.dSize * 0.5) {
      // Growing: leave headroom so a zoom-in does not reallocate on every frame.
      const grow = this.dens && need > this.dSize ? Math.min(maxTex, Math.ceil((need * 1.3) / 8) * 8) : need;
      this.allocTargets(grow);
    }
    this.statsObj.dpr = this.dpr;
    this.statsObj.platePx = this.half * 2;
  }

  private makeTarget(w: number, h: number): Target {
    const gl = this.gl;
    const tex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, this.floatOK ? gl.RGBA16F : gl.RGBA8, w, h);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fbo = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { tex, fbo, w, h };
  }

  private freeTarget(t: Target | null): void {
    if (!t) return;
    this.gl.deleteTexture(t.tex);
    this.gl.deleteFramebuffer(t.fbo);
  }

  private allocTargets(size: number): void {
    for (const t of [this.dens, this.halfA, this.halfB, this.quarA, this.quarB]) this.freeTarget(t);
    this.dSize = size;
    this.dens = this.makeTarget(size, size);
    this.halfA = this.makeTarget(size / 2, size / 2);
    this.halfB = this.makeTarget(size / 2, size / 2);
    this.quarA = this.makeTarget(size / 4, size / 4);
    this.quarB = this.makeTarget(size / 4, size / 4);
  }

  // ------------------------------------------------------------------ GL setup

  private compile(type: number, src: string): WebGLShader {
    const gl = this.gl;
    const s = gl.createShader(type);
    if (!s) throw new PlateUnavailableError('context-lost', 'Could not create a shader.');
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
      const log = gl.getShaderInfoLog(s) ?? '';
      console.error('[plate] shader compile failed:\n' + log);
      throw new PlateUnavailableError('shader', 'Plate shader failed to compile: ' + log);
    }
    return s;
  }

  private program(vs: string, fs: string, varyings?: string[]): Prog {
    const gl = this.gl;
    const prog = gl.createProgram()!;
    const v = this.compile(gl.VERTEX_SHADER, vs);
    const f = this.compile(gl.FRAGMENT_SHADER, fs);
    gl.attachShader(prog, v);
    gl.attachShader(prog, f);
    if (varyings) gl.transformFeedbackVaryings(prog, varyings, gl.INTERLEAVED_ATTRIBS);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS) && !gl.isContextLost()) {
      const log = gl.getProgramInfoLog(prog) ?? '';
      console.error('[plate] program link failed:\n' + log);
      throw new PlateUnavailableError('shader', 'Plate program failed to link: ' + log);
    }
    gl.deleteShader(v);
    gl.deleteShader(f);
    const loc = new Map<string, WebGLUniformLocation>();
    const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) {
      const info = gl.getActiveUniform(prog, i);
      if (!info) continue;
      const name = info.name.replace(/\[0\]$/, '');
      const l = gl.getUniformLocation(prog, name);
      if (l) loc.set(name, l);
    }
    return { prog, loc };
  }

  private initGL(): void {
    const gl = this.gl;
    const cbf = gl.getExtension('EXT_color_buffer_float') ?? gl.getExtension('EXT_color_buffer_half_float');
    gl.getExtension('OES_texture_float_linear');
    const aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.extTimer = gl.getExtension('EXT_disjoint_timer_query_webgl2') as { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
    this.query = this.extTimer ? gl.createQuery() : null;
    this.queryPending = false;

    // float render targets?
    this.floatOK = false;
    if (cbf) {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, 4, 4);
      const fb = gl.createFramebuffer()!;
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      this.floatOK = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.deleteFramebuffer(fb);
      gl.deleteTexture(t);
    }
    this.statsObj.floatPipeline = this.floatOK;
    this.fieldSize = this.floatOK ? FIELD_SIZE : FIELD_SIZE_CPU;
    this.cubeSize = this.floatOK ? CUBE_SIZE : CUBE_SIZE_CPU;

    this.pSim = this.program(SH.SIM_VS, SH.SIM_FS, ['vPos', 'vVel']);
    this.pSplat = this.program(SH.SPLAT_VS, SH.SPLAT_FS);
    this.pBakeFlat = this.program(SH.FULLSCREEN_VS, SH.BAKE_FLAT_FS);
    this.pBakeCube = this.program(SH.FULLSCREEN_VS, SH.BAKE_CUBE_FS);
    this.pBlendFlat = this.program(SH.FULLSCREEN_VS, SH.BLEND_FLAT_FS);
    this.pBlendCube = this.program(SH.FULLSCREEN_VS, SH.BLEND_CUBE_FS);
    this.pDown = this.program(SH.FULLSCREEN_VS, SH.DOWN_FS);
    this.pBlur = this.program(SH.FULLSCREEN_VS, SH.BLUR_FS);
    this.pComp = this.program(SH.FULLSCREEN_VS, SH.COMPOSITE_FS);
    this.emptyVao = gl.createVertexArray()!;

    // grain buffers, VAOs and transform feedback objects
    this.bufs = [];
    this.vaos = [];
    this.tfs = [];
    for (let i = 0; i < 2; i++) {
      const b = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, this.maxGrains * 32, gl.DYNAMIC_COPY);
      const vao = gl.createVertexArray()!;
      gl.bindVertexArray(vao);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
      gl.bindVertexArray(null);
      const tf = gl.createTransformFeedback()!;
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tf);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, b);
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
      gl.bindBuffer(gl.TRANSFORM_FEEDBACK_BUFFER, null);
      this.bufs.push(b);
      this.vaos.push(vao);
      this.tfs.push(tf);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    this.cur = 0;

    // field textures
    this.flatTex = [];
    this.flatFbo = [];
    for (let i = 0; i < 3; i++) {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, this.fieldSize, this.fieldSize);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.flatTex.push(t);
      if (this.floatOK) {
        const fb = gl.createFramebuffer()!;
        gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
        this.flatFbo.push(fb);
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.cubeTex = null;
    this.cubeFbo = null;
    this.cpuFlat = [null, null, null];
    this.cpuCube = [null, null, null];

    this.cubePlaceholder = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_CUBE_MAP, this.cubePlaceholder);
    gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 1, gl.RGBA8, 1, 1);
    const zero = new Uint8Array(4);
    for (let f = 0; f < 6; f++) gl.texSubImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, 0, 0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, zero);

    this.profileTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.profileTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R32F, PROFILE_SAMPLES, 1);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);

    const BS = 512;
    this.brushTex = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, this.brushTex);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, BS, BS, 0, gl.RED, gl.UNSIGNED_BYTE, makeBrushNoise(BS));
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    if (aniso) {
      const max = gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT) as number;
      gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, max));
    }
    gl.bindTexture(gl.TEXTURE_2D, null);

    this.dens = this.halfA = this.halfB = this.quarA = this.quarB = null;
    this.dSize = 0;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
  }

  private ensureCubes(): void {
    if (this.cubeTex) return;
    const gl = this.gl;
    this.cubeTex = [];
    for (let i = 0; i < 3; i++) {
      const t = gl.createTexture()!;
      gl.bindTexture(gl.TEXTURE_CUBE_MAP, t);
      gl.texStorage2D(gl.TEXTURE_CUBE_MAP, 1, gl.RGBA16F, this.cubeSize, this.cubeSize);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_CUBE_MAP, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.cubeTex.push(t);
    }
    if (this.floatOK) this.cubeFbo = gl.createFramebuffer()!;
  }

  private freeGL(): void {
    const gl = this.gl;
    for (const p of [this.pSim, this.pSplat, this.pBakeFlat, this.pBakeCube, this.pBlendFlat, this.pBlendCube, this.pDown, this.pBlur, this.pComp]) {
      if (p) gl.deleteProgram(p.prog);
    }
    for (const b of this.bufs) gl.deleteBuffer(b);
    for (const v of this.vaos) gl.deleteVertexArray(v);
    for (const t of this.tfs) gl.deleteTransformFeedback(t);
    for (const t of this.flatTex) gl.deleteTexture(t);
    for (const f of this.flatFbo) gl.deleteFramebuffer(f);
    for (const t of this.cubeTex ?? []) gl.deleteTexture(t);
    if (this.cubeFbo) gl.deleteFramebuffer(this.cubeFbo);
    gl.deleteTexture(this.cubePlaceholder);
    gl.deleteTexture(this.profileTex);
    gl.deleteTexture(this.brushTex);
    gl.deleteVertexArray(this.emptyVao);
    if (this.query) gl.deleteQuery(this.query);
    for (const t of [this.dens, this.halfA, this.halfB, this.quarA, this.quarB]) this.freeTarget(t);
    this.dens = this.halfA = this.halfB = this.quarA = this.quarB = null;
  }

  // ------------------------------------------------------------------ events

  private onLost = (e: Event): void => {
    e.preventDefault();
    this.lost = true;
    this.stop();
    this.opts.onContextLost?.();
  };

  private onRestored = (): void => {
    if (this.destroyed) return;
    this.lost = false;
    try {
      this.initGL();
      this.W = this.H = 0;
      this.resize();
      this.fadeSwap = null;
      this.sandFade = 1;
      this.snapTransition();
      this.seed(true);
    } catch (err) {
      console.error('[plate] could not rebuild after context restore', err);
      return;
    }
    this.opts.onContextRestored?.();
    this.start();
  };

  private onVisibility = (): void => {
    const hidden = document.visibilityState === 'hidden';
    this.hiddenPaused = hidden;
    if (hidden) this.stop();
    else this.start();
  };

  private onDpr = (): void => {
    this.resizePending = true;
    this.watchDpr();
  };

  private watchDpr(): void {
    if (typeof matchMedia === 'undefined') return;
    this.mql?.removeEventListener('change', this.onDpr);
    this.mql = matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    this.mql.addEventListener('change', this.onDpr);
  }
}
