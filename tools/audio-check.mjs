// Audio verification: renders the engine's scripted scenarios offline in headless
// Edge (demos/audio-render.html, same engine code as the game), pulls the float
// audio back, and measures it: peak, RMS, A-weighted level, DC, clicks, band
// balance, render speed. Writes shots/audio/<scenario>.wav (16-bit), a
// spectrogram PNG per scenario, and shots/audio/report.json.
//
//   node tools/audio-check.mjs [--url http://127.0.0.1:4130] [--only fork,all15] [--no-wav]
//
// Needs a vite dev server serving the project root (see docs/AUDIO_API.md).
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const OUT = 'shots/audio';
// --sr 48000 renders at another rate (for CPU comparisons); results go to shots/audio/sr<rate>/

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const a = process.argv[i];
  if (!a.startsWith('--')) continue;
  const n = process.argv[i + 1];
  if (n === undefined || n.startsWith('--')) args[a.slice(2)] = true;
  else { args[a.slice(2)] = n; i++; }
}
const base = args.url ?? 'http://127.0.0.1:4130';
const DIR = args.sr ? `${OUT}/sr${args.sr}` : OUT;
fs.mkdirSync(DIR, { recursive: true });

// ---------------------------------------------------------------- analysis --

const db = (x) => (x > 0 ? 20 * Math.log10(x) : -Infinity);
const fmt = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : '-inf');

function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const ar = re[i + k + len / 2], ai = im[i + k + len / 2];
        const tr = ar * cr - ai * ci, ti = ar * ci + ai * cr;
        re[i + k + len / 2] = re[i + k] - tr; im[i + k + len / 2] = im[i + k] - ti;
        re[i + k] += tr; im[i + k] += ti;
        const ncr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = ncr;
      }
    }
  }
}

function aWeight(f) {
  if (f <= 0) return 0;
  const f2 = f * f;
  const ra = (12194 ** 2 * f2 * f2) / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2));
  return (ra * 10 ** (2 / 20)) ** 2; // power weight
}

/** STFT of the mono mix. Returns frames of one-sided power spectra (normalised so a full-scale sine = 1 per side-band pair). */
function stft(mono, sr, N, hop) {
  const win = new Float64Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  const frames = [];
  const re = new Float64Array(N), im = new Float64Array(N);
  for (let s = 0; s + N <= mono.length; s += hop) {
    for (let i = 0; i < N; i++) { re[i] = mono[s + i] * win[i]; im[i] = 0; }
    fft(re, im);
    const mag = new Float32Array(N / 2);
    for (let k = 0; k < N / 2; k++) mag[k] = Math.hypot(re[k], im[k]) * (4 / N); // sine amplitude A -> A
    frames.push({ t: (s + N / 2) / sr, mag });
  }
  return frames;
}

