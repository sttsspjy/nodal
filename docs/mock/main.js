// Mock entry: loads the real design-system files, then draws the plate and the small figures.
// URL params pick a state:
//   ?movement=1|2|3
//   &tab=voices|tuning|overtones|figures|stations|depth|settings
//   &sheet=offline|ringout
import '../../src/ui/fonts.ts';
import '../../src/ui/tokens.css';
import './mock.css';
import { drawPlate, drawFigure, lissajousPath, stringModePath, chordWavePath, plateField } from './chladni.js';

const q = new URLSearchParams(location.search);
const movement = [1, 2, 3].includes(Number(q.get('movement'))) ? Number(q.get('movement')) : 1;
const tab = q.get('tab') ?? 'voices';
const sheet = q.get('sheet');
const root = document.documentElement;
root.dataset.movement = String(movement);
const tok = (n) => getComputedStyle(root).getPropertyValue(n).trim();
const SVG = 'http://www.w3.org/2000/svg';
const el = (name, attrs = {}) => { const e = document.createElementNS(SVG, name); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };
const $ = (s) => document.querySelector(s);

// Scientific notation exactly as DESIGN 7.1: m.mm × 10ⁿ with a real <sup> and a true minus.
const sci = (m, e) => `${m} × 10<sup>${e < 0 ? '−' + -e : e}</sup>`;
const dur = (s) => { s = Math.round(s); const m = Math.floor(s / 60), r = s % 60; return m ? `${m}m ${r}s` : `${r}s`; };

// ---------------------------------------------------------------------------------------------
// What changes per movement (the rest of the page is the Movement I markup in index.html)
const MOV = {
  1: { tabs: ['voices', 'tuning', 'overtones', 'figures'], badge: 'figures', plate: { m: 3, n: 5, s: 1, seed: 5 } },
  2: {
    title: 'II. The Earth', tempo: 'adagio',
    res: sci('6.512', 15), resLabel: '6.512 times ten to the 15 resonance', rate: '+42.1<span class="sfx">T</span> per second',
    tabs: ['voices', 'stations', 'tuning', 'overtones', 'figures'], badge: null,
    plate: { shape: 'circle', m: 3, n: 2, seed: 9 },
    plateLabel: 'A steel disc. Sand lies on two rings and three diameters. Three listening stations sit on it.',
    cap: { mode: 'Mode (2, 3)', modeSub: 'Figure 7. Everything <span class="num">×244</span>',
      chord: 'Harmonic seventh', ratio: '4 : 5 : 6 : 7', mult: '×2.9',
      next: 'Find mode (1, 4)', cost: sci('8.87', 15), p: 0.62, nextFig: { shape: 'circle', m: 4, n: 1 } },
    voices: [
      ['1/1', 'Choir', 'f', `220 Hz, 18.4<span class="sfx">T</span> per second`, '64', sci('2.41', 15), 'aff'],
      ['3/2', 'Cathedral nave', 'mf', `330 Hz, 9.12<span class="sfx">T</span> per second`, '31', sci('3.66', 15), '', 'in 52s'],
      ['5/4', 'Whale song', 'mp', `275 Hz, 3.40<span class="sfx">T</span> per second`, '9', sci('9.94', 15), '', 'in 1m 40s'],
    ],
    folds: [['I', 'The workshop', 'Six voices, 2,140 owned, 1 % of the hum. Workshop hands keep buying them.']],
    locked: ['III', 'The sky', 'Four voices, from the Sun to the first sound.'],
    ring: ['<span class="num">212</span> overtones are ready', 'Every voice falls silent. Figures, chords, overtones and recordings stay.', 'Let it ring out'],
  },
  3: {
    title: 'III. The sky', tempo: 'grave',
    res: sci('1.207', 36), resLabel: '1.207 times ten to the 36 resonance', rate: `+${sci('3.10', 33)} per second`,
    tabs: ['voices', 'depth', 'tuning', 'overtones', 'figures'], badge: null,
    plate: { shape: 'sphere', m: 3, n: 3, tilt: 0.95, seed: 13 },
    plateLabel: 'A sphere. Sand runs along three great circles through a pole near the top, and three rings of latitude.',
    cap: { mode: 'Mode (3, 3)', modeSub: 'Figure 9. Everything <span class="num">×3,815</span>',
      chord: 'Otonal hexad', ratio: '8 : 10 : 11 : 12 : 14', mult: '×3.6',
      next: 'Find mode (6, 2)', cost: sci('4.41', 36), p: 0.48, nextFig: { shape: 'sphere', m: 2, n: 6 } },
    voices: [
      ['1/1', 'The Sun', 'ff', `4.0 mHz, ${sci('2.10', 33)} per second`, '88', sci('9.40', 35), 'aff'],
      ['11/8', 'Pulsar', 'mf', `1.3 nHz, ${sci('6.92', 32)} per second`, '12', sci('6.02', 36), '', 'in 4m 10s'],
    ],
    folds: [['I', 'The workshop', 'Six voices, 3,904 owned. Workshop hands keep buying them.'],
      ['II', 'The Earth', 'Five voices, 1,377 owned, 4 % of the hum. The field crew keeps buying them.']],
    locked: ['57', 'Perseus B-flat', 'Heard 57 octaves below middle C. You are at 41.'],
    ring: ['<span class="num">+1,840</span> overtones and 2 octaves', 'Every voice falls silent; the fundamental drops two octaves.', 'Descend 2 octaves'],
  },
};
const M = MOV[movement];

