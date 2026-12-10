// Chladni figures: which figure each mode index shows, and the canonical
// amplitude model the engine uses (listening-station placement quality).

import type { Figure, Movement, Shape } from './types';

// ---------------------------------------------------------------------------
// Bessel functions (integer order) via Bessel's integral, Simpson's rule.
// J_n(x) = (1/π) ∫_0^π cos(nτ − x sin τ) dτ. Accurate to ~1e-9 for x ≤ 40.

const BESSEL_STEPS = 240;

export function besselJ(n: number, x: number): number {
  const N = BESSEL_STEPS;
  const h = Math.PI / N;
  let s = 0;
  for (let i = 0; i <= N; i++) {
    const t = i * h;
    const f = Math.cos(n * t - x * Math.sin(t));
    const w = i === 0 || i === N ? 1 : i % 2 === 1 ? 4 : 2;
    s += w * f;
  }
  return (s * h) / 3 / Math.PI;
}

const zeroCache = new Map<number, number[]>();

/** First `count` positive zeros of J_n. */
export function besselZeros(n: number, count = 8): number[] {
  const cached = zeroCache.get(n);
  if (cached && cached.length >= count) return cached.slice(0, count);
  const zeros: number[] = [];
  let x = n === 0 ? 0.5 : n * 0.9 + 0.5;
  const step = 0.05;
  let fPrev = besselJ(n, x);
  while (zeros.length < count && x < 80) {
    const x2 = x + step;
    const f2 = besselJ(n, x2);
    if (fPrev === 0 || fPrev * f2 < 0) {
      let a = x;
      let b = x2;
      let fa = fPrev;
      for (let i = 0; i < 50; i++) {
        const mid = 0.5 * (a + b);
        const fm = besselJ(n, mid);
        if (fa * fm <= 0) {
          b = mid;
        } else {
          a = mid;
          fa = fm;
        }
      }
      zeros.push(0.5 * (a + b));
    }
    x = x2;
    fPrev = f2;
  }
  zeroCache.set(n, zeros);
  return zeros.slice(0, count);
}

// Associated Legendre P_l^m(x), m ≥ 0 (Condon-Shortley phase omitted: sign is irrelevant here).
export function legendreP(l: number, m: number, x: number): number {
  let pmm = 1;
  if (m > 0) {
    const somx2 = Math.sqrt(Math.max(0, (1 - x) * (1 + x)));
    let fact = 1;
    for (let i = 1; i <= m; i++) {
      pmm *= fact * somx2;
      fact += 2;
    }
  }
  if (l === m) return pmm;
  let pmmp1 = x * (2 * m + 1) * pmm;
  if (l === m + 1) return pmmp1;
  let pll = 0;
  for (let ll = m + 2; ll <= l; ll++) {
    pll = (x * (2 * ll - 1) * pmmp1 - (ll + m - 1) * pmm) / (ll - m);
    pmm = pmmp1;
    pmmp1 = pll;
  }
  return pll;
}

// ---------------------------------------------------------------------------
// Figure sequences per movement.

function buildSquare(): Figure[] {
  const pairs: [number, number][] = [];
  for (let n = 2; n <= 12; n++) for (let m = 1; m < n; m++) pairs.push([m, n]);
  pairs.sort((a, b) => a[0] * a[0] + a[1] * a[1] - (b[0] * b[0] + b[1] * b[1]) || a[0] - b[0]);
  const out: Figure[] = [];
  for (const [m, n] of pairs) {
    out.push({ shape: 'square', m, n, variant: 0 });
    out.push({ shape: 'square', m, n, variant: 1 });
  }
  return out;
}

function buildCircle(): Figure[] {
  const list: { f: Figure; k: number }[] = [];
  for (let n = 0; n <= 12; n++) {
    const z = besselZeros(n, 7);
    for (let j = 0; j < 7; j++) {
      if (n === 0 && j === 0) continue; // the rim alone: no interior nodal line, not a figure
      // m counts nodal circles including the rim (PLATE_API convention): j-th zero → m = j + 1
      list.push({ f: { shape: 'circle', m: j + 1, n }, k: z[j] });
    }
  }
  list.sort((a, b) => a.k - b.k);
  return list.map((e) => e.f);
}