function analyse(L, R, sr, meta) {
  const n = L.length;
  const res = { name: meta.name, seconds: n / sr };
  let pk = 0, pkAt = 0, sumL = 0, sumR = 0, ss = 0;
  for (let i = 0; i < n; i++) {
    const a = Math.max(Math.abs(L[i]), Math.abs(R[i]));
    if (a > pk) { pk = a; pkAt = i / sr; }
    sumL += L[i]; sumR += R[i];
    ss += (L[i] * L[i] + R[i] * R[i]) / 2;
  }
  res.peakDb = db(pk);
  res.peakAt = pkAt;
  res.rmsDb = db(Math.sqrt(ss / n));
  res.dc = [sumL / n, sumR / n];
  // DC in 1 s windows
  let dcMax = 0;
  for (let s = 0; s + sr <= n; s += sr) {
    let a = 0, b = 0;
    for (let i = s; i < s + sr; i++) { a += L[i]; b += R[i]; }
    dcMax = Math.max(dcMax, Math.abs(a / sr), Math.abs(b / sr));
  }
  res.dcMax1s = dcMax;
  // short-term RMS (3 s, 0.5 s hop): max and min after the first 3 s
  const W = 3 * sr, H = sr / 2;
  let stMax = -Infinity, stMin = Infinity;
  for (let s = 0; s + W <= n; s += H) {
    let e = 0;
    for (let i = s; i < s + W; i++) e += (L[i] * L[i] + R[i] * R[i]) / 2;
    const v = db(Math.sqrt(e / W));
    if (s >= 3 * sr) { stMax = Math.max(stMax, v); stMin = Math.min(stMin, v); }
  }
  res.st3sMaxDb = stMax;
  res.st3sMinDb = stMin;
  // clicks: windows whose 2nd-difference peak towers over the local baseline
  const win = Math.round(0.005 * sr);
  const nw = Math.floor(n / win);
  const m = new Float32Array(nw);
  for (const X of [L, R]) {
    for (let w = 0; w < nw; w++) {
      let mx = 0;
      const s0 = Math.max(2, w * win);
      for (let i = s0; i < (w + 1) * win; i++) {
        const d = Math.abs(X[i] - 2 * X[i - 1] + X[i - 2]);
        if (d > mx) mx = d;
      }
      if (mx > m[w]) m[w] = mx;
    }
  }
  const clicks = [];
  const span = 40;
  for (let w = 0; w < nw; w++) {
    const lo = Math.max(0, w - span), hi = Math.min(nw, w + span + 1);
    const arr = Array.from(m.subarray(lo, hi)).sort((a, b) => a - b);
    const med = arr[arr.length >> 1];
    if (m[w] > 2e-3 && m[w] > 8 * med) clicks.push({ t: +(w * win / sr).toFixed(3), d2: +m[w].toFixed(4), ratio: +(m[w] / Math.max(med, 1e-9)).toFixed(1) });
  }
  res.clicks = clicks;
  // spectra
  const mono = new Float32Array(n);
  for (let i = 0; i < n; i++) mono[i] = (L[i] + R[i]) / 2;
  const N = 8192;
  const hop = 1024;
  const frames = stft(mono, sr, N, hop);
  const binHz = sr / N;
  const aw = new Float64Array(N / 2);
  for (let k = 0; k < N / 2; k++) aw[k] = aWeight(k * binHz);
  const bands = [[0, 40], [40, 120], [120, 500], [500, 2000], [2000, 6000], [6000, 24000]];
  const bandE = new Float64Array(bands.length);
  let aSum = 0, tot = 0;
  const aFrames = [];
  for (const f of frames) {
    let ae = 0;
    for (let k = 1; k < N / 2; k++) {
      const p = (f.mag[k] * f.mag[k]) / 2 / 1.5; // amplitude^2/2 = power; /1.5 = Hann ENBW (bins)
      ae += p * aw[k];
      tot += p;
      const hz = k * binHz;
      for (let b = 0; b < bands.length; b++) if (hz >= bands[b][0] && hz < bands[b][1]) bandE[b] += p;
    }
    aSum += ae;
    aFrames.push({ t: f.t, ae });
  }
  res.aRmsDb = db(Math.sqrt(aSum / frames.length));
  res.bandsPct = Object.fromEntries(bands.map((b, i) => [`${b[0]}-${b[1]}`, +((100 * bandE[i]) / Math.max(tot, 1e-20)).toFixed(1)]));
  // high-frequency content relative (aliasing hint): energy above 12 kHz
  let hf = 0;
  for (const f of frames) for (let k = Math.floor(12000 / binHz); k < N / 2; k++) hf += (f.mag[k] * f.mag[k]) / 3;
  res.above12kDb = 10 * Math.log10(Math.max(hf / Math.max(tot, 1e-20), 1e-20));
  // segments
  res.segments = (meta.marks ?? []).map(([a, b, label]) => {
    const s = Math.floor(a * sr), e = Math.min(n, Math.floor(b * sr));
    let e2 = 0, p = 0;
    for (let i = s; i < e; i++) { e2 += (L[i] * L[i] + R[i] * R[i]) / 2; p = Math.max(p, Math.abs(L[i]), Math.abs(R[i])); }
    const fr = aFrames.filter((f) => f.t >= a && f.t < b);
    const ae = fr.reduce((x, f) => x + f.ae, 0) / Math.max(1, fr.length);
    return { label, rmsDb: +fmt(db(Math.sqrt(e2 / Math.max(1, e - s)))), aRmsDb: +fmt(db(Math.sqrt(ae))), peakDb: +fmt(db(p)) };
  });
  return { res, frames, binHz };
}

// ------------------------------------------------------------ spectrogram --

const FONT = {
  '0': ['111', '101', '101', '101', '111'], '1': ['010', '110', '010', '010', '111'], '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'], '4': ['101', '101', '111', '001', '001'], '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'], '7': ['111', '001', '010', '010', '010'], '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'], 'k': ['100', '101', '110', '101', '101'], 's': ['011', '100', '010', '001', '110'],
  '.': ['000', '000', '000', '000', '010'], '-': ['000', '000', '111', '000', '000'], 'd': ['001', '001', '111', '101', '111'],
  'B': ['110', '101', '110', '101', '110'], ' ': ['000', '000', '000', '000', '000'],
};

function colormap(v) {
  // v 0..1 -> inferno-like
  const stops = [[0, 0, 4], [31, 12, 72], [85, 15, 109], [136, 34, 106], [186, 54, 85], [227, 89, 51], [249, 140, 10], [249, 201, 50], [252, 255, 164]];
  const x = Math.min(1, Math.max(0, v)) * (stops.length - 1);
  const i = Math.min(stops.length - 2, Math.floor(x));
  const t = x - i;
  return stops[i].map((c, j) => Math.round(c + (stops[i + 1][j] - c) * t));
}