function applyMovement() {
  if (movement === 1) return;
  $('.movement h1').textContent = M.title;
  $('.tempo').textContent = M.tempo;
  const res = $('.res'); res.innerHTML = M.res; res.setAttribute('aria-label', M.resLabel);
  $('.rate .num').innerHTML = M.rate;
  $('#plate').setAttribute('aria-label', M.plateLabel);
  const [capMode, capChord] = document.querySelectorAll('.caption > div');
  capMode.innerHTML = `<p class="cap-title">${M.cap.mode}</p><p class="cap-sub">${M.cap.modeSub}</p>`;
  capChord.innerHTML = `<p class="cap-title chord-name">${M.cap.chord}</p><p class="cap-sub"><span class="ratio">${M.cap.ratio}</span>&ensp;Everything <span class="num">${M.cap.mult}</span></p>`;
  const mb = $('.mode-btn');
  mb.style.setProperty('--p', String(M.cap.p));
  mb.setAttribute('aria-label', `${M.cap.next}. You have ${Math.round(M.cap.p * 100)} percent of the cost.`);
  $('.mode-btn-label').textContent = M.cap.next;
  $('.mode-btn-cost').innerHTML = M.cap.cost;
  mb.classList.add('is-stacked'); // scientific costs: label over cost (DESIGN 5.3)

  // Voices: this movement's voices, earlier movements folded into one row each (13.7)
  const group = $('.group');
  group.replaceChildren();
  for (const [ratio, name, dyn, sub, owned, cost, aff, wait] of M.voices) {
    const d = document.createElement('div');
    d.className = 'voice' + (aff ? ' is-affordable' : '');
    d.setAttribute('role', 'listitem');
    d.innerHTML = `<button class="voice-btn"><span class="v-ratio frac">${ratio}</span><span class="v-name">${name}<span class="dyn">${dyn}</span></span>`
      + `<span class="v-sub num">${sub}</span><span class="v-owned num">${owned}</span><span class="v-cost num">${cost}</span>`
      + (wait ? `<span class="v-wait num">${wait}</span>` : '') + '</button>';
    group.append(d);
  }
  const locked = $('.locked');
  for (const [num, name, sub] of M.folds) {
    const f = document.createElement('div');
    f.className = 'locked is-fold';
    f.innerHTML = `<button class="locked-btn"><span class="lk-num">${num}</span><span class="lk-name">${name}</span><span class="lk-sub">${sub}</span></button>`;
    locked.before(f);
  }
  locked.innerHTML = `<div class="locked-btn"><span class="lk-num">${M.locked[0]}</span><span class="lk-name">${M.locked[1]}</span><span class="lk-sub">${M.locked[2]}</span></div>`;
  $('.ring-out .ro-title').innerHTML = M.ring[0];
  $('.ring-out .ro-sub').textContent = M.ring[1];
  $('.ring-out .btn-bronze').textContent = M.ring[2];
  $('.list-head p').textContent = movement === 2 ? '9 of 15 voices heard' : '13 of 15 voices heard';
}

