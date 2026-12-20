// Figure field math, shared by the WebGL renderer (which bakes it into textures),
// the thumbnail drawer and the tests. Pure TypeScript: no DOM, no WebGL.
//
// Coordinate conventions (the whole plate module uses these):
//  - Plate coordinates: x, y in [-1, 1]; x to the right, y DOWN (screen order).
//    The plate is the square [-1, 1]^2 or the unit disc.
//  - Sphere: a body-frame unit vector b = (bx, by, bz). The harmonic's pole is +by,
//    polar angle θ = acos(by), azimuth φ = atan2(bx, bz).
//    View frame: x right, y UP, z toward the viewer. view = R · body with
//    R = Rz(roll) · Rx(tilt) · Ry(spin). A visible point at plate (x, y) has
//    view vector (x, −y, √(1 − x² − y²)).

export type PlateShape = 'square' | 'circle' | 'sphere';

/**
 * A Chladni figure.
 *  - square: m, n = the two mode numbers (0..16). variant 0 = cos·cos − cos·cos,
 *    variant 1 = cos·cos + cos·cos. m = n forces variant 1 (variant 0 would be zero).
 *  - circle: n = nodal diameters (0..20), m = nodal circles counting the rim (1..10).
 *    variant 1 rotates the diameters by half a step (sin instead of cos).
 *  - sphere: n = degree l (1..30), m = order (0..l). variant 0 = cos mφ, 1 = sin mφ.
 */
export interface Figure {
  shape: PlateShape;
  m: number;
  n: number;
  variant?: number;
}

export interface NormalizedFigure {
  shape: PlateShape;
  m: number;
  n: number;
  variant: 0 | 1;
}

export const FIGURE_LIMITS = {
  squareMax: 16,
  circleNMax: 20,
  circleMMax: 10,
  sphereLMax: 30,
} as const;

const PI = Math.PI;
const clampInt = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Clamp a figure to the supported range and resolve degenerate cases. */
export function normalizeFigure(f: Figure): NormalizedFigure {
  const shape: PlateShape = f.shape === 'circle' || f.shape === 'sphere' ? f.shape : 'square';
  let m = Math.round(Math.abs(Number(f.m) || 0));
  let n = Math.round(Math.abs(Number(f.n) || 0));
  let variant: 0 | 1 = f.variant === 1 ? 1 : 0;
  if (shape === 'square') {
    m = Math.min(m, FIGURE_LIMITS.squareMax);
    n = Math.min(n, FIGURE_LIMITS.squareMax);
    if (m === 0 && n === 0) n = 1;
    if (m === n) variant = 1;
  } else if (shape === 'circle') {
    n = Math.min(n, FIGURE_LIMITS.circleNMax);
    m = clampInt(m, 1, FIGURE_LIMITS.circleMMax);
    if (n === 0) variant = 0;
  } else {
    n = clampInt(n, 1, FIGURE_LIMITS.sphereLMax);
    m = Math.min(m, n);
    if (m === 0) variant = 0;
  }
  return { shape, m, n, variant };
}

export function figureKey(f: Figure): string {
  const g = normalizeFigure(f);
  return `${g.shape}:${g.m}:${g.n}:${g.variant}`;
}

export function sameFigure(a: Figure, b: Figure): boolean {
  return figureKey(a) === figureKey(b);
}

// ---------------------------------------------------------------------------
// Bessel functions of integer order.
// Bessel's integral J_n(x) = (1/2π) ∫_0^{2π} cos(nτ − x sin τ) dτ. The integrand is
// periodic and analytic, so the plain trapezoid rule converges exponentially; with
// N > |x| + n + 40 nodes the error is below double precision noise.

export function besselJ(n: number, x: number): number {
  if (x === 0) return n === 0 ? 1 : 0;
  const N = Math.max(48, Math.ceil(Math.abs(x) + n + 40));
  const h = (2 * PI) / N;
  let s = 0;
  for (let k = 0; k < N; k++) {
    const t = k * h;
    s += Math.cos(n * t - x * Math.sin(t));
  }
  return s / N;
}

const zeroCache = new Map<number, number[]>();

