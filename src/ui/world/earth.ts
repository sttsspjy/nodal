// Stage 2: the Earth. The globe is the plate (the WebGL plate draws only its sand over it).
// Choirs light cities, cathedrals light brighter ones, whales swim, thunderstorms turn over the
// sea, and the Earth's own hum rings around it. Drawn in world units (globe radius EARTH_R).

import type { GameState } from '../../game';
import { EARTH_R, owned } from './layout';
import { TAU, clamp, hash, rng, pop } from './math';
import { glowDot } from './sprites';

const LON0 = (127 * Math.PI) / 180; // Korea faces us
const LAT0 = (22 * Math.PI) / 180;

interface Mask {
  data: Uint8ClampedArray;
  W: number;
  H: number;
}
let mask: Mask | null = null;
let maskLoading = false;
let maskVersion = 0;

/** Rasterise the land outlines (Natural Earth 1:110m via world-atlas, loaded on demand). */
export function loadLand(): void {
  if (mask || maskLoading || typeof document === 'undefined') return;
  maskLoading = true;
  import('./geo/land-110m.json')
    .then((m) => {
      const topo = (m as { default: unknown }).default as {
        transform: { scale: [number, number]; translate: [number, number] };
        arcs: number[][][];
        objects: { land: { geometries: { type: string; arcs: number[][] | number[][][] }[] } };
      };
      const tf = topo.transform;
      const arcs = topo.arcs.map((a) => {
        let x = 0;
        let y = 0;
        return a.map((p) => {
          x += p[0];
          y += p[1];
          return [x * tf.scale[0] + tf.translate[0], y * tf.scale[1] + tf.translate[1]];
        });
      });
      const ring = (idx: number[]) => {
        const out: number[][] = [];
        for (const i of idx) {
          const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i];
          for (let k = out.length ? 1 : 0; k < a.length; k++) out.push(a[k]);
        }
        return out;
      };
      const W = 2048;
      const H = 1024;
      const c = document.createElement('canvas');
      c.width = W;
      c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.fillStyle = '#000';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#fff';
      for (const geo of topo.objects.land.geometries) {
        const polys = (geo.type === 'Polygon' ? [geo.arcs] : geo.arcs) as number[][][];
        for (const poly of polys) {
          g.beginPath();
          for (const r of poly) {
            const pts = ring(r);
            pts.forEach((p, k) => {
              const x = ((p[0] + 180) / 360) * W;
              const y = ((90 - p[1]) / 180) * H;
              if (k) g.lineTo(x, y);
              else g.moveTo(x, y);
            });
            g.closePath();
          }
          g.fill('evenodd');
        }
      }
      mask = { data: g.getImageData(0, 0, W, H).data, W, H };
      tex = null;
      maskVersion++;
    })
    .catch(() => {
      maskLoading = false;
    });
}

export function landVersion(): number {
  return maskVersion;
}

function isLand(lon: number, lat: number): boolean {
  const m = mask;
  if (!m) {
    const v = Math.sin(lon * 3.1) * Math.cos(lat * 2.3) + 0.6 * Math.sin(lon * 7.3 + 1.1) * Math.sin(lat * 5.1 + 0.4) + 0.3 * Math.sin(lon * 13 + lat * 9);
    return v > 0.55;
  }
  const x = Math.floor(((((lon * 180) / Math.PI + 540) % 360) / 360) * m.W);
  const y = clamp(Math.floor(((90 - (lat * 180) / Math.PI) / 180) * m.H), 0, m.H - 1);
  return m.data[(y * m.W + x) * 4] > 127;
}

/** Unit disc (y down) → longitude, latitude (orthographic projection). */
function inv(x: number, y: number, out: [number, number]): boolean {
  const yy = -y;
  const rho = Math.sqrt(x * x + yy * yy);
  if (rho > 1) return false;
  const c = Math.asin(rho);
  const sc = Math.sin(c);
  const cc = Math.cos(c);
  const s0 = Math.sin(LAT0);
  const c0 = Math.cos(LAT0);
  out[1] = rho < 1e-9 ? LAT0 : Math.asin(cc * s0 + (yy * sc * c0) / rho);
  out[0] = LON0 + Math.atan2(x * sc, rho * cc * c0 - yy * sc * s0);
  return true;
}

let tex: HTMLCanvasElement | null = null;
let land: [number, number][] = [];
let sea: [number, number][] = [];

