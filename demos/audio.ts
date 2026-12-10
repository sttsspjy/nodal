// The hum bench: an interactive demo of src/audio. Served by vite at /demos/audio.html.
import { createAudio, CUE_KINDS, DEFAULT_RATE, HOME_ROOT, type AudioEngine, type CueKind, type VoiceId, type VoiceSetting } from '../src/audio';

const NAMES: Record<VoiceId, string> = {
  fork: 'Tuning fork', glass: 'Wine glass', string: 'Monochord', bowl: 'Singing bowl', pipe: 'Organ pipe', bell: 'Bronze bell',
  choir: 'Choir', nave: 'Cathedral nave', whale: 'Whale song', storm: 'Thunderhead', earth: "The Earth's hum",
  sun: 'The Sun', pulsar: 'Pulsar', perseus: 'Perseus B-flat', first: 'The first sound',
};
const MOVEMENTS: [string, VoiceId[]][] = [
  ['I. Workshop', ['fork', 'glass', 'string', 'bowl', 'pipe', 'bell']],
  ['II. Earth', ['choir', 'nave', 'whale', 'storm', 'earth']],
  ['III. Sky', ['sun', 'pulsar', 'perseus', 'first']],
];
const RATIOS: [string, number][] = [
  ['1/1', 1], ['9/8', 9 / 8], ['6/5', 6 / 5], ['5/4', 5 / 4], ['4/3', 4 / 3], ['3/2', 3 / 2],
  ['8/5', 8 / 5], ['5/3', 5 / 3], ['7/4', 7 / 4], ['15/8', 15 / 8], ['2/1', 2],
];
const CUE_NAMES: Record<CueKind, string> = {
  buy: 'Buy', mode: 'New mode', unlock: 'Unlock', chord: 'Chord found', prestige: 'Let it ring out', deny: 'Not enough', finale: 'Finale',
};

interface VState { on: boolean; level: number; ratio: number }
const state = new Map<VoiceId, VState>();
for (const [, ids] of MOVEMENTS) for (const id of ids) state.set(id, { on: false, level: 0.7, ratio: 1 });
let rootOct = 0;

const engine: AudioEngine = createAudio({ volume: 0.7 });
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

function settings(): VoiceSetting[] {
  const out: VoiceSetting[] = [];
  for (const [id, s] of state) if (s.on) out.push({ id, ratio: s.ratio, level: s.level });
  return out;
}
const push = () => engine.setVoices(settings());

// ---- unlock on the first gesture -------------------------------------------
let unlocked = false;
async function unlock() {
  if (unlocked) return;
  unlocked = true;
  await engine.unlock();
  attachAnalyser();
}
window.addEventListener('pointerdown', () => void unlock(), { capture: true });
window.addEventListener('keydown', () => void unlock(), { capture: true });

// ---- voices ------------------------------------------------------------------
const rows = new Map<VoiceId, HTMLElement>();
function buildVoices() {
  const host = $('voices');
  for (const [title, ids] of MOVEMENTS) {
    const sec = document.createElement('section');
    sec.className = 'movement';
    sec.innerHTML = `<h2>${title}</h2>`;
    for (const id of ids) {
      const s = state.get(id)!;
      const row = document.createElement('div');
      row.className = 'voice';
      const opts = RATIOS.map(([l, r]) => `<option value="${r}">${l}</option>`).join('');
      row.innerHTML = `
        <input type="checkbox" id="on-${id}" aria-label="${NAMES[id]} on" />
        <label class="name" for="on-${id}">${NAMES[id]}</label>
        <select aria-label="${NAMES[id]} ratio">${opts}</select>
        <span class="lvl"><input type="range" min="0" max="1" step="0.01" value="${s.level}" aria-label="${NAMES[id]} level" /><output>${s.level.toFixed(2)}</output></span>
        <button>Strike</button>`;
      const cb = row.querySelector('input[type=checkbox]') as HTMLInputElement;
      const sel = row.querySelector('select') as HTMLSelectElement;
      const rng = row.querySelector('input[type=range]') as HTMLInputElement;
      const out = row.querySelector('output') as HTMLOutputElement;
      const btn = row.querySelector('button') as HTMLButtonElement;
      cb.addEventListener('change', () => { s.on = cb.checked; row.classList.toggle('on', s.on); push(); });
      sel.addEventListener('change', () => { s.ratio = Number(sel.value); push(); });
      rng.addEventListener('input', () => { s.level = Number(rng.value); out.textContent = s.level.toFixed(2); push(); });
      btn.addEventListener('click', () => engine.strike(id, 0.85));
      rows.set(id, row);
      sec.appendChild(row);
    }
    host.appendChild(sec);
  }
}

function syncRows() {
  for (const [id, row] of rows) {
    const s = state.get(id)!;
    (row.querySelector('input[type=checkbox]') as HTMLInputElement).checked = s.on;
    (row.querySelector('select') as HTMLSelectElement).value = String(RATIOS.find(([, r]) => Math.abs(r - s.ratio) < 1e-9)?.[1] ?? 1);
    (row.querySelector('input[type=range]') as HTMLInputElement).value = String(s.level);
    (row.querySelector('output') as HTMLOutputElement).textContent = s.level.toFixed(2);
    row.classList.toggle('on', s.on);
  }
}

