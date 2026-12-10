// Plate bench: drives src/plate standalone. Exposes window.__plate and window.__demo
// for scripted screenshots (tools/shot.mjs --script).

import { createPlate, PLATE_PALETTES, PlateUnavailableError, normalizeFigure, type Figure, type Plate } from '../src/plate';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('plate');
const readout = $<HTMLParagraphElement>('readout');

const params = new URLSearchParams(location.search);
const initial: Figure = {
  shape: (params.get('shape') as Figure['shape']) ?? 'square',
  m: Number(params.get('m') ?? 2),
  n: Number(params.get('n') ?? 5),
  variant: Number(params.get('v') ?? 0),
};

let plate: Plate;
try {
  plate = createPlate(canvas, {
    figure: initial,
    drive: 0.35,
    grains: params.get('grains') ? Number(params.get('grains')) : 'auto',
    settled: params.get('settled') !== '0',
  });
} catch (e) {
  const msg = e instanceof PlateUnavailableError ? `The plate needs WebGL2 (${e.reason}).` : String(e);
  const div = document.createElement('div');
  div.className = 'err';
  div.textContent = msg;
  canvas.replaceWith(div);
  throw e;
}

// ---------------------------------------------------------------- figure controls
const mIn = $<HTMLInputElement>('m');
const nIn = $<HTMLInputElement>('n');
const vIn = $<HTMLInputElement>('variant');
const msIn = $<HTMLInputElement>('ms');
const shapeRadios = [...document.querySelectorAll<HTMLInputElement>('input[name="shape"]')];

function currentShape(): Figure['shape'] {
  return (shapeRadios.find((r) => r.checked)?.value as Figure['shape']) ?? 'square';
}

function syncControls(f: Figure) {
  const g = normalizeFigure(f);
  shapeRadios.forEach((r) => (r.checked = r.value === g.shape));
  mIn.value = String(g.m);
  nIn.value = String(g.n);
  vIn.checked = g.variant === 1;
  $('mv').textContent = String(g.m);
  $('nv').textContent = String(g.n);
  markStrip(g);
}

function apply() {
  const f: Figure = { shape: currentShape(), m: Number(mIn.value), n: Number(nIn.value), variant: vIn.checked ? 1 : 0 };
  plate.setFigure(f, { ms: Number(msIn.value) });
  syncControls(plate.figure);
}

for (const el of [mIn, nIn, vIn, ...shapeRadios]) el.addEventListener('input', apply);

const bindRange = (id: string, fn: (v: number) => void, fmt = (v: number) => v.toFixed(2)) => {
  const el = $<HTMLInputElement>(id);
  const out = $(id + 'v');
  const upd = () => {
    const v = Number(el.value);
    if (out) out.textContent = fmt(v);
    fn(v);
  };
  el.addEventListener('input', upd);
  upd();
};

bindRange('drive', (v) => plate.setDrive(v));
let bowLevel = 1;
bindRange('bowlvl', (v) => (bowLevel = v));
bindRange('ms', () => {}, (v) => `${(v / 1000).toFixed(1)}s`);

$('kick').addEventListener('click', () => {
  const a = Math.random() * Math.PI * 2;
  const r = Math.random() * 0.6;
  plate.kick(1, Math.cos(a) * r, Math.sin(a) * r);
});
$('scatter').addEventListener('click', () => plate.scatter());
$('settle').addEventListener('click', () => plate.settle());
$<HTMLSelectElement>('grains').addEventListener('change', (e) => {
  const v = (e.target as HTMLSelectElement).value;
  plate.setGrains(v === 'auto' ? 'auto' : Number(v));
});
$<HTMLSelectElement>('palette').addEventListener('change', (e) => {
  const key = (e.target as HTMLSelectElement).value as keyof typeof PLATE_PALETTES;
  const p = PLATE_PALETTES[key];
  plate.setPalette(p, { ms: 900 });
  document.documentElement.style.setProperty('--room', String(p.background));
  document.body.style.background = String(p.background);
});
$<HTMLInputElement>('reduced').addEventListener('change', (e) => plate.setReducedMotion((e.target as HTMLInputElement).checked));

// ---------------------------------------------------------------- bowing
let bowing = false;
canvas.addEventListener('pointerdown', (e) => {
  const p = plate.clientToPlate(e.clientX, e.clientY);
  bowing = true;
  canvas.setPointerCapture(e.pointerId);
  plate.bow(bowLevel, p.x, p.y);
});
canvas.addEventListener('pointermove', (e) => {
  if (!bowing) return;
  const p = plate.clientToPlate(e.clientX, e.clientY);
  plate.bow(bowLevel, p.x, p.y);
});
const release = () => {
  bowing = false;
  plate.bow(0);
};
canvas.addEventListener('pointerup', release);
canvas.addEventListener('pointercancel', release);
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !e.repeat && !(e.target instanceof HTMLInputElement && e.target.type !== 'range')) {
    e.preventDefault();
    plate.bow(bowLevel);
  }
  if (e.code === 'KeyK' && !e.repeat) plate.kick(1, 0, 0);
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') plate.bow(0);
});