interface GlobeBuild {
  c: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  img: ImageData;
  j: number;
  r: () => number;
  L: [number, number][];
  S: [number, number][];
  mask: number;
}
const GLOBE_P = 720;
let building: GlobeBuild | null = null;
let standIn = false;
let blank: HTMLCanvasElement | null = null;

/**
 * While on, globe() hands out a small blank picture instead of building the real one: the
 * world's GPU warm-up draws the Earth at start-up only to make the GPU ready for it.
 */
export function useGlobeStandIn(on: boolean): void {
  standIn = on;
  if (!on) blank = null;
}

/** The globe, lit from the upper left, with its night side; built once per land mask. */
export function globe(): HTMLCanvasElement {
  if (tex) return tex;
  if (standIn) {
    // Same size and kind as the real one (pixels put from memory), so the GPU prepares the same path.
    if (!blank) {
      blank = document.createElement('canvas');
      blank.width = blank.height = GLOBE_P;
      const g = blank.getContext('2d')!;
      g.putImageData(g.createImageData(GLOBE_P, GLOBE_P), 0, 0);
    }
    return blank;
  }
  buildGlobe(1e9);
  return tex!;
}

/**
 * Build some rows of the globe (about `ms` milliseconds' worth); true once it is finished.
 * The world calls it from idle callbacks while the player is still in the workshop.
 */
export function buildGlobe(ms = 8): boolean {
  if (tex) return true;
  loadLand();
  if (!building || building.mask !== maskVersion) {
    const c = document.createElement('canvas');
    c.width = c.height = GLOBE_P;
    const g = c.getContext('2d')!;
    building = { c, g, img: g.createImageData(GLOBE_P, GLOBE_P), j: 0, r: rng(77), L: [], S: [], mask: maskVersion };
  }
  const b = building;
  const t0 = performance.now();
  while (b.j < GLOBE_P && performance.now() - t0 < ms) globeRows(b, 24);
  if (b.j < GLOBE_P) return false;
  building = null;
  finishGlobe(b);
  return true;
}

function globeRows(b: GlobeBuild, rows: number): void {
  const P = GLOBE_P;
  const d = b.img.data;
  const r = b.r;
  const L = b.L;
  const S = b.S;
  const q: [number, number] = [0, 0];
  const j1 = Math.min(P, b.j + rows);
  for (let j = b.j; j < j1; j++) {
    for (let i = 0; i < P; i++) {
      const x = ((i + 0.5) / P) * 2 - 1;
      const y = ((j + 0.5) / P) * 2 - 1;
      if (!inv(x, y, q)) continue;
      const z = Math.sqrt(Math.max(0, 1 - x * x - y * y));
      const lam = clamp(0.22 + 0.9 * (-0.45 * x - 0.55 * y + 0.7 * z), 0.04, 1.1);
      const isL = isLand(q[0], q[1]);
      const n = r() * 0.05;
      const polar = Math.abs(q[1]);
      let col: [number, number, number];
      if (isL) col = polar > 1.15 ? [182, 194, 200] : polar > 0.95 ? [70, 86, 80] : [44, 70, 62];
      else col = polar > 1.2 ? [112, 132, 144] : [12, 40, 62];
      const k = (j * P + i) * 4;
      d[k] = col[0] * lam + n * 30;
      d[k + 1] = col[1] * lam + n * 30;
      d[k + 2] = col[2] * lam + n * 34;
      d[k + 3] = 255;
      if ((i + j * 7) % 41 === 0 && z > 0.22) (isL && polar < 1.1 ? L : S).push([x, y]);
    }
  }
  b.j = j1;
}

function finishGlobe(b: GlobeBuild): void {
  const P = GLOBE_P;
  const { c, g, img, L, S } = b;
  g.putImageData(img, 0, 0);
  // Limb darkening and a thin blue atmosphere at the edge.
  g.globalCompositeOperation = 'source-atop';
  const sh = g.createRadialGradient(P * 0.36, P * 0.32, P * 0.1, P / 2, P / 2, P / 2);
  sh.addColorStop(0, 'rgba(0,0,0,0)');
  sh.addColorStop(0.75, 'rgba(2,6,14,0.12)');
  sh.addColorStop(1, 'rgba(2,6,14,0.55)');
  g.fillStyle = sh;
  g.fillRect(0, 0, P, P);
  const rim = g.createRadialGradient(P / 2, P / 2, P * 0.44, P / 2, P / 2, P / 2);
  rim.addColorStop(0, 'rgba(120,200,255,0)');
  rim.addColorStop(1, 'rgba(120,200,255,0.28)');
  g.fillStyle = rim;
  g.fillRect(0, 0, P, P);
  g.globalCompositeOperation = 'source-over';
  const order = (p: [number, number], a: number, b: number) => hash(Math.round(p[0] * 9973 * a + p[1] * 7919 * b));
  land = L.sort((a, b) => order(a, 1, 3) - order(b, 1, 3));
  sea = S.sort((a, b) => order(a, 5, 1) - order(b, 5, 1));
  tex = c;
}