// ---- presets -----------------------------------------------------------------
const PRESETS: [string, () => void][] = [
  ['Minute 1', () => set([['fork', 1, 0.6]])],
  ['Workshop chord', () => set([['fork', 1, 0.7], ['glass', 5 / 4, 0.55], ['string', 3 / 2, 0.6], ['bowl', 2, 0.5], ['pipe', 1, 0.55], ['bell', 3 / 2, 0.5]])],
  ['Earth chord', () => set([['fork', 1, 0.7], ['string', 3 / 2, 0.6], ['bell', 5 / 4, 0.5], ['choir', 1, 0.7], ['nave', 1, 0.6], ['whale', 3 / 2, 0.6], ['earth', 1, 0.7]])],
  ['All fifteen', () => set(([...state.keys()] as VoiceId[]).map((id, i) => [id, [1, 5 / 4, 3 / 2, 2, 1, 3 / 2, 5 / 4, 1, 3 / 2, 1, 1, 5 / 4, 1, 1, 7 / 4][i], 0.8] as [VoiceId, number, number]))],
  ['Silence', () => set([])],
];
function set(list: [VoiceId, number, number][]) {
  for (const s of state.values()) s.on = false;
  for (const [id, ratio, level] of list) Object.assign(state.get(id)!, { on: true, ratio, level });
  syncRows();
  push();
}
function buildPresets() {
  const host = $('presets');
  for (const [name, f] of PRESETS) {
    const b = document.createElement('button');
    b.textContent = name;
    b.addEventListener('click', f);
    host.appendChild(b);
  }
}

// ---- fundamental -------------------------------------------------------------
function setRoot(oct: number, glideMs = 600) {
  rootOct = Math.max(-6, Math.min(1, oct));
  const hz = HOME_ROOT * Math.pow(2, rootOct);
  ($('root') as HTMLInputElement).value = String(rootOct);
  $('rootLabel').textContent = `${hz < 10 ? hz.toFixed(2) : hz.toFixed(1)} Hz${rootOct < 0 ? `, ${(-rootOct).toFixed(2)} octaves deep` : ''}`;
  engine.setFundamental(hz, glideMs);
}
$('root').addEventListener('input', (e) => setRoot(Number((e.target as HTMLInputElement).value), 250));
$('octDown').addEventListener('click', () => setRoot(Math.round(rootOct) - 1, 2500));
$('octUp').addEventListener('click', () => setRoot(Math.round(rootOct) + 1, 2500));

// ---- cues --------------------------------------------------------------------
for (const k of CUE_KINDS) {
  const b = document.createElement('button');
  b.textContent = CUE_NAMES[k];
  b.addEventListener('click', () => engine.cue(k));
  $('cues').appendChild(b);
}

// ---- output ------------------------------------------------------------------
$('enabled').addEventListener('change', (e) => engine.setEnabled((e.target as HTMLInputElement).checked));
$('volume').addEventListener('input', (e) => engine.setVolume(Number((e.target as HTMLInputElement).value)));

// ---- the bow plate -------------------------------------------------------------
const plate = $('plate');
let pressure = 0;
let pointerBow = 0;
let keyBow = false;
let keyLevel = 0;
function applyBow(p: number) {
  pressure = p;
  engine.bow(p);
  plate.style.setProperty('--p', p.toFixed(3));
  $('pressure').textContent = `Bow pressure ${p.toFixed(2)}`;
}
function fromPointer(e: PointerEvent): number {
  if (e.pointerType === 'pen' && e.pressure > 0) return e.pressure;
  const r = plate.getBoundingClientRect();
  const y = (e.clientY - r.top) / r.height;
  return Math.max(0.15, Math.min(1, 1.05 - y * 0.9));
}
plate.addEventListener('pointerdown', (e) => {
  plate.setPointerCapture(e.pointerId);
  plate.classList.add('down');
  pointerBow = fromPointer(e);
});
plate.addEventListener('pointermove', (e) => { if (plate.hasPointerCapture(e.pointerId)) pointerBow = fromPointer(e); });
const release = () => { pointerBow = 0; plate.classList.remove('down'); };
plate.addEventListener('pointerup', release);
plate.addEventListener('pointercancel', release);
const typing = (el: Element | null) => !!el && /^(INPUT|SELECT|BUTTON|TEXTAREA)$/.test(el.tagName);
window.addEventListener('keydown', (e) => {
  if (e.code !== 'Space' || typing(document.activeElement)) return;
  e.preventDefault();
  keyBow = true;
});
window.addEventListener('keyup', (e) => { if (e.code === 'Space') keyBow = false; });