/** m-th positive zero of J_n (m ≥ 1). Memoised per order. */
export function besselZero(n: number, m: number): number {
  let zs = zeroCache.get(n);
  if (!zs || zs.length < m) {
    zs = [];
    const want = Math.max(m, 12);
    let x0 = n === 0 ? 0.5 : n * 0.9 + 0.5;
    let f0 = besselJ(n, x0);
    const step = 0.05;
    while (zs.length < want && x0 < 200) {
      const x1 = x0 + step;
      const f1 = besselJ(n, x1);
      if (f0 * f1 < 0) {
        let a = x0;
        let b = x1;
        let fa = f0;
        for (let i = 0; i < 52; i++) {
          const c = 0.5 * (a + b);
          const fc = besselJ(n, c);
          if (fa * fc <= 0) b = c;
          else {
            a = c;
            fa = fc;
          }
        }
        zs.push(0.5 * (a + b));
      }
      x0 = x1;
      f0 = f1;
    }
    zeroCache.set(n, zs);
  }
  return zs[m - 1];
}

// ---------------------------------------------------------------------------
// Orthonormal associated Legendre functions P̄_l^m(x), stable recurrence that
// never overflows (values stay O(1) up to l in the hundreds).

export function legendreBar(l: number, m: number, x: number): number {
  const sx = Math.sqrt(Math.max(0, (1 - x) * (1 + x)));
  let pmm = 1 / Math.sqrt(4 * PI);
  for (let i = 1; i <= m; i++) pmm *= -Math.sqrt((2 * i + 1) / (2 * i)) * sx;
  if (l === m) return pmm;
  let pm1 = Math.sqrt(2 * m + 3) * x * pmm;
  if (l === m + 1) return pm1;
  let pl = 0;
  for (let ll = m + 2; ll <= l; ll++) {
    const a = Math.sqrt((4 * ll * ll - 1) / (ll * ll - m * m));
    const b = Math.sqrt(((ll - 1) * (ll - 1) - m * m) / (4 * (ll - 1) * (ll - 1) - 1));
    pl = a * (x * pm1 - b * pmm);
    pmm = pm1;
    pm1 = pl;
  }
  return pl;
}

// ---------------------------------------------------------------------------
// Sphere orientation.

export interface SphereView {
  /** Pole tilt toward the viewer, radians (the Sun's B0 angle). */
  tilt: number;
  /** In-screen roll of the pole, radians (the Sun's P angle). */
  roll: number;
  /** Rotation about the pole, radians. */
  spin: number;
}

/** The orientation thumbnails use, and the renderer's starting orientation. */
export const DEFAULT_SPHERE_VIEW: SphereView = { tilt: 0.42, roll: -0.22, spin: 0.6 };

/**
 * Body → view rotation R = Rz(roll)·Rx(tilt)·Ry(spin), written column-major
 * (ready for gl.uniformMatrix3fv). out[c*3 + r] = R[r][c].
 */
export function sphereRotation(view: SphereView, out: Float32Array = new Float32Array(9)): Float32Array {
  const cs = Math.cos(view.spin), ss = Math.sin(view.spin);
  const ct = Math.cos(view.tilt), st = Math.sin(view.tilt);
  const cr = Math.cos(view.roll), sr = Math.sin(view.roll);
  // Ry
  const y00 = cs, y02 = ss, y20 = -ss, y22 = cs;
  // Rx · Ry
  const a00 = y00, a01 = 0, a02 = y02;
  const a10 = -st * y20, a11 = ct, a12 = -st * y22;
  const a20 = ct * y20, a21 = st, a22 = ct * y22;
  // Rz · (Rx · Ry)
  const r00 = cr * a00 - sr * a10, r01 = cr * a01 - sr * a11, r02 = cr * a02 - sr * a12;
  const r10 = sr * a00 + cr * a10, r11 = sr * a01 + cr * a11, r12 = sr * a02 + cr * a12;
  const r20 = a20, r21 = a21, r22 = a22;
  out[0] = r00; out[1] = r10; out[2] = r20;
  out[3] = r01; out[4] = r11; out[5] = r21;
  out[6] = r02; out[7] = r12; out[8] = r22;
  return out;
}

