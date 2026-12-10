// Mock-only canvas2D drawings for the Nodal design mock.
// The real plate is WebGL (src/plate). This file exists so the mock shows a true
// Chladni figure, lit the way DESIGN.md specifies, not a placeholder.

const PI = Math.PI;

/** Square free plate approximation: cos(n pi x)cos(m pi y) + s cos(m pi x)cos(n pi y). x,y in [0,1]. */
export function field(m, n, s, x, y) {
  return Math.cos(n * PI * x) * Math.cos(m * PI * y) + s * Math.cos(m * PI * x) * Math.cos(n * PI * y);
}
function grad(m, n, s, x, y) {
  const gx = -n * PI * Math.sin(n * PI * x) * Math.cos(m * PI * y) - s * m * PI * Math.sin(m * PI * x) * Math.cos(n * PI * y);
  const gy = -m * PI * Math.cos(n * PI * x) * Math.sin(m * PI * y) - s * n * PI * Math.cos(m * PI * x) * Math.sin(n * PI * y);
  return Math.hypot(gx, gy);
}

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const css = (el, name) => getComputedStyle(el).getPropertyValue(name).trim();

/** Circular plate (movement II): m nodal diameters, n nodal circles. */
function fieldCircle(m, n, x, y) {
  const X = x - 0.5, Y = y - 0.5;
  const r = Math.hypot(X, Y) * 2, th = Math.atan2(Y, X);
  return Math.cos(m * th) * Math.cos(n * PI * r ** 1.12 + 0.35);
}
/** Sphere seen face-on (movement III): meridians and latitude bands, axis tipped toward the viewer. */
function fieldSphere(m, n, x, y, a = 0.42) {
  const X = (x - 0.5) * 2, Y = (y - 0.5) * 2;
  const Z = Math.sqrt(Math.max(0, 1 - X * X - Y * Y));
  const Yp = Y * Math.cos(a) - Z * Math.sin(a), Zp = Y * Math.sin(a) + Z * Math.cos(a);
  const lat = Math.asin(Math.max(-1, Math.min(1, Yp))), lon = Math.atan2(X, Zp);
  return Math.cos(m * lon) * Math.sin(n * lat + (n % 2 ? 0 : PI / 2)) * Math.cos(lat) ** 0.5;
}

/** The field drawn by drawPlate, for overlays (station quality, antinode spots). x,y in [0,1]. */
export function plateField(shape, m, n, s, x, y) {
  return shape === 'circle' ? fieldCircle(m, n, x, y) : shape === 'sphere' ? fieldSphere(m, n, x, y) : field(m, n, s, x, y);
}

/**
 * Draw a lit plate with sand settled on the nodal lines.
 * opts: { m, n, s, seed, density, drive, shape: 'square' | 'circle' | 'sphere' }
 */