// ---------------------------------------------------------------------------------------------
// Tabs: the set depends on the movement (13.7)
const TAB_LABEL = { voices: 'Voices', stations: 'Stations', depth: 'Depth', tuning: 'Tuning', overtones: 'Overtones', figures: 'Figures' };
const chirp = () => { // a wave whose period lengthens to the right: going down
  let d = '';
  for (let i = 0; i <= 80; i++) { const t = i / 80; const ph = 2 * Math.PI * (3.4 * t - 1.3 * t * t); d += `${i ? 'L' : 'M'}${(2.5 + t * 19).toFixed(2)} ${(12 - 6.5 * Math.sin(ph)).toFixed(2)}`; }
  return d;
};
const TAB_ICON = {
  voices: '<path d="M9 3v8a3 3 0 0 0 6 0V3M12 14v7"/>',
  tuning: '<path id="tab-liss"/>',
  overtones: '<path id="tab-string"/>',
  figures: '<rect x="3.5" y="3.5" width="17" height="17" rx="1"/><path d="M3.5 3.5l17 17M20.5 3.5l-17 17"/><circle cx="12" cy="12" r="4.2"/>',
  stations: '<circle cx="12" cy="12" r="7.5"/><path d="M12 4.5a7.5 7.5 0 0 1 7.1 9.9"/><circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none"/>',
  depth: `<path d="${chirp()}"/>`,
};
function buildTabs() {
  const seg = $('.tabs');
  seg.querySelectorAll('[role=tab]').forEach((b) => b.remove());
  seg.style.setProperty('--n', String(M.tabs.length));
  for (const t of M.tabs) {
    const b = document.createElement('button');
    b.setAttribute('role', 'tab'); b.dataset.tab = t; b.textContent = TAB_LABEL[t];
    if (t === M.badge) b.insertAdjacentHTML('beforeend', '<span class="badge" aria-label="1 new"></span>');
    seg.append(b);
  }
  const bar = $('.tabbar');
  bar.style.setProperty('--n', String(M.tabs.length));
  bar.innerHTML = M.tabs.map((t) => `<button role="tab" data-tab="${t}"><svg viewBox="0 0 24 24" aria-hidden="true">${TAB_ICON[t]}</svg>${TAB_LABEL[t]}</button>`).join('');
}

function selectTab() {
  document.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== tab; });
  [...document.querySelectorAll('.tabs [role=tab]')].forEach((t, i) => {
    const on = t.dataset.tab === tab;
    t.setAttribute('aria-selected', String(on));
    if (on) t.parentElement.style.setProperty('--i', String(i));
  });
  document.querySelectorAll('.tabbar [role=tab]').forEach((t) => t.setAttribute('aria-selected', String(t.dataset.tab === tab)));
  if (sheet) { document.querySelector(`[data-sheet="${sheet}"]`).hidden = false; document.getElementById('scrim').hidden = false; }
  if (tab === 'settings') document.querySelector('.score').classList.add('is-settings');
}

// ---------------------------------------------------------------------------------------------
// Movement II: station markers on the plate, with quality from the same field the plate draws
function stations() {
  const P = MOV[2].plate;
  const F = (x, y) => plateField('circle', P.m, P.n, 0, (x + 1) / 2, (y + 1) / 2);
  const quality = (x, y) => 0.15 + 0.85 * Math.min(1, Math.abs(F(x, y))); // |field| peaks at 1 for this figure
  const polar = (r, deg) => [r * Math.cos((deg * Math.PI) / 180), r * Math.sin((deg * Math.PI) / 180)];
  const word = (qv) => (qv >= 0.85 ? 'hears nearly everything' : qv >= 0.5 ? 'hears well' : qv >= 0.25 ? 'hears a little' : 'on a still line');
  const spots = [0, 60, 120, 180, 240, 300].map((d) => polar(0.484, d)); // the strongest antinodes of (2, 3)
  const S = [
    { at: polar(0.53, -64), target: 'Infrasound', seconds: 1000, progress: 0.19 },
    { at: polar(0.66, 140), target: 'Whale song', seconds: 600, progress: 0.22 },
    { at: polar(0.46, -128), target: 'Evensong', seconds: 60, progress: 0.68, lifted: true },
  ];
  const ring = (p, r) => `<circle class="trk" r="${r}"/><circle class="arc" r="${r}" pathLength="100" stroke-dasharray="${(p * 100).toFixed(1)} 100" transform="rotate(-90)"/><circle class="ctr" r="1.3"/>`;
  const layer = document.getElementById('stations-layer');
  layer.hidden = false;
  const pos = ([x, y]) => `left:${((x + 1) / 2) * 100}%;top:${((y + 1) / 2) * 100}%`;
  if (S.some((s) => s.lifted)) for (const sp of spots) layer.insertAdjacentHTML('beforeend', `<i class="spot" style="${pos(sp)}"></i>`);
  const list = document.getElementById('st-list');
  S.forEach((s, i) => {
    const qv = quality(...s.at), pct = Math.round(qv * 100), good = qv >= 0.5;
    const eta = (1 - s.progress) * (s.seconds / qv);
    const cls = `station ${good ? 'is-good' : 'is-poor'}${s.lifted ? ' is-lifted' : ''}`;
    layer.insertAdjacentHTML('beforeend', `<div class="${cls}" style="${pos(s.at)}" role="button" tabindex="0" aria-label="Station ${i + 1}, hears ${pct} percent">`
      + `<svg viewBox="-22 -22 44 44" aria-hidden="true">${ring(s.progress, 7)}</svg><span class="st-n">${i + 1}</span>`
      + (s.lifted ? `<span class="st-read"><b>${pct} %</b>${word(qv)}</span>` : '') + '</div>');
    list.insertAdjacentHTML('beforeend', `<li class="st-row ${good ? 'is-good' : 'is-poor'}" style="--p:${s.progress}">`
      + `<span class="sr-name">Station ${i + 1}</span>`
      + `<svg class="sr-mk" viewBox="-11 -11 22 22" aria-hidden="true">${ring(s.progress, 7)}</svg>`
      + `<button class="sr-target">${s.target}<svg viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg></button>`
      + `<span class="sr-q">hears <b class="num">${pct} %</b></span>`
      + `<span class="sr-eta num">in ${dur(eta)}</span>`
      + (good ? '' : '<button class="sr-move">Move to the brightest free spot</button>') + '</li>');
  });
}