function buildSphere(): Figure[] {
  const out: Figure[] = [];
  const pick: Record<number, number[]> = {
    1: [0, 1],
    2: [0, 2],
    3: [1, 3],
    4: [0, 2, 4],
    5: [1, 3, 5],
    6: [0, 3, 6],
    7: [2, 5, 7],
    8: [0, 4, 8],
  };
  for (let l = 1; l <= 30; l++) {
    const ms = pick[l] ?? [Math.floor(l / 4), Math.floor(l / 2), l];
    for (const m of ms) out.push({ shape: 'sphere', l, m, n: l });
  }
  return out;
}

let SQUARE: Figure[] | null = null;
let CIRCLE: Figure[] | null = null;
let SPHERE: Figure[] | null = null;

export function figureList(shape: Shape): Figure[] {
  if (shape === 'square') return (SQUARE ??= buildSquare());
  if (shape === 'circle') return (CIRCLE ??= buildCircle());
  return (SPHERE ??= buildSphere());
}

export function shapeForMovement(mv: Movement): Shape {
  return mv === 1 ? 'square' : mv === 2 ? 'circle' : 'sphere';
}

/** The figure shown at mode index `mode` in movement `mv`. */
export function figureFor(mv: Movement, mode: number): Figure {
  const list = figureList(shapeForMovement(mv));
  const i = Math.max(0, Math.min(list.length - 1, Math.floor(mode)));
  return { ...list[i] };
}

export function figureKey(f: Figure): string {
  if (f.shape === 'square') return `square:${f.m}:${f.n}:${f.variant ?? 0}`;
  if (f.shape === 'circle') return `circle:${f.m}:${f.n}`;
  return `sphere:${f.l ?? f.n}:${f.m}`;
}

export function parseFigureKey(key: string): Figure | null {
  const p = key.split(':');
  const nums = p.slice(1).map(Number);
  if (nums.some((v) => !Number.isFinite(v))) return null;
  if (p[0] === 'square' && p.length === 4) return { shape: 'square', m: nums[0], n: nums[1], variant: nums[2] };
  if (p[0] === 'circle' && p.length === 3) return { shape: 'circle', m: nums[0], n: nums[1] };
  if (p[0] === 'sphere' && p.length === 3) return { shape: 'sphere', l: nums[0], m: nums[1], n: nums[0] };
  return null;
}

// ---------------------------------------------------------------------------
// Amplitude model, matching docs/PLATE_API.md so a Figure can go straight to
// plate.setFigure(). x, y in plate coordinates, -1..1, y down (screen order).
//
// square: u=(x+1)/2, v=(y+1)/2;  f = cos(nπu)cos(mπv) − cos(mπu)cos(nπv)  (variant 0)
//                                f = cos(nπu)cos(mπv) + cos(mπu)cos(nπv)  (variant 1)
// circle: r=√(x²+y²) (≤1), θ=atan2(y,x);  f = J_n(j_{n,m}·r)·cos(nθ)
//         (clamped rim; m = nodal circles counting the rim, ≥ 1; n = nodal diameters)
// sphere: unrotated body frame, front hemisphere z=√(1−x²−y²); pole +y; cosΘ=y, φ=atan2(x,z);
//         f = P_l^m(cosΘ)·cos(mφ)   (l = degree, m = order; Figure.n mirrors l)
//
// The engine only uses these for gameplay on circles (listening-station quality,
// antinode spots); the plate renders every figure itself.

const RADIAL_SAMPLES = 1024;
const radialCache = new Map<string, Float64Array>();

/**
 * J_n(j_{n,m}·r) on the unit disc (j_{n,m} = the m-th zero of J_n, m ≥ 1, so the rim
 * is the m-th nodal circle), from a cached table with linear interpolation
 * (relative error ~1e-4): Bessel quadrature is too slow to run thousands of times per step.
 */
