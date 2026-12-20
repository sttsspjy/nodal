// Stage-move hitch check: loads a save near a stage change, clicks through to the next stage and
// reports long frames (with what ran in them, from a CPU profile) for the 6 s after the click.
//   node tools/perf-move.mjs earth|space [w] [h]     (BASE=http://127.0.0.1:4612/ for another server)
import { chromium } from 'playwright-core';

const which = process.argv[2] || 'earth';
const w = +process.argv[3] || 1440;
const h = +process.argv[4] || 900;
const BASE = process.env.BASE || 'http://127.0.0.1:4611/';
const url = which === 'space' ? `${BASE}?min=95&nointro&grant=1e45` : `${BASE}?min=58&nointro&grant=2e17`;
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: w, height: h } });
page.on('console', (m) => { if (m.type() === 'error') console.log('[console.error]', m.text()); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(url);
await page.waitForTimeout(1500);
// A key press starts the sound (as the player's first tap would), then idle time to prepare.
await page.keyboard.press('Shift');
if (which === 'space') {
  // Stage 2's goal, met: its last instrument owned.
  await page.evaluate(() => { const n = window.__nodal; const s = n.game.s; const r = n.G.REST[2]; s.voices[r.voice].revealed = true; s.voices[r.voice].owned = 1; if (r.capture) s.captures[r.capture] = 1; });
}
await page.waitForTimeout(which === 'space' ? 16000 : 9000);
const cdp = await page.context().newCDPSession(page);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
await page.evaluate(() => {
  window.__frames = [];
  let last = performance.now();
  const f = (now) => { window.__frames.push([last, now - last]); last = now; requestAnimationFrame(f); };
  requestAnimationFrame(f);
});
const sel = which === 'space' ? 'button.gc.bonus.ready, button.gc.ready' : 'button.gc.bonus.ready';
await page.click(sel);
await page.waitForTimeout(700);
await cdp.send('Profiler.start');
const t0 = await page.evaluate(() => performance.now());
await page.click('button.btn.wide');
await page.waitForTimeout(6000);
const { profile } = await cdp.send('Profiler.stop');
const frames = await page.evaluate((t0) => window.__frames.filter(([s]) => s > t0 - 20).map(([s, d]) => [Math.round(s - t0), Math.round(d)]), t0);
const long = frames.filter(([, d]) => d > 20);
console.log('frames', frames.length, 'long (>20ms):', JSON.stringify(long));
// Self time by function inside long frames.
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
const start = profile.startTime; // µs
let t = start;
const self = new Map();
const perfOrigin = await page.evaluate(() => performance.timeOrigin);
for (let i = 0; i < profile.samples.length; i++) {
  t += profile.timeDeltas[i];
  const n = byId.get(profile.samples[i]);
  if (!n) continue;
  const name = `${n.callFrame.functionName || '(anon)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`;
  if (name.startsWith('(idle)') || name.startsWith('(program)') || name.startsWith('(garbage')) {
    if (!name.startsWith('(garbage')) continue;
  }
  self.set(name, (self.get(name) ?? 0) + profile.timeDeltas[i] / 1000);
}
const top = [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 12);
console.log('-- whole 6 s, self time:');
for (const [k, v] of top) console.log(v.toFixed(1).padStart(7), 'ms', k);
// Per long frame: the samples inside it (profile time is about performance.now() - t0).
for (const [s, d] of long) {
  const per = new Map();
  let tt = start;
  for (let i = 0; i < profile.samples.length; i++) {
    tt += profile.timeDeltas[i];
    const ms = (tt - start) / 1000;
    if (ms < s - 2 || ms > s + d + 2) continue;
    const n = byId.get(profile.samples[i]);
    if (!n) continue;
    // Name the frame by its own function and its caller chain (3 up).
    let chain = [];
    let cur = n;
    const parent = (id) => profile.nodes.find((x) => x.children?.includes(id));
    for (let k = 0; k < 4 && cur; k++) {
      chain.push(`${cur.callFrame.functionName || '(anon)'}:${cur.callFrame.url.split('/').pop().split('?')[0]}:${cur.callFrame.lineNumber + 1}`);
      cur = parent(cur.id);
    }
    const key = chain.join(' < ');
    if (key.startsWith('(idle)') || key.startsWith('(program)')) continue;
    per.set(key, (per.get(key) ?? 0) + profile.timeDeltas[i] / 1000);
  }
  console.log(`-- frame at ${s} ms, ${d} ms:`);
  for (const [k, v] of [...per.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)) console.log(v.toFixed(1).padStart(7), 'ms', k);
}
void perfOrigin;
await browser.close();
