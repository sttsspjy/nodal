// Code review repros for UI state (fresh Edge profile, ?nosave).
//   node shots/review-code/repro-ui.mjs [case...]
// Cases: stations-unseen, stall-time, stale-gain
import { chromium } from 'playwright-core';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const BASE = 'http://127.0.0.1:4100/';
const want = new Set(process.argv.slice(2));
const run = (n) => want.size === 0 || want.has(n);
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'] });

async function open(url) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`  [pageerror] ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') console.log(`  [console.error] ${m.text()}`); });
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__nodal, null, { timeout: 15000 });
  await page.waitForTimeout(1000);
  return { ctx, page };
}

if (run('stations-unseen')) {
  console.log('\n== stations-unseen: a new phenomenon on the open Stations tab should be marked seen after 2 s ==');
  const { ctx, page } = await open(BASE + '?nosave&jump=movement2&tab=stations');
  const r = await page.evaluate(async () => {
    const g = __nodal.game;
    g.ui.tab = 'stations';
    await new Promise((r) => setTimeout(r, 300));
    g.s.unseen.push('phenomenon:impulse');
    g.bump();
    await new Promise((r) => setTimeout(r, 4000));
    return { tab: g.ui.tab, stillUnseenAfter4s: g.s.unseen.includes('phenomenon:impulse') };
  });
  console.log('  ', r);
  console.log(r.stillUnseenAfter4s ? '  RESULT: BUG — the 2 s "seen" timer is reset every frame and never fires' : '  RESULT: ok');
  await ctx.close();
}

if (run('stall-time')) {
  console.log('\n== stall-time: a 3 s stall while visible (system sleep, long task) — how much game time is credited? ==');
  const { ctx, page } = await open(BASE + '?nosave&jump=start');
  const r = await page.evaluate(async () => {
    const g = __nodal.game;
    const t0 = g.s.time;
    const w0 = performance.now();
    const end = performance.now() + 3000;
    while (performance.now() < end) { /* block the main thread */ }
    await new Promise((r) => setTimeout(r, 200));
    return { wallSeconds: (performance.now() - w0) / 1000, gameSeconds: g.s.time - t0 };
  });
  console.log('  ', r);
  console.log(r.gameSeconds < r.wallSeconds - 1 ? '  RESULT: BUG — time lost while visible (dt clamped to 0.25 s, not routed to catch-up)' : '  RESULT: ok');
  await ctx.close();
}

if (run('stale-gain')) {
  console.log('\n== stale-gain: the ring-out sheet is left open while the run keeps earning; what does the ceremony show? ==');
  const { ctx, page } = await open(BASE + '?nosave&jump=firstRingOut');
  const r = await page.evaluate(async () => {
    const g = __nodal.game, G = __nodal.G;
    if (!G.prestigeView(g.s).canRingOut) __nodal.grant(2e10);
    g.openSheet('ringOut');
    await new Promise((r) => setTimeout(r, 600));
    const atOpen = G.prestigeView(g.s).ringOutGain;
    __nodal.grant(1e16); // the run keeps earning while the sheet is read
    g.bump();
    await new Promise((r) => setTimeout(r, 300));
    const atConfirm = G.prestigeView(g.s).ringOutGain;
    const before = g.s.overtones;
    const btn = [...document.querySelectorAll('.sheet button')].find((b) => /ring out/i.test(b.textContent ?? ''));
    btn?.click();
    await new Promise((r) => setTimeout(r, 50));
    return { atOpen, atConfirm, ceremonyShows: g.ui.ceremony?.data?.overtones, granted: g.s.overtones - before };
  });
  console.log('  ', r);
  console.log(r.ceremonyShows !== r.granted ? '  RESULT: BUG — the ceremony shows/announces the sheet-time gain, not what was granted' : '  RESULT: ok');
  await ctx.close();
}

await browser.close();