// ---------------------------------------------------------------------------
// The field of one figure.

/** Samples of the 1D profile the GPU bakes from (circle: radial, sphere: polar). */
export const PROFILE_SAMPLES = 2048;
/** Circle radial profile covers r ∈ [0, CIRCLE_PROFILE_RANGE] (corners of the square texture). */
export const CIRCLE_PROFILE_RANGE = 1.5;

/**
 * Evaluates a figure's displacement field, normalised so max |f| = 1 on the plate.
 * Circles and spheres go through a pre-scaled 1D profile, exactly as the GPU does.
 */
const fieldCache = new Map<string, FigureField>();

/**
 * The field for a figure, memoised (the last 24): the plate, the thumbnails and the nodal
 * lines all build the same one, and a circle's Bessel profile costs several milliseconds.
 */
export function fieldFor(f: Figure): FigureField {
  const key = figureKey(f);
  let F = fieldCache.get(key);
  if (F) {
    fieldCache.delete(key);
    fieldCache.set(key, F);
    return F;
  }
  F = new FigureField(f);
  fieldCache.set(key, F);
  if (fieldCache.size > 24) fieldCache.delete(fieldCache.keys().next().value as string);
  return F;
}

export class FigureField {
  readonly fig: NormalizedFigure;
  /** Square: multiplier applied to the raw formula. Circle/sphere: already folded into profile. */
  readonly scale: number;
  /** Circle: J_n(k r) over r ∈ [0, 1.5]. Sphere: P̄_l^m(cos θ) over θ ∈ [0, π]. Pre-scaled. */
  readonly profile: Float32Array | null;
  readonly profileRange: number;
  /** Circle: the Bessel zero k_{n,m}. */
  readonly k: number;

  constructor(f: Figure) {
    const g = normalizeFigure(f);
    this.fig = g;
    if (g.shape === 'square') {
      let mx = 0;
      const G = 160;
      for (let j = 0; j <= G; j++) {
        for (let i = 0; i <= G; i++) {
          const v = Math.abs(squareRaw(g.m, g.n, g.variant, -1 + (2 * i) / G, -1 + (2 * j) / G));
          if (v > mx) mx = v;
        }
      }
      this.scale = mx > 1e-9 ? 1 / mx : 1;
      this.profile = null;
      this.profileRange = 0;
      this.k = 0;
    } else if (g.shape === 'circle') {
      const k = besselZero(g.n, g.m);
      const P = new Float32Array(PROFILE_SAMPLES);
      const R = CIRCLE_PROFILE_RANGE;
      let mx = 0;
      for (let i = 0; i < PROFILE_SAMPLES; i++) {
        const r = (i / (PROFILE_SAMPLES - 1)) * R;
        const v = besselJ(g.n, k * r);
        P[i] = v;
        if (r <= 1 && Math.abs(v) > mx) mx = Math.abs(v);
      }
      const s = mx > 1e-12 ? 1 / mx : 1;
      for (let i = 0; i < PROFILE_SAMPLES; i++) P[i] *= s;
      this.scale = s;
      this.profile = P;
      this.profileRange = R;
      this.k = k;
    } else {
      const P = new Float32Array(PROFILE_SAMPLES);
      let mx = 0;
      for (let i = 0; i < PROFILE_SAMPLES; i++) {
        const th = (i / (PROFILE_SAMPLES - 1)) * PI;
        const v = legendreBar(g.n, g.m, Math.cos(th));
        P[i] = v;
        if (Math.abs(v) > mx) mx = Math.abs(v);
      }
      const s = mx > 1e-12 ? 1 / mx : 1;
      for (let i = 0; i < PROFILE_SAMPLES; i++) P[i] *= s;
      this.scale = s;
      this.profile = P;
      this.profileRange = PI;
      this.k = 0;
    }
  }

  private lineGradCache = -1;