export function drawPlate(canvas, opts) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = canvas.clientWidth;
  const W = Math.round(size * dpr);
  canvas.width = W; canvas.height = W;
  const ctx = canvas.getContext('2d');
  const { m, n, s = -1, seed = 7, density = 1, drive = 0.25, shape = 'square', tilt = 0.42 } = opts;
  const round = shape !== 'square';
  const F = shape === 'circle' ? (x, y) => fieldCircle(m, n, x, y)
    : shape === 'sphere' ? (x, y) => fieldSphere(m, n, x, y, tilt)
    : (x, y) => field(m, n, s, x, y);
  const G = shape === 'square' ? (x, y) => grad(m, n, s, x, y)
    : (x, y) => { const h = 1e-3; return Math.hypot(F(x + h, y) - F(x - h, y), F(x, y + h) - F(x, y - h)) / (2 * h); };
  const inside = (x, y) => !round || (x - 0.5) ** 2 + (y - 0.5) ** 2 < 0.25;
  const base = hex(css(canvas, '--plate-base'));
  const sheen = hex(css(canvas, '--plate-sheen'));
  const grain = hex(css(canvas, '--plate-grain'));
  const shade = hex(css(canvas, '--plate-grain-shade'));
  const ridge = hex(css(canvas, '--plate-ridge'));
  const glow = hex(css(canvas, '--plate-glow'));
  const R = rng(seed);

  // Accumulate grains (light) and their shadows.
  const acc = new Float32Array(W * W);
  const sh = new Float32Array(W * W);
  const grainPx = 1; // one device pixel: finer sand on dense screens, same coverage
  const N = Math.round(2600000 * density * (W / 768) ** 2);
  const sigma = 0.0046, halo = 0.065;
  const clampR = 0.021;
  const gFloor = (shape === 'square' ? 1.6 : 1.2) * Math.hypot(m, n); // keeps crossings from blooming into stars
  for (let i = 0; i < N; i++) {
    const x = R(), y = R();
    const dx = x - 0.5, dy = y - 0.5;
    if (shape !== 'sphere' && dx * dx + dy * dy < clampR * clampR * 2.2) continue;
    if (!inside(x, y)) continue;
    const f = F(x, y);
    const g = Math.max(G(x, y), gFloor);
    const d = Math.abs(f) / g; // distance to the nodal line, in plate units
    const core = Math.exp(-((d / sigma) ** 2)) * 0.92 + 0.3 * Math.exp(-((d / (sigma * 2.4)) ** 2));
    const soft = 0.16 * Math.exp(-((Math.abs(f) / halo) ** 2));
    const stray = 0.0022;
    let p = Math.max(core, soft) + stray;
    // grains thin out near the free edges where they slide off
    const edge = round ? 0.5 - Math.hypot(dx, dy) : Math.min(x, y, 1 - x, 1 - y);
    if (edge < 0.012) p *= edge / 0.012;
    if (R() > p) continue;
    const jx = (R() - 0.5) * 0.0025, jy = (R() - 0.5) * 0.0025;
    const px = Math.floor((x + jx) * W), py = Math.floor((y + jy) * W);
    const b = 0.35 + 0.65 * R() * R() + (R() < 0.02 ? 0.9 : 0);
    for (let oy = 0; oy < grainPx; oy++) for (let ox = 0; ox < grainPx; ox++) {
      const X = px + ox, Y = py + oy;
      if (X >= 0 && Y >= 0 && X < W && Y < W) acc[Y * W + X] += b;
      const SX = X + grainPx, SY = Y + grainPx;
      if (SX < W && SY < W) sh[SY * W + SX] += 0.6;
    }
  }

  const img = ctx.createImageData(W, W);
  const D = img.data;
  const rowNoise = new Float32Array(W);
  const RN = rng(seed + 11);
  let v = 0;
  for (let y = 0; y < W; y++) { v = v * 0.86 + (RN() - 0.5) * 0.7; rowNoise[y] = v; }
  const lx = 0.16, ly = 0.08; // lamp: up and to the left
  for (let y = 0; y < W; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const u = x / W, w = y / W;
      if (!inside(u, w)) { D[i * 4 + 3] = 0; continue; }
      // steel: base + lamp sheen (broad, soft) + brushed grain
      const r2 = ((u - lx) ** 2 + (w - ly) ** 2);
      const sheenAmt = 0.5 * Math.exp(-r2 / 0.42) + 0.1 * Math.exp(-r2 / 1.6);
      const brush = 1 + rowNoise[y] * 0.05 + (RN() - 0.5) * 0.035;
      let r = (base[0] + (sheen[0] - base[0]) * sheenAmt) * brush;
      let g = (base[1] + (sheen[1] - base[1]) * sheenAmt) * brush;
      let bl = (base[2] + (sheen[2] - base[2]) * sheenAmt) * brush;
      if (shape === 'sphere') { // limb: darker toward the edge, then a thin rim of light
        const rr = Math.min(1, Math.hypot(u - 0.5, w - 0.5) * 2), Z = Math.sqrt(1 - rr * rr);
        const k = 0.55 + 0.45 * Z ** 0.7, rim = 0.9 * (1 - Z) ** 4;
        r = base[0] * k + sheen[0] * rim; g = base[1] * k + sheen[1] * rim; bl = base[2] * k + sheen[2] * rim;
      }
      // vibration glow: faint light where the plate moves most (away from the lines)
      if (drive > 0) {
        const f = Math.abs(F(u, w));
        const gl = drive * 0.05 * Math.min(1, f / 1.6);
        r += glow[0] * gl; g += glow[1] * gl; bl += glow[2] * gl;
      }
      // grain shadows darken the steel
      const sd = 1 - Math.min(0.75, sh[i] * 0.45);
      r *= sd; g *= sd; bl *= sd;
      // sand: shade -> lit -> ridge as grains pile up
      const a = acc[i];
      if (a > 0) {
        const cover = 1 - Math.exp(-a * 1.35);
        const t = Math.min(1, a / 2.6);
        const t2 = Math.max(0, Math.min(1, (a - 2.2) / 3));
        const sr = shade[0] + (grain[0] - shade[0]) * t, sg = shade[1] + (grain[1] - shade[1]) * t, sb = shade[2] + (grain[2] - shade[2]) * t;
        const cr = sr + (ridge[0] - sr) * t2, cg = sg + (ridge[1] - sg) * t2, cb = sb + (ridge[2] - sb) * t2;
        // grains nearer the lamp catch more light
        const lit = 0.86 + 0.22 * Math.exp(-r2 / 0.35);
        r = r + (cr * lit - r) * cover; g = g + (cg * lit - g) * cover; bl = bl + (cb * lit - bl) * cover;
      }
      const o = i * 4;
      D[o] = r; D[o + 1] = g; D[o + 2] = bl; D[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  ctx.save();
  ctx.lineWidth = 1 * dpr;
  if (shape === 'square') { // machined edge: lit top-left, dark bottom-right
    ctx.strokeStyle = `rgba(${sheen.join(',')},0.9)`;
    ctx.beginPath(); ctx.moveTo(0.5 * dpr, W); ctx.lineTo(0.5 * dpr, 0.5 * dpr); ctx.lineTo(W, 0.5 * dpr); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath(); ctx.moveTo(W - 0.5 * dpr, 0); ctx.lineTo(W - 0.5 * dpr, W - 0.5 * dpr); ctx.lineTo(0, W - 0.5 * dpr); ctx.stroke();
  } else if (shape === 'circle') {
    ctx.strokeStyle = `rgba(${sheen.join(',')},0.9)`;
    ctx.beginPath(); ctx.arc(W / 2, W / 2, W / 2 - 0.5 * dpr, PI * 0.75, PI * 1.75); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.beginPath(); ctx.arc(W / 2, W / 2, W / 2 - 0.5 * dpr, PI * 1.75, PI * 2.75); ctx.stroke();
  }
  if (shape !== 'sphere') { // centre clamp: a bronze nut on the post that holds the plate
    const c = W / 2, cr = clampR * W;
    const clamp = css(canvas, '--plate-clamp');
    const grd = ctx.createRadialGradient(c - cr * 0.35, c - cr * 0.4, cr * 0.1, c, c, cr);
    grd.addColorStop(0, '#d9b27a'); grd.addColorStop(0.55, clamp); grd.addColorStop(1, '#2a1e12');
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath(); ctx.arc(c + cr * 0.18, c + cr * 0.22, cr * 1.08, 0, PI * 2); ctx.fill();
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.arc(c, c, cr, 0, PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.beginPath(); ctx.arc(c, c, cr * 0.36, 0, PI * 2); ctx.fill();
  }
  ctx.restore();
}

/** Marching-squares nodal lines, for the figure book and the next-mode preview. */
export function nodalSegments(m, n, s, G = 90) {
  const v = new Float32Array((G + 1) * (G + 1));
  for (let j = 0; j <= G; j++) for (let i = 0; i <= G; i++) v[j * (G + 1) + i] = field(m, n, s, i / G, j / G);
  const segs = [];
  const at = (i, j) => v[j * (G + 1) + i];
  const lerp = (a, b) => a / (a - b);
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1);
    const pts = [];
    if ((a > 0) !== (b > 0)) pts.push([(i + lerp(a, b)) / G, j / G]);
    if ((b > 0) !== (c > 0)) pts.push([(i + 1) / G, (j + lerp(b, c)) / G]);
    if ((d > 0) !== (c > 0)) pts.push([(i + lerp(d, c)) / G, (j + 1) / G]);
    if ((a > 0) !== (d > 0)) pts.push([i / G, (j + lerp(a, d)) / G]);
    if (pts.length === 2) segs.push(pts);
    else if (pts.length === 4) { segs.push([pts[0], pts[1]]); segs.push([pts[2], pts[3]]); }
  }
  return segs;
}