export function circleRadial(n: number, m: number, r: number): number {
  const mm = Math.max(1, Math.floor(m));
  const key = `${n}:${mm}`;
  let tab = radialCache.get(key);
  if (!tab) {
    const k = besselZeros(n, mm)[mm - 1];
    tab = new Float64Array(RADIAL_SAMPLES + 1);
    for (let i = 0; i <= RADIAL_SAMPLES; i++) tab[i] = besselJ(n, (k * i) / RADIAL_SAMPLES);
    radialCache.set(key, tab);
  }
  const u = Math.max(0, Math.min(1, r)) * RADIAL_SAMPLES;
  const i = Math.min(RADIAL_SAMPLES - 1, Math.floor(u));
  const t = u - i;
  return tab[i] * (1 - t) + tab[i + 1] * t;
}

export function figureAmplitude(f: Figure, x: number, y: number): number {
  if (f.shape === 'square') {
    const u = (x + 1) / 2;
    const v = (y + 1) / 2;
    const a = Math.cos(f.n * Math.PI * u) * Math.cos(f.m * Math.PI * v);
    const b = Math.cos(f.m * Math.PI * u) * Math.cos(f.n * Math.PI * v);
    return (f.variant ?? 0) === 1 ? a + b : a - b;
  }
  if (f.shape === 'circle') {
    const r = Math.hypot(x, y);
    if (r > 1) return 0;
    const th = Math.atan2(y, x);
    return circleRadial(f.n, f.m, r) * Math.cos(f.n * th);
  }
  const r2 = x * x + y * y;
  if (r2 > 1) return 0;
  const z = Math.sqrt(1 - r2);
  const l = f.l ?? f.n;
  const phi = Math.atan2(x, z);
  return legendreP(l, f.m, y) * Math.cos(f.m * phi);
}

const maxCache = new Map<string, number>();

/** max |u| over the plate for this figure (sampled). */
export function figureMaxAmplitude(f: Figure): number {
  const key = figureKey(f);
  const hit = maxCache.get(key);
  if (hit !== undefined) return hit;
  let mx = 0;
  if (f.shape === 'circle') {
    for (let i = 0; i <= RADIAL_SAMPLES; i++) mx = Math.max(mx, Math.abs(circleRadial(f.n, f.m, i / RADIAL_SAMPLES)));
  } else {
    const N = 96;
    for (let i = 0; i <= N; i++)
      for (let j = 0; j <= N; j++) {
        const x = -1 + (2 * i) / N;
        const y = -1 + (2 * j) / N;
        if (f.shape === 'sphere' && x * x + y * y > 1) continue;
        mx = Math.max(mx, Math.abs(figureAmplitude(f, x, y)));
      }
  }
  mx = mx > 1e-9 ? mx : 1;
  maxCache.set(key, mx);
  return mx;
}

/** |u|/max|u| in 0..1. */
export function figureIntensity(f: Figure, x: number, y: number): number {
  const v = Math.abs(figureAmplitude(f, x, y)) / figureMaxAmplitude(f);
  return Math.max(0, Math.min(1, v));
}

const spotCache = new Map<string, { x: number; y: number; intensity: number }[]>();

/**
 * Best listening spots (antinodes) for a circle figure, strongest first,
 * at least `minSep` apart. Used by the station auto-placer and the UI hint.
 */
export function antinodeSpots(f: Figure, count = 6, minSep = 0.42): { x: number; y: number; intensity: number }[] {
  const key = `${figureKey(f)}|${count}|${minSep}`;
  const hit = spotCache.get(key);
  if (hit) return hit.map((s) => ({ ...s }));
  const pts: { x: number; y: number; intensity: number }[] = [];
  const R = 22;
  const T = 96;
  for (let i = 1; i <= R; i++) {
    const r = (i / (R + 1)) * 0.95;
    for (let j = 0; j < T; j++) {
      const th = (j / T) * Math.PI * 2;
      const x = r * Math.cos(th);
      const y = r * Math.sin(th);
      pts.push({ x, y, intensity: figureIntensity(f, x, y) });
    }
  }
  pts.sort((a, b) => b.intensity - a.intensity || a.x - b.x || a.y - b.y);
  const out: { x: number; y: number; intensity: number }[] = [];
  for (const p of pts) {
    if (out.length >= count) break;
    if (out.every((q) => Math.hypot(q.x - p.x, q.y - p.y) >= minSep)) out.push(p);
  }
  spotCache.set(key, out.map((s) => ({ ...s })));
  return out;
}