function png(w, h, rgb) {
  const crcT = new Int32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcT[n] = c; }
  const crc = (buf) => { let c = -1; for (const b of buf) c = crcT[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 6 })), chunk('IEND', Buffer.alloc(0))]);
}

function spectrogram(file, frames, binHz, L, R, sr, title) {
  const left = 44, top = 84, specH = 520, bottom = 22;
  const cols = Math.min(1500, frames.length);
  const W = left + cols + 8, H = top + specH + bottom;
  const img = Buffer.alloc(W * H * 3, 0);
  const put = (x, y, c) => { if (x < 0 || y < 0 || x >= W || y >= H) return; const o = (y * W + x) * 3; img[o] = c[0]; img[o + 1] = c[1]; img[o + 2] = c[2]; };
  const text = (x, y, s, c, scale = 2) => {
    for (const ch of s) {
      const g = FONT[ch] ?? FONT[' '];
      for (let r = 0; r < 5; r++) for (let q = 0; q < 3; q++) if (g[r][q] === '1') for (let a = 0; a < scale; a++) for (let b = 0; b < scale; b++) put(x + q * scale + b, y + r * scale + a, c);
      x += 4 * scale;
    }
  };
  const fLo = 20, fHi = 20000;
  const yToF = (y) => fLo * Math.pow(fHi / fLo, 1 - y / (specH - 1));
  const fToY = (f) => Math.round((1 - Math.log(f / fLo) / Math.log(fHi / fLo)) * (specH - 1));
  const dbLo = -110, dbHi = -10;
  for (let c = 0; c < cols; c++) {
    const f0 = Math.floor((c * frames.length) / cols), f1 = Math.max(f0 + 1, Math.floor(((c + 1) * frames.length) / cols));
    for (let y = 0; y < specH; y++) {
      const fa = yToF(y + 0.5), fb = yToF(y - 0.5);
      const ka = fa / binHz, kb = fb / binHz;
      let v = 0;
      for (let fi = f0; fi < f1; fi++) {
        const mag = frames[fi].mag;
        let m;
        if (kb - ka < 1) {
          const k = (ka + kb) / 2, k0 = Math.floor(k), t = k - k0;
          m = (mag[k0] ?? 0) * (1 - t) + (mag[k0 + 1] ?? 0) * t;
        } else {
          m = 0;
          for (let k = Math.floor(ka); k <= Math.ceil(kb) && k < mag.length; k++) m = Math.max(m, mag[k]);
        }
        v = Math.max(v, m);
      }
      put(left + c, top + y, colormap((db(v) - dbLo) / (dbHi - dbLo)));
    }
  }
  // octave grid at A (55 * 2^k), brighter at 1k and 10k
  for (let f = 27.5; f < fHi; f *= 2) { const y = top + fToY(f); for (let x = left; x < left + cols; x += 3) put(x, y, [70, 90, 110]); text(2, y - 4, f >= 1000 ? `${(f / 1000).toFixed(f >= 10000 ? 0 : 1)}k` : `${Math.round(f)}`, [150, 170, 190], 1); }
  for (const f of [1000, 10000]) { const y = top + fToY(f); for (let x = left; x < left + cols; x += 2) put(x, y, [120, 140, 160]); text(left - 16, y - 3, f === 1000 ? '1k' : '10k', [200, 210, 220], 1); }
  const secs = L.length / sr;
  for (let s = 0; s <= secs; s += 5) {
    const x = left + Math.round((s / secs) * (cols - 1));
    for (let y = top; y < top + specH; y += 3) put(x, y, [70, 90, 110]);
    text(x - 4, top + specH + 6, `${s}`, [180, 180, 180], 2);
  }
  // level strip: per-column RMS (blue) and peak (white), dBFS -60..0, guides at -1 and -20
  const stripTop = 8, stripH = 70;
  const lvY = (d) => stripTop + Math.round((Math.min(0, Math.max(-60, d)) / -60) * (stripH - 1));
  for (let c = 0; c < cols; c++) {
    const s0 = Math.floor((c * L.length) / cols), s1 = Math.floor(((c + 1) * L.length) / cols);
    let e = 0, p = 0;
    for (let i = s0; i < s1; i++) { e += (L[i] * L[i] + R[i] * R[i]) / 2; p = Math.max(p, Math.abs(L[i]), Math.abs(R[i])); }
    const yr = lvY(db(Math.sqrt(e / Math.max(1, s1 - s0)))), yp = lvY(db(p));
    for (let y = yr; y < stripTop + stripH; y++) put(left + c, y, [40, 90, 150]);
    put(left + c, yp, [235, 235, 235]);
  }
  for (const [d, col] of [[-1, [220, 60, 60]], [-20, [90, 90, 90]], [-40, [60, 60, 60]]]) { const y = lvY(d); for (let x = left; x < left + cols; x += 2) put(x, y, col); text(2, y - 3, `${d}`, col, 1); }
  text(left, stripTop + stripH + 2, title.slice(0, 120).toLowerCase().replace(/[^0-9ks.\- ]/g, ' '), [120, 120, 120], 1);
  fs.writeFileSync(file, png(W, H, img));
}