// ---------------------------------------------------------------------------------------------
// Movement III: the sounding line, 0 to 60 octaves below middle C (13.4)
function sounding() {
  const box = document.getElementById('sounding');
  const PX = 4.6, TOP = 8, depth = 41, reach = 43;
  const y = (d) => TOP + d * PX;
  const add = (html) => box.insertAdjacentHTML('beforeend', html);
  add(`<i class="sd-line" style="top:${y(0)}px;height:${y(60) - y(0)}px"></i>`);
  for (let d = 4; d < 60; d += 4) add(`<i class="sd-tick" style="top:${y(d)}px"></i>`);
  const marks = [
    { d: 0, name: 'middle C', hz: '261.63 Hz', per: '261 cycles a second' },
    { d: 16, name: 'the Sun', hz: '4.0 mHz', per: 'every 4 minutes', voice: true },
    { d: 38, name: 'a pulsar', hz: `${sci('9.5', -10)} Hz`, per: 'every 33 years', voice: true },
    { d: 57, name: 'Perseus', hz: `${sci('1.8', -15)} Hz`, per: 'every 17 million years' },
  ];
  for (const m of marks) {
    const ahead = m.d > depth ? ' is-ahead' : '';
    add(`<i class="sd-mark${ahead}" style="top:${y(m.d)}px"></i><span class="sd-d num${ahead}" style="top:${y(m.d)}px">${m.d}</span>`);
    add(`<p class="sd-row${ahead}" style="top:${y(m.d)}px"><span class="sd-name">${m.voice ? '<i class="vdot"></i>' : ''}${m.name}</span><span class="sd-hz num">${m.hz}</span><span class="sd-per">${m.per}</span></p>`);
  }
  add(`<i class="sd-reach" style="top:${y(depth)}px;height:${(reach - depth) * PX}px"></i><span class="sd-reach-l" style="top:${y(reach) + 2}px">a descent now reaches ${reach}</span>`);
  add(`<i class="sd-you" style="top:${y(depth)}px"></i><span class="sd-you-n num" style="top:${y(depth)}px">${depth}</span>`);
  add(`<i class="sd-end" style="top:${y(60)}px"></i><p class="sd-row sd-first is-ahead" style="top:${y(60) + 16}px"><span class="sd-name">the first sound</span><span class="sd-per">needs Perseus, 1/1 and the harmonic series above it</span></p>`);
}

// ---------------------------------------------------------------------------------------------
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
  applyMovement();
  buildTabs();
  selectTab();
  drawPlate(document.getElementById('plate'), M.plate);
  const nf = document.getElementById('nextfig');
  if (movement === 1) drawFigure(nf, { m: 3, n: 7, s: 1 }, { fill: tok('--plate-base'), line: tok('--c-text-muted'), weight: 0.9, pad: 2 });
  else drawPlate(nf, { ...M.cap.nextFig, seed: 3, density: 1.6, drive: 0 });
  const liss = document.getElementById('tab-liss');
  liss.setAttribute('d', lissajousPath(3, 2, 20, Math.PI / 2, 200)); liss.setAttribute('transform', 'translate(2 2)');
  const str = document.getElementById('tab-string');
  str.setAttribute('d', stringModePath(3, 18, 12)); str.setAttribute('transform', 'translate(3 6)');
  if (movement === 2) stations();
  if (movement === 3) sounding();
  frets(); chordWave(); ladder(); book();
}
document.fonts.ready.then(draw);