let cityDot: ReturnType<typeof glowDot> | null = null;
let bigDot: ReturnType<typeof glowDot> | null = null;

export interface EarthFrame {
  s: GameState;
  /** World units per CSS pixel (line widths and dot sizes that stay the same on screen). */
  px: number;
  now: number;
  /** Arrival time of each city light by index (choir) and cathedral, for the pop. */
  bornChoir: Float64Array | null;
  bornNave: Float64Array | null;
}

/** Everything on the Earth that holds still: the globe and its city lights. */
export function drawEarthStatic(g: CanvasRenderingContext2D, f: EarthFrame, withCities: boolean): void {
  const R = EARTH_R;
  const at = g.createRadialGradient(0, 0, R * 0.92, 0, 0, R * 1.3);
  at.addColorStop(0, 'rgba(110,190,220,0.17)');
  at.addColorStop(0.3, 'rgba(110,190,220,0.05)');
  at.addColorStop(1, 'rgba(110,190,220,0)');
  g.fillStyle = at;
  g.beginPath();
  g.arc(0, 0, R * 1.3, 0, TAU);
  g.fill();
  g.drawImage(globe(), -R, -R, R * 2, R * 2);
  g.beginPath();
  g.arc(0, 0, R, 0, TAU);
  g.strokeStyle = 'rgba(170,225,235,0.12)';
  g.lineWidth = 1 * f.px;
  g.stroke();
  if (withCities) cities(g, f, false);
  // The workshop: a gold pin where it all started.
  const wx = 0;
  const wy = -0.27 * R;
  g.beginPath();
  g.arc(wx, wy, 4 * f.px, 0, TAU);
  g.fillStyle = '#F2C46D';
  g.fill();
  g.beginPath();
  g.arc(wx, wy, 8 * f.px, 0, TAU);
  g.strokeStyle = 'rgba(242,196,109,0.5)';
  g.lineWidth = 1.5 * f.px;
  g.stroke();
}

/** City lights. `onlyNew` draws just the ones still landing (the rest are in the static layer). */
export function cities(g: CanvasRenderingContext2D, f: EarthFrame, onlyNew: boolean): boolean {
  if (!land.length) return false;
  cityDot ??= glowDot('255,214,150');
  bigDot ??= glowDot('255,236,200');
  const R = EARTH_R;
  const nc = Math.min(320, owned(f.s, 'choir'));
  // Lights keep their size relative to the globe, so a small globe (a phone) is not blown out.
  const rScreen = R / f.px;
  const dot = Math.min(7, Math.max(3, rScreen * 0.03));
  const bigD = Math.min(12, Math.max(5, rScreen * 0.052));
  const nn = Math.min(160, owned(f.s, 'nave'));
  let any = false;
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < nc; i++) {
    const age = f.bornChoir && i < f.bornChoir.length ? (f.now - f.bornChoir[i]) / 0.9 : 9;
    if (onlyNew !== age < 1) continue;
    any = true;
    const p = land[i % land.length];
    const s = dot * f.px * pop(age) * (1 + (age < 1 ? 1.2 * (1 - age) : 0));
    g.drawImage(cityDot as CanvasImageSource, p[0] * R - s, p[1] * R - s, s * 2, s * 2);
  }
  for (let i = 0; i < nn; i++) {
    const age = f.bornNave && i < f.bornNave.length ? (f.now - f.bornNave[i]) / 0.9 : 9;
    if (onlyNew !== age < 1) continue;
    any = true;
    const p = land[(i * 5 + 101) % land.length];
    const s = bigD * f.px * pop(age) * (1 + (age < 1 ? 1.2 * (1 - age) : 0));
    g.drawImage(bigDot as CanvasImageSource, p[0] * R - s, p[1] * R - s, s * 2, s * 2);
  }
  g.globalCompositeOperation = 'source-over';
  return any;
}

let storm: HTMLCanvasElement | OffscreenCanvas | null = null;

