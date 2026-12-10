// Mock entry: loads the real design-system files, then draws the plate and the small figures.
// URL params pick a state:  ?tab=voices|tuning|overtones|figures|settings  &sheet=offline|ringout
import '../../src/ui/fonts.ts';
import '../../src/ui/tokens.css';
import './mock.css';
import { drawPlate, drawFigure, lissajousPath, stringModePath, chordWavePath } from './chladni.js';

const q = new URLSearchParams(location.search);
const tab = q.get('tab') ?? 'voices';
const sheet = q.get('sheet');
const root = document.documentElement;
const tok = (n) => getComputedStyle(root).getPropertyValue(n).trim();
const SVG = 'http://www.w3.org/2000/svg';
const el = (name, attrs = {}) => { const e = document.createElementNS(SVG, name); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

function selectTab() {
  document.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== tab; });
  const tabs = [...document.querySelectorAll('.tabs [role=tab]')];
  tabs.forEach((t, i) => {
    const on = t.dataset.tab === tab;
    t.setAttribute('aria-selected', String(on));
    if (on) t.parentElement.style.setProperty('--i', String(i));
  });
  const names = ['voices', 'tuning', 'overtones', 'figures'];
  document.querySelectorAll('.tabbar [role=tab]').forEach((t, i) => t.setAttribute('aria-selected', String(names[i] === tab)));
  if (sheet) { document.querySelector(`[data-sheet="${sheet}"]`).hidden = false; document.getElementById('scrim').hidden = false; }
  if (tab === 'settings') document.querySelector('.score').classList.add('is-settings');
}

function frets() {
  const ratios = [[1, 1], [16, 15], [9, 8], [7, 6], [6, 5], [5, 4], [4, 3], [7, 5], [3, 2], [8, 5], [5, 3], [7, 4], [15, 8], [2, 1]];
  const x = ([a, b]) => Math.log2(a / b) * 100; // percent along one octave
  const scale = document.querySelector('.fret-scale');
  ratios.forEach((r, i) => {
    const s = document.createElement('span');
    s.textContent = `${r[0]}/${r[1]}`;
    s.className = i % 2 ? 'lo' : 'hi';
    s.style.left = x(r) + '%';
    scale.append(s);
  });
  document.querySelectorAll('.fret-row').forEach((row) => {
    const str = row.querySelector('.f-string');
    ratios.forEach((r, i) => {
      const t = document.createElement('i');
      t.className = 'tick' + (i === 0 || i === ratios.length - 1 ? ' is-end' : '');
      t.style.left = x(r) + '%';
      str.append(t);
    });
    const sel = row.dataset.ratio;
    if (sel) {
      const [a, b] = sel.split('/').map(Number);
      const d = document.createElement('i');
      d.className = 'dot';
      d.style.left = x([a, b]) + '%';
      str.append(d);
    }
  });
}

function chordWave() {
  const svg = document.getElementById('chordwave');
  const w = 520, h = 56;
  svg.append(el('path', { class: 'w', d: chordWavePath([4, 5, 6, 7], w, h, 3, 1400) }));
  for (let k = 1; k < 3; k++) svg.append(el('line', { class: 'period', x1: (k * w) / 3, x2: (k * w) / 3, y1: 2, y2: h - 2 }));
}

function ladder() {
  const rungs = [...document.querySelectorAll('.rung')];
  const fan = document.getElementById('fan');
  const H = rungs.length * 41;
  const FW = fan.clientWidth || 52; // 52 desktop, 36 phone
  fan.setAttribute('viewBox', `0 0 ${FW} ${H}`);
  fan.style.height = H + 'px';
  const nMin = 2, nMax = 12, pad = 10;
  const yOf = (n) => pad + (1 - (Math.log2(n) - Math.log2(nMin)) / (Math.log2(nMax) - Math.log2(nMin))) * (H - 2 * pad);
  fan.append(el('line', { class: 'axis', x1: 10, x2: 10, y1: pad - 4, y2: H - pad + 4 }));
  rungs.forEach((li, i) => {
    const n = Number(li.dataset.n);
    const state = li.classList.contains('is-owned') ? 'is-owned' : li.classList.contains('is-affordable') ? 'is-affordable' : '';
    const ty = yOf(n), ry = i * 41 + 20.5;
    fan.append(el('line', { class: 'tk ' + state, x1: 6, x2: 14, y1: ty, y2: ty }));
    fan.append(el('path', { class: 'cn ' + state, d: `M14 ${ty} C ${FW * 0.6} ${ty}, ${FW * 0.65} ${ry}, ${FW} ${ry}` }));
    const m = li.querySelector('.r-mode');
    m.setAttribute('viewBox', '0 0 64 18');
    m.append(el('path', { d: stringModePath(n, 64, 18) }));
  });
}

function book() {
  const seen = [[1, 2, -1], [1, 3, 1], [2, 3, -1], [1, 4, 1], [3, 5, 1]];
  const next = [3, 7, 1];
  const ol = document.getElementById('book');
  const base = tok('--plate-base');
  for (let i = 0; i < 20; i++) {
    const li = document.createElement('li');
    const cap = document.createElement('span'); cap.className = 'cap';
    let fig = null;
    if (i < seen.length) { fig = seen[i]; if (i === seen.length - 1) li.className = 'is-current'; }
    else if (i === seen.length) { fig = next; li.className = 'is-next'; }
    else li.className = 'is-unseen';
    if (fig) {
      const c = document.createElement('canvas');
      li.append(c);
      cap.textContent = i === seen.length ? 'Next' : `(${fig[0]}, ${fig[1]})`;
      li.append(cap);
      ol.append(li);
      drawFigure(c, { m: fig[0], n: fig[1], s: fig[2] }, { fill: base, line: tok('--sand'), weight: 1, pad: 0 });
    } else {
      const e = document.createElement('span'); e.className = 'empty'; li.append(e);
      cap.textContent = String(i + 1); li.append(cap); ol.append(li);
    }
  }
}

function draw() {
  selectTab();
  drawPlate(document.getElementById('plate'), { m: 3, n: 5, s: 1, seed: 5 });
  drawFigure(document.getElementById('nextfig'), { m: 3, n: 7, s: 1 }, { fill: tok('--plate-base'), line: tok('--c-text-muted'), weight: 0.9, pad: 2 });
  const liss = document.getElementById('tab-liss');
  liss.setAttribute('d', lissajousPath(3, 2, 20, Math.PI / 2, 200)); liss.setAttribute('transform', 'translate(2 2)');
  const str = document.getElementById('tab-string');
  str.setAttribute('d', stringModePath(3, 18, 12)); str.setAttribute('transform', 'translate(3 6)');
  frets(); chordWave(); ladder(); book();
}
document.fonts.ready.then(draw);