/** Small line drawing of a figure: what the figure book and the mode button show. */
export function drawFigure(canvas, { m, n, s = -1 }, { line, fill, weight = 1.1, pad = 0 } = {}) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const size = canvas.clientWidth;
  const W = Math.round(size * dpr);
  canvas.width = W; canvas.height = W;
  const ctx = canvas.getContext('2d');
  if (fill) { ctx.fillStyle = fill; ctx.fillRect(0, 0, W, W); }
  ctx.strokeStyle = line ?? css(canvas, '--sand');
  ctx.lineWidth = weight * dpr;
  ctx.lineCap = 'round';
  const P = pad * dpr, S = W - 2 * P;
  ctx.beginPath();
  for (const [[x1, y1], [x2, y2]] of nodalSegments(m, n, s, Math.max(48, Math.round(size * 0.9)))) {
    ctx.moveTo(P + x1 * S, P + y1 * S); ctx.lineTo(P + x2 * S, P + y2 * S);
  }
  ctx.stroke();
}

/** SVG path for a Lissajous figure of frequency ratio p:q (the shape of an interval). */
export function lissajousPath(p, q, size, phase = PI / 2, steps = 600) {
  const r = size / 2 - 1.5;
  let d = '';
  for (let k = 0; k <= steps; k++) {
    const t = (k / steps) * 2 * PI;
    const x = size / 2 + r * Math.sin(p * t + phase), y = size / 2 + r * Math.sin(q * t);
    d += (k ? 'L' : 'M') + x.toFixed(2) + ' ' + y.toFixed(2);
  }
  return d;
}

/** SVG path for the summed waveform of a chord (ratios as integers), over `periods` of the chord. */
export function chordWavePath(ints, w, h, periods = 2, steps = 900) {
  let d = '';
  const amp = (h / 2 - 2) / ints.length;
  for (let k = 0; k <= steps; k++) {
    const t = (k / steps) * periods; // one chord period = one cycle of gcd frequency = 1
    let y = 0;
    for (const r of ints) y += Math.sin(2 * PI * r * t);
    d += (k ? 'L' : 'M') + ((k / steps) * w).toFixed(2) + ' ' + (h / 2 - y * amp).toFixed(2);
  }
  return d;
}

/** SVG path for the n-th harmonic of a string: both extremes, so it reads as n loops. */
export function stringModePath(n, w, h) {
  const steps = 160;
  let up = '', down = '';
  for (let k = 0; k <= steps; k++) {
    const x = (k / steps) * w;
    const y = Math.sin((n * PI * k) / steps) * (h / 2 - 1);
    up += (k ? 'L' : 'M') + x.toFixed(2) + ' ' + (h / 2 - y).toFixed(2);
    down += (k ? 'L' : 'M') + x.toFixed(2) + ' ' + (h / 2 + y).toFixed(2);
  }
  return up + down;
}