/** One storm, drawn once: a soft cloud with three spiral bands. */
function stormSprite(): HTMLCanvasElement | OffscreenCanvas {
  if (storm) return storm;
  const n = 96;
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(n, n) : Object.assign(document.createElement('canvas'), { width: n, height: n });
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.translate(n / 2, n / 2);
  const cl = g.createRadialGradient(0, 0, 2, 0, 0, n / 2);
  cl.addColorStop(0, 'rgba(236,244,252,0.34)');
  cl.addColorStop(0.55, 'rgba(236,244,252,0.12)');
  cl.addColorStop(1, 'rgba(236,244,252,0)');
  g.fillStyle = cl;
  g.beginPath();
  g.arc(0, 0, n / 2, 0, TAU);
  g.fill();
  g.lineCap = 'round';
  for (let a = 0; a < 3; a++) {
    g.beginPath();
    for (let t = 0; t <= 1.001; t += 0.05) {
      const r = 6 + t * (n / 2 - 10);
      const ang = a * (TAU / 3) + t * 2.4;
      const x = Math.cos(ang) * r;
      const y = Math.sin(ang) * r;
      if (t === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.strokeStyle = 'rgba(240,246,252,0.42)';
    g.lineWidth = 5;
    g.stroke();
  }
  g.beginPath();
  g.arc(0, 0, 4, 0, TAU);
  g.fillStyle = 'rgba(10,20,30,0.5)';
  g.fill();
  storm = c;
  return c;
}

/** What moves: whales, storms, the hum. Cheap: a few dozen sprites and strokes. */
export function drawEarthMoving(g: CanvasRenderingContext2D, f: EarthFrame, time: number): void {
  const R = EARTH_R;
  const px = f.px;
  // The Earth's hum: rings that spread from the globe.
  const hum = owned(f.s, 'earth');
  const rings = Math.min(6, Math.ceil(hum / 10));
  for (let k = 0; k < rings; k++) {
    const ph = (time * 0.12 + k / rings) % 1;
    g.beginPath();
    g.arc(0, 0, R * (1.03 + ph * 0.45), 0, TAU);
    g.strokeStyle = `rgba(150,235,220,${0.16 * (1 - ph)})`;
    g.lineWidth = 1.5 * px;
    g.stroke();
  }
  if (!sea.length) return;
  g.save();
  g.beginPath();
  g.arc(0, 0, R, 0, TAU);
  g.clip();
  // Thunderstorms: soft cloud spirals turning over the sea, with the odd flash of lightning.
  const ns = Math.min(18, Math.ceil(owned(f.s, 'storm') / 3));
  const sp = stormSprite();
  for (let i = 0; i < ns; i++) {
    const p = sea[(i * 7 + 3) % sea.length];
    const x = p[0] * R;
    const y = p[1] * R;
    const rr = (11 + 7 * hash(i + 4)) * px;
    g.save();
    g.translate(x, y);
    g.rotate(-(time * 0.35 + i));
    g.globalAlpha = 0.8;
    g.drawImage(sp as CanvasImageSource, -rr, -rr, rr * 2, rr * 2);
    g.restore();
    if (hash(Math.floor(time * 3) * 13 + i) > 0.95) {
      g.beginPath();
      g.arc(x, y, rr * 0.35, 0, TAU);
      g.fillStyle = 'rgba(225,238,255,0.55)';
      g.fill();
    }
  }
  g.globalAlpha = 1;
  // Whales: small arcs drifting slowly.
  const nw = Math.min(40, owned(f.s, 'whale'));
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(200,240,235,0.55)';
  g.lineWidth = 1.3 * px;
  const w = 5 * px;
  for (let i = 0; i < nw; i++) {
    const p = sea[(i * 3 + 11) % sea.length];
    const dx = Math.sin(time * 0.1 + i) * 4 * px;
    const x = p[0] * R + dx;
    const y = p[1] * R;
    g.beginPath();
    g.moveTo(x - w, y);
    g.quadraticCurveTo(x, y - w * 0.64, x + w, y);
    g.lineTo(x + w * 1.4, y - w * 0.4);
    g.moveTo(x + w, y);
    g.lineTo(x + w * 1.4, y + w * 0.32);
    g.stroke();
  }
  g.restore();
}

/** A small Earth for the sky: the same globe, drawn at radius r. */
export function smallEarth(g: CanvasRenderingContext2D, x: number, y: number, r: number, px: number): void {
  const t = globe();
  g.save();
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.clip();
  g.drawImage(t, x - r, y - r, r * 2, r * 2);
  g.restore();
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.strokeStyle = 'rgba(150,235,220,0.5)';
  g.lineWidth = px;
  g.stroke();
}