function wav16(file, L, R, sr) {
  const n = L.length;
  const buf = Buffer.alloc(44 + n * 4);
  buf.write('RIFF', 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write('WAVE', 8);
  buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
  buf.write('data', 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(L[i] * 32767))), 44 + i * 4);
    buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(R[i] * 32767))), 46 + i * 4);
  }
  fs.writeFileSync(file, buf);
}

// ------------------------------------------------------------------- main --

const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage();
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(`[console.${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => console.log(`[pageerror] ${e.message}`));
async function ready() {
  await page.goto(`${base}/demos/audio-render.html${args.sr ? `?sr=${args.sr}` : ''}`, { waitUntil: 'load' });
  await page.waitForTimeout(1500); // let a pending vite reload happen before we start
  await page.waitForFunction(() => !!window.__audio, null, { timeout: 30000 });
}
await ready();
const all = await page.evaluate(() => window.__audio.scenarios());
const only = args.only ? String(args.only).split(',') : all;
const report = fs.existsSync(`${DIR}/report.json`) ? JSON.parse(fs.readFileSync(`${DIR}/report.json`, 'utf8')) : {};
const rows = [];
for (const name of only) {
  let meta;
  try {
    meta = await page.evaluate((n) => window.__audio.render(n), name);
  } catch (e) {
    console.log(`[retry] ${name}: ${String(e.message).split('\n')[0]}`);
    await ready();
    meta = await page.evaluate((n) => window.__audio.render(n), name);
  }
  const len = await page.evaluate((n) => window.__audio.length(n), name);
  const chans = [];
  const CH = 1 << 20;
  for (let ch = 0; ch < 2; ch++) {
    const out = new Float32Array(len);
    for (let off = 0; off < len; off += CH) {
      const b64 = await page.evaluate(([n, c, o, k]) => window.__audio.chunk(n, c, o, k), [name, ch, off, CH]);
      const bytes = Buffer.from(b64, 'base64');
      out.set(new Float32Array(bytes.buffer, bytes.byteOffset, bytes.byteLength / 4), off);
    }
    chans.push(out);
  }
  await page.evaluate((n) => window.__audio.drop(n), name);
  const [L, R] = chans;
  const { res, frames, binHz } = analyse(L, R, meta.sampleRate, meta);
  res.about = meta.about;
  res.preSafetyPeakDb = db(meta.preSafetyPeak);
  res.preSafetyPeakAt = meta.preSafetyPeakAt;
  res.realtimeFactor = meta.realtimeFactor;
  res.wallMs = meta.wallMs;
  res.maxNodes = meta.maxNodes;
  res.maxOneShots = meta.maxOneShots;
  if (!args['no-wav']) wav16(`${DIR}/${name}.wav`, L, R, meta.sampleRate);
  spectrogram(`${DIR}/${name}.png`, frames, binHz, L, R, meta.sampleRate, `${name}`);
  report[name] = res;
  rows.push(res);
  console.log(
    `${name.padEnd(10)} peak ${fmt(res.peakDb).padStart(6)} dBFS @${fmt(res.peakAt, 2).padStart(6)}s | pre-safety ${fmt(res.preSafetyPeakDb).padStart(6)} | RMS ${fmt(res.rmsDb).padStart(6)} | A ${fmt(res.aRmsDb).padStart(6)} | 3s ${fmt(res.st3sMinDb)}..${fmt(res.st3sMaxDb)} | DC ${res.dcMax1s.toExponential(1)} | clicks ${res.clicks.length} | ${fmt(res.realtimeFactor)}x RT | nodes<=${res.maxNodes} shots<=${res.maxOneShots}`,
  );
  console.log(`           bands% ${JSON.stringify(res.bandsPct)} >12k ${fmt(res.above12kDb)} dB`);
  if (res.clicks.length) console.log(`           clicks at ${res.clicks.slice(0, 12).map((c) => `${c.t}s(x${c.ratio})`).join(' ')}`);
  for (const s of res.segments) console.log(`           ${s.label.padEnd(8)} rms ${fmt(s.rmsDb).padStart(6)}  A ${fmt(s.aRmsDb).padStart(6)}  peak ${fmt(s.peakDb).padStart(6)}`);
}
fs.writeFileSync(`${DIR}/report.json`, JSON.stringify(report, null, 1));
await browser.close();
