import { chromium } from 'playwright-core';
const url = process.argv[2]; const w = +process.argv[3] || 1440; const h = +process.argv[4] || 900;
const browser = await chromium.launch({ executablePath: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true, args: ['--ignore-gpu-blocklist', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const dpr = Number(process.argv[6] || 1);
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
page.on('console', (m) => { if (m.type() === 'error') console.log('[console.error]', m.text()); });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
const throttle = Number(process.argv[5] || 1);
if (throttle > 1) {
  const c0 = await page.context().newCDPSession(page);
  await c0.send('Emulation.setCPUThrottlingRate', { rate: throttle });
}
await page.goto(url);
await page.waitForTimeout(4000);
const r = await page.evaluate(async () => {
  // Frame times with rAF; also the main-thread work per frame via a long-task observer.
  const times = []; let last = performance.now();
  await new Promise((res) => { const t0 = performance.now(); const f = (now) => { times.push(now - last); last = now; if (now - t0 < 5000) requestAnimationFrame(f); else res(); }; requestAnimationFrame(f); });
  times.shift();
  times.sort((a, b) => a - b);
  const p = (q) => times[Math.min(times.length - 1, Math.floor(q * times.length))];
  const n = window.__nodal?.game?.s; let owned = 0; if (n) for (const k in n.voices) owned += n.voices[k].owned;
  return { frames: times.length, fps: Math.round(times.length / 5), p50: p(0.5).toFixed(2), p95: p(0.95).toFixed(2), p99: p(0.99).toFixed(2), max: times[times.length - 1].toFixed(2), owned: Math.floor(owned) };
});
console.log(JSON.stringify(r));
// CPU time spent in our frame: sample with performance.now around a forced rAF is not possible; use a trace-lite: measure script time.
const cdp = await page.context().newCDPSession(page);
await cdp.send('Performance.enable');
const a = await cdp.send('Performance.getMetrics');
await page.waitForTimeout(3000);
const b = await cdp.send('Performance.getMetrics');
const get = (m, k) => m.metrics.find((x) => x.name === k)?.value ?? 0;
const dur = (get(b, 'Timestamp') - get(a, 'Timestamp'));
console.log(JSON.stringify({ scriptMsPerSec: ((get(b, 'ScriptDuration') - get(a, 'ScriptDuration')) / dur * 1000).toFixed(1), layoutMsPerSec: ((get(b, 'LayoutDuration') - get(a, 'LayoutDuration')) / dur * 1000).toFixed(1), recalcMsPerSec: ((get(b, 'RecalcStyleDuration') - get(a, 'RecalcStyleDuration')) / dur * 1000).toFixed(1), taskMsPerSec: ((get(b, 'TaskDuration') - get(a, 'TaskDuration')) / dur * 1000).toFixed(1) }));
await browser.close();