  /**
   * Mean |∇f| along the figure's nodal lines (plate units). The renderer floors the
   * gradient at a fraction of this so saddle crossings do not bloom into stars.
   */
  get lineGrad(): number {
    if (this.lineGradCache >= 0) return this.lineGradCache;
    let sum = 0, n = 0;
    const h = 1e-3;
    if (this.fig.shape === 'sphere') {
      const N = 6000;
      const ga = Math.PI * (3 - Math.sqrt(5));
      for (let i = 0; i < N; i++) {
        const y = 1 - (2 * (i + 0.5)) / N;
        const r = Math.sqrt(1 - y * y);
        const x = r * Math.cos(i * ga), z = r * Math.sin(i * ga);
        const f = this.sphere(x, y, z);
        if (Math.abs(f) > 0.06) continue;
        // tangent basis
        const ax = Math.abs(y) < 0.9 ? [0, 1, 0] : [1, 0, 0];
        let tx = y * ax[2] - z * ax[1], ty = z * ax[0] - x * ax[2], tz = x * ax[1] - y * ax[0];
        const tl = Math.hypot(tx, ty, tz); tx /= tl; ty /= tl; tz /= tl;
        const ux = y * tz - z * ty, uy = z * tx - x * tz, uz = x * ty - y * tx;
        const s = (a: number, b: number, c: number) => { const l = Math.hypot(a, b, c); return this.sphere(a / l, b / l, c / l); };
        const d1 = (s(x + h * tx, y + h * ty, z + h * tz) - s(x - h * tx, y - h * ty, z - h * tz)) / (2 * h);
        const d2 = (s(x + h * ux, y + h * uy, z + h * uz) - s(x - h * ux, y - h * uy, z - h * uz)) / (2 * h);
        sum += Math.hypot(d1, d2);
        n++;
      }
    } else {
      const G = 120;
      for (let j = 0; j <= G; j++) {
        for (let i = 0; i <= G; i++) {
          const x = -1 + (2 * i) / G, y = -1 + (2 * j) / G;
          if (this.fig.shape === 'circle' && x * x + y * y > 0.98) continue;
          const f = this.flat(x, y);
          if (Math.abs(f) > 0.06) continue;
          const gx = (this.flat(x + h, y) - this.flat(x - h, y)) / (2 * h);
          const gy = (this.flat(x, y + h) - this.flat(x, y - h)) / (2 * h);
          sum += Math.hypot(gx, gy);
          n++;
        }
      }
    }
    this.lineGradCache = n > 0 ? sum / n : 4;
    return this.lineGradCache;
  }

  private prof(t: number): number {
    const P = this.profile!;
    const u = Math.min(1, Math.max(0, t / this.profileRange)) * (PROFILE_SAMPLES - 1);
    const i = Math.floor(u);
    const j = Math.min(i + 1, PROFILE_SAMPLES - 1);
    const fr = u - i;
    return P[i] + (P[j] - P[i]) * fr;
  }

  /** Field on a flat plate at plate coords (square or circle). */
  flat(x: number, y: number): number {
    const g = this.fig;
    if (g.shape === 'square') return squareRaw(g.m, g.n, g.variant, x, y) * this.scale;
    if (g.shape === 'circle') {
      const r = Math.sqrt(x * x + y * y);
      const a = g.n * Math.atan2(y, x);
      return this.prof(r) * (g.variant === 0 ? Math.cos(a) : Math.sin(a));
    }
    return 0;
  }

  /** Field on the sphere at a body-frame unit vector. */
  sphere(bx: number, by: number, bz: number): number {
    const g = this.fig;
    const th = Math.acos(Math.min(1, Math.max(-1, by)));
    const ph = Math.atan2(bx, bz);
    const a = g.m * ph;
    return this.prof(th) * (g.variant === 0 ? Math.cos(a) : Math.sin(a));
  }

  /**
   * Field as seen on the plate at (x, y): flat shapes directly, the sphere through
   * its visible hemisphere with rotation `rot` (column-major, from sphereRotation).
   * Returns NaN outside the plate (disc shapes).
   */
  plateValue(x: number, y: number, rot: Float32Array | null): number {
    const s = this.fig.shape;
    if (s === 'square') return this.flat(x, y);
    const r2 = x * x + y * y;
    if (s === 'circle') return r2 > 1.0 ? NaN : this.flat(x, y);
    if (r2 > 1.0) return NaN;
    const vx = x, vy = -y, vz = Math.sqrt(Math.max(0, 1 - r2));
    const R = rot ?? sphereRotation(DEFAULT_SPHERE_VIEW);
    // body = Rᵀ · view; column c of R is (R[c*3], R[c*3+1], R[c*3+2])
    const bx = R[0] * vx + R[1] * vy + R[2] * vz;
    const by = R[3] * vx + R[4] * vy + R[5] * vz;
    const bz = R[6] * vx + R[7] * vy + R[8] * vz;
    return this.sphere(bx, by, bz);
  }
}