// ---------------------------------------------------------------- figure strip
const strip = $('strip');
const book: Figure[] = [
  { shape: 'square', m: 1, n: 2, variant: 0 },
  { shape: 'square', m: 1, n: 2, variant: 1 },
  { shape: 'square', m: 1, n: 3, variant: 1 },
  { shape: 'square', m: 2, n: 3, variant: 0 },
  { shape: 'square', m: 1, n: 4, variant: 0 },
  { shape: 'square', m: 2, n: 5, variant: 0 },
  { shape: 'square', m: 3, n: 5, variant: 1 },
  { shape: 'square', m: 4, n: 7, variant: 0 },
  { shape: 'square', m: 3, n: 8, variant: 1 },
  { shape: 'square', m: 6, n: 9, variant: 0 },
  { shape: 'circle', m: 2, n: 2 },
  { shape: 'circle', m: 3, n: 3 },
  { shape: 'circle', m: 2, n: 5 },
  { shape: 'circle', m: 4, n: 4 },
  { shape: 'circle', m: 5, n: 7 },
  { shape: 'sphere', m: 2, n: 4 },
  { shape: 'sphere', m: 3, n: 6 },
  { shape: 'sphere', m: 0, n: 7 },
  { shape: 'sphere', m: 8, n: 8 },
  { shape: 'sphere', m: 6, n: 12 },
];
const stripButtons: { f: Figure; b: HTMLButtonElement }[] = [];
for (const f of book) {
  const b = document.createElement('button');
  b.type = 'button';
  const g = normalizeFigure(f);
  b.title = `${g.shape} m=${g.m} n=${g.n}${g.shape !== 'circle' ? ` v=${g.variant}` : ''}`;
  b.append(plate.renderThumbnail(f, 56));
  const cap = document.createElement('span');
  cap.textContent = `${g.m}, ${g.n}${g.variant ? "'" : ''}`;
  b.append(cap);
  b.addEventListener('click', () => {
    plate.setFigure(f, { ms: Number(msIn.value) });
    syncControls(plate.figure);
  });
  strip.append(b);
  stripButtons.push({ f: g, b });
}
function markStrip(g: Figure) {
  const k = JSON.stringify(normalizeFigure(g));
  for (const s of stripButtons) s.b.setAttribute('aria-current', String(JSON.stringify(s.f) === k));
}
syncControls(plate.figure);

// ---------------------------------------------------------------- readout
let frames = 0;
let t0 = performance.now();
let fps = 0;
function loop(now: number) {
  frames++;
  if (now - t0 > 500) {
    fps = (frames * 1000) / (now - t0);
    frames = 0;
    t0 = now;
    const s = plate.stats;
    readout.textContent =
      `${fps.toFixed(0)} fps · ${s.grains.toLocaleString('en')} grains · ${s.platePx}px plate @${s.dpr}x` +
      (s.gpuMs !== null ? ` · gpu ${s.gpuMs.toFixed(2)} ms` : '') +
      ` · cpu ${s.cpuMs.toFixed(2)} ms` +
      (s.floatPipeline ? '' : ' · fallback');
  }
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);

// ---------------------------------------------------------------- scripting hooks
function measureFps(ms = 3000): Promise<{ fps: number; frames: number; gpuMs: number | null; cpuMs: number; grains: number; dpr: number; platePx: number }> {
  return new Promise((resolve) => {
    let n = 0;
    const start = performance.now();
    const step = (t: number) => {
      n++;
      if (t - start < ms) requestAnimationFrame(step);
      else {
        const s = plate.stats;
        resolve({ fps: (n * 1000) / (t - start), frames: n, gpuMs: s.gpuMs, cpuMs: s.cpuMs, grains: s.grains, dpr: s.dpr, platePx: s.platePx });
      }
    };
    requestAnimationFrame(step);
  });
}

declare global {
  interface Window {
    __plate: Plate;
    __demo: {
      measureFps: typeof measureFps;
      setFigure: (f: Figure, ms?: number) => void;
      book: Figure[];
    };
  }
}
window.__plate = plate;
window.__demo = {
  measureFps,
  setFigure: (f, ms) => {
    plate.setFigure(f, { ms: ms ?? Number(msIn.value) });
    syncControls(plate.figure);
  },
  book,
};