const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
function frame() {
  // Space bows with a soft spring-like approach; the pointer sets pressure directly
  keyLevel += ((keyBow ? 0.7 : 0) - keyLevel) * (keyBow ? 0.08 : 0.2);
  if (keyLevel < 0.002) keyLevel = 0;
  const p = Math.max(pointerBow, keyLevel);
  if (Math.abs(p - pressure) > 0.002 || (p === 0 && pressure !== 0)) applyBow(p);
  if (!reduced) {
    const j = pressure * 1.6;
    plate.style.setProperty('--jx', ((Math.random() - 0.5) * j).toFixed(2));
    plate.style.setProperty('--jy', ((Math.random() - 0.5) * j).toFixed(2));
  }
  drawSpectrum();
  requestAnimationFrame(frame);
}

// ---- spectrum + readout ----------------------------------------------------------
let analyser: AnalyserNode | null = null;
let bins: Float32Array<ArrayBuffer> | null = null;
function attachAnalyser() {
  const ctx = engine.debug.context;
  const out = engine.debug.output;
  if (!ctx || !out || analyser) return;
  analyser = ctx.createAnalyser();
  analyser.fftSize = 4096;
  analyser.smoothingTimeConstant = 0.75;
  out.connect(analyser);
  bins = new Float32Array(new ArrayBuffer(analyser.frequencyBinCount * 4));
  const rc = (ctx as unknown as { renderCapacity?: EventTarget & { start(o?: { updateInterval: number }): void } }).renderCapacity;
  if (rc?.start) {
    rc.addEventListener('update', (ev) => { renderLoad = (ev as unknown as { averageLoad: number }).averageLoad; });
    try { rc.start({ updateInterval: 1 }); } catch { /* unsupported */ }
  }
}
let renderLoad: number | null = null;
const canvas = $('spec') as HTMLCanvasElement;
const g = canvas.getContext('2d')!;
function drawSpectrum() {
  const W = canvas.width, H = canvas.height;
  g.clearRect(0, 0, W, H);
  g.strokeStyle = 'rgba(142, 134, 112, 0.25)';
  g.lineWidth = 1;
  const sr = engine.debug.context?.sampleRate ?? DEFAULT_RATE;
  const fx = (f: number) => (Math.log(f / 20) / Math.log(sr / 2 / 20)) * W;
  for (let f = 27.5; f < sr / 2; f *= 2) { g.beginPath(); g.moveTo(fx(f), 0); g.lineTo(fx(f), H); g.stroke(); }
  if (!analyser || !bins) return;
  analyser.getFloatFrequencyData(bins);
  const n = bins.length;
  g.beginPath();
  for (let x = 0; x < W; x++) {
    const f = 20 * Math.pow(sr / 2 / 20, x / W);
    const k = Math.min(n - 1, Math.round((f / (sr / 2)) * n));
    const db = bins[k];
    const y = H - Math.max(0, Math.min(1, (db + 110) / 90)) * H;
    if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.strokeStyle = '#d9caa2';
  g.lineWidth = 1.5;
  g.stroke();
}
function readout() {
  const s = engine.debug.stats();
  const onOff = (b: boolean) => (b ? 'running' : 'released');
  const rows: [string, string][] = [
    ['Context', s.state === 'none' ? 'starts on first click or key' : `${s.state} at ${(s.sampleRate / 1000).toFixed(0)} kHz`],
    ['Latency', s.state === 'none' ? '' : `${(s.baseLatency * 1000).toFixed(1)} ms`],
    ['Voices', `${s.activeVoices} sounding`],
    ['Nodes', `${s.nodes} live, ${s.oneShots} one-shots`],
    ['Bow', onOff(s.bowActive)],
    ['Cathedral', onOff(s.naveActive)],
    ['Depth layer', onOff(s.groundActive)],
    ['Render load', renderLoad === null ? 'not reported here' : `${(renderLoad * 100).toFixed(1)} % of the deadline`],
  ];
  $('readout').innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}
setInterval(readout, 250);

// ---- offline CPU measurement ---------------------------------------------------------
$('bench').addEventListener('click', async () => {
  const out = $('benchOut');
  out.textContent = 'Rendering…';
  const sr = engine.debug.context?.sampleRate ?? DEFAULT_RATE;
  const secs = 4;
  const ctx = new OfflineAudioContext({ numberOfChannels: 2, length: sr * secs, sampleRate: sr });
  const e = createAudio({ context: ctx, manualTick: true, lookahead: 1.3, volume: 1 });
  e.setFundamental(HOME_ROOT * Math.pow(2, rootOct), 0);
  e.setVoices(settings());
  e.bow(pressure);
  e.debug.tick();
  for (let t = 1; t < secs; t++) void ctx.suspend(t).then(() => { e.debug.tick(); void ctx.resume(); });
  const t0 = performance.now();
  await ctx.startRendering();
  const x = secs / ((performance.now() - t0) / 1000);
  out.textContent = `Renders ${x.toFixed(1)}× faster than real time, about ${(100 / x).toFixed(1)} % of one core.`;
});

buildVoices();
buildPresets();
setRoot(0, 0);
readout();
requestAnimationFrame(frame);