function squareRaw(m: number, n: number, variant: 0 | 1, x: number, y: number): number {
  const u = (x + 1) * 0.5 * PI;
  const v = (y + 1) * 0.5 * PI;
  const a = Math.cos(n * u) * Math.cos(m * v);
  const b = Math.cos(m * u) * Math.cos(n * v);
  return variant === 0 ? a - b : a + b;
}

// ---------------------------------------------------------------------------
// Nodal lines (marching squares), for thumbnails and tests.

/**
 * Line segments of the zero set of the figure's field as seen on the plate,
 * in plate coordinates: [x1, y1, x2, y2, x1, y1, ...]. `res` cells per side.
 */
export function nodalSegments(f: Figure, res = 160, view: SphereView = DEFAULT_SPHERE_VIEW): Float32Array {
  const F = fieldFor(f);
  const N = Math.max(8, Math.round(res));
  const rot = sphereRotation(view);
  const W = N + 1;
  const vals = new Float64Array(W * W);
  const shape = F.fig.shape;
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      const x = -1 + (2 * i) / N;
      const y = -1 + (2 * j) / N;
      let v: number;
      if (shape === 'circle') {
        // evaluate a little past the rim so the rim's own nodal circle is found
        v = x * x + y * y > 1.0 + 6 / N ? NaN : F.flat(x, y);
      } else {
        v = F.plateValue(x, y, rot);
      }
      vals[j * W + i] = v;
    }
  }
  const out: number[] = [];
  const cell = 2 / N;
  const ex = new Float64Array(8);
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const a = vals[j * W + i];
      const b = vals[j * W + i + 1];
      const c = vals[(j + 1) * W + i + 1];
      const d = vals[(j + 1) * W + i];
      if (a !== a || b !== b || c !== c || d !== d) continue;
      const idx = (a > 0 ? 1 : 0) | (b > 0 ? 2 : 0) | (c > 0 ? 4 : 0) | (d > 0 ? 8 : 0);
      if (idx === 0 || idx === 15) continue;
      const x0 = -1 + i * cell;
      const y0 = -1 + j * cell;
      // edge points: 0 = ab (top), 1 = bc (right), 2 = dc (bottom), 3 = ad (left)
      const pAB = () => { const t = a / (a - b); ex[0] = x0 + t * cell; ex[1] = y0; };
      const pBC = () => { const t = b / (b - c); ex[2] = x0 + cell; ex[3] = y0 + t * cell; };
      const pDC = () => { const t = d / (d - c); ex[4] = x0 + t * cell; ex[5] = y0 + cell; };
      const pAD = () => { const t = a / (a - d); ex[6] = x0; ex[7] = y0 + t * cell; };
      pAB(); pBC(); pDC(); pAD();
      const seg = (e1: number, e2: number) => {
        out.push(ex[e1 * 2], ex[e1 * 2 + 1], ex[e2 * 2], ex[e2 * 2 + 1]);
      };
      switch (idx) {
        case 1: case 14: seg(0, 3); break;
        case 2: case 13: seg(0, 1); break;
        case 3: case 12: seg(1, 3); break;
        case 4: case 11: seg(1, 2); break;
        case 6: case 9: seg(0, 2); break;
        case 7: case 8: seg(2, 3); break;
        case 5: case 10: {
          const centre = (a + b + c + d) * 0.25;
          const aPos = a > 0;
          // saddle: connect so that the centre's sign region stays joined
          if ((centre > 0) === aPos) { seg(0, 1); seg(2, 3); } else { seg(0, 3); seg(1, 2); }
          break;
        }
      }
    }
  }
  return new Float32Array(out);
}
