// Code review repros for save integrity and hide/show handling (fresh Edge profile; never touches a real save).
//   node shots/review-code/repro-save.mjs [case...]
// Cases: pagehide-hidden, two-tabs, bow-hidden, held-uncapped, finale-bow
import { chromium } from 'playwright-core';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const BASE = 'http://127.0.0.1:4100/';
const want = new Set(process.argv.slice(2));
const run = (n) => want.size === 0 || want.has(n);

const browser = await chromium.launch({
  executablePath: EDGE,
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'],
});

async function newPage(ctx, url) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.log(`  [pageerror] ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error') console.log(`  [console.error] ${m.text()}`); });
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForFunction(() => !!window.__nodal, null, { timeout: 15000 });
  await page.waitForTimeout(800);
  return page;
}

// In-page helpers: fake visibility, shift the wall clock.
const HELPERS = () => {
  if (window.__rv) return;
  const realNow = Date.now.bind(Date);
  let shift = 0;
  Date.now = () => realNow() + shift;
  let hidden = false;
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => hidden });
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => (hidden ? 'hidden' : 'visible') });
  window.__rv = {
    hide() { hidden = true; document.dispatchEvent(new Event('visibilitychange')); },
    show() { hidden = false; document.dispatchEvent(new Event('visibilitychange')); },
    advance(ms) { shift += ms; },
    saved() {
      const raw = localStorage.getItem('nodal.save');
      if (!raw) return null;
      const j = JSON.parse(raw);
      return { savedAtMs: j.savedAtMs, time: j.state.time, resonance: j.state.resonance, totalEarned: j.state.totalEarned };
    },
  };
};

const H6 = 6 * 3600 * 1000;

if (run('pagehide-hidden')) {
  console.log('\n== pagehide-hidden: close a background tab after 6 h ==');
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await newPage(ctx, BASE + '?nointro');
  await p.evaluate(HELPERS);
  const r = await p.evaluate(async (H6) => {
    __nodal.grant(1e6);
    await new Promise((r) => setTimeout(r, 300));
    __rv.hide(); // the hide save
    const atHide = __rv.saved();
    const realHide = Date.now();
    __rv.advance(H6); // six hours in the background
    window.dispatchEvent(new Event('pagehide')); // the tab is closed
    const atClose = __rv.saved();
    return { atHide, atClose, wallAtClose: Date.now(), hiddenFor_s: (Date.now() - realHide) / 1000 };
  }, H6);
  console.log('  save at hide :', r.atHide);
  console.log('  save at close:', r.atClose);
  const owed = (r.wallAtClose - r.atHide.savedAtMs) / 1000;
  const counted = (r.wallAtClose - r.atClose.savedAtMs) / 1000;
  console.log(`  time away owed on next load (from hide stamp): ${owed.toFixed(0)} s; actually counted (from close stamp): ${counted.toFixed(0)} s`);
  console.log(`  game time in the two saves: ${r.atHide.time.toFixed(2)} vs ${r.atClose.time.toFixed(2)} (state not advanced, stamp moved ${((r.atClose.savedAtMs - r.atHide.savedAtMs) / 1000).toFixed(0)} s)`);
  console.log(r.atClose.savedAtMs - r.atHide.savedAtMs > 3600e3 ? '  RESULT: BUG — the 6 h in the background are lost' : '  RESULT: ok');
  await ctx.close();
}

if (run('two-tabs')) {
  console.log('\n== two-tabs: a stale background tab overwrites newer progress when closed ==');
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const b = await newPage(ctx, BASE + '?nointro'); // the old tab, opened first
  await b.evaluate(HELPERS);
  await b.evaluate(() => __rv.hide()); // the player switches to a new tab
  const a = await newPage(ctx, BASE); // the new tab loads B's save
  await a.evaluate(HELPERS);
  const aState = await a.evaluate(async () => {
    __nodal.grant(1e12); // an hour of play, say
    __nodal.game.save();
    return __rv.saved();
  });
  console.log('  after playing in tab A:', aState);
  const bWrote = await b.evaluate(() => {
    window.dispatchEvent(new Event('pagehide')); // closing the old tab B
    return { bResonance: __nodal.game.s.resonance, storedResonance: JSON.parse(localStorage.getItem('nodal.save')).state.resonance };
  });
  console.log('  tab B on close        :', bWrote);
  const after = await a.evaluate(() => { const j = JSON.parse(localStorage.getItem('nodal.save')); return { savedAtMs: j.savedAtMs, resonance: j.state.resonance }; });
  console.log('  after closing tab B   :', after);
  console.log(after.resonance < aState.resonance ? '  RESULT: BUG — tab B clobbered tab A\'s progress' : '  RESULT: ok');
  await ctx.close();
}

if (run('bow-hidden')) {
  console.log('\n== bow-hidden: hide the tab while bowing; does the bow sound stop? ==');
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await newPage(ctx, BASE + '?nosave&jump=start');
  await p.evaluate(HELPERS);
  await p.mouse.click(5, 5); // unlock audio
  await p.waitForTimeout(400);
  await p.evaluate(() => {
    const a = __nodal.game.audio;
    window.__bowLog = [];
    const orig = a.bow.bind(a);
    a.bow = (x) => { window.__bowLog.push(+x.toFixed(2)); orig(x); };
  });
  await p.keyboard.down('Space');
  await p.waitForTimeout(500);
  const before = await p.evaluate(() => ({ calls: __bowLog.length, last: __bowLog.at(-1), active: __nodal.game.audio.debug.stats().bowActive }));
  await p.evaluate(() => { window.__bowLog.length = 0; __rv.hide(); });
  await p.waitForTimeout(9000); // > the engine's 7 s idle teardown
  const after = await p.evaluate(() => ({ callsWhileHidden: __bowLog.length, lastCall: __bowLog.at(-1) ?? null, bowActive: __nodal.game.audio.debug.stats().bowActive, ctx: __nodal.game.audio.debug.context?.state }));
  console.log('  while bowing:', before);
  console.log('  9 s after hide:', after);
  console.log(after.callsWhileHidden === 0 && after.bowActive ? '  RESULT: BUG — bow pressure never released to the audio engine while hidden (bow noise keeps sounding)' : '  RESULT: ok');
  await p.keyboard.up('Space');
  await ctx.close();
}

if (run('held-uncapped')) {
  console.log('\n== held-uncapped: time away while a ceremony is still active is applied at full rate, uncapped ==');
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await newPage(ctx, BASE + '?nosave&jump=firstRingOut');
  await p.evaluate(HELPERS);
  const r = await p.evaluate(async () => {
    const g = __nodal.game, G = __nodal.G;
    if (!G.prestigeView(g.s).canRingOut) __nodal.grant(1e13);
    g.startCeremony('ringOut', { overtones: 1 });
    g.act(G.ringOut);
    await new Promise((r) => setTimeout(r, 500));
    const t0 = g.s.time;
    __rv.hide();
    __rv.advance(10 * 3600 * 1000); // a frozen/discarded background tab: timers did not run
    __rv.show(); // back before the safety timer fired
    const stillCeremony = !!g.ui.ceremony;
    g.endCeremony();
    await new Promise((r) => setTimeout(r, 400));
    return { stillCeremony, gameSecondsApplied: g.s.time - t0, offlineCap: 8 * 3600, eff: G.offlineSecondsSince ? 'n/a' : '' };
  });
  console.log('  ', r);
  console.log(r.gameSecondsApplied > 8 * 3600 ? '  RESULT: BUG — 10 h applied in full, past the 8 h cap and the offline efficiency' : '  RESULT: ok (capped)');
  await ctx.close();
}

if (run('finale-bow')) {
  console.log('\n== finale-bow: can the player bow the plate during the finale (the plate is left open for it)? ==');
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const p = await newPage(ctx, BASE + '?nosave&jump=ending');
  const r = await p.evaluate(async () => {
    const g = __nodal.game, G = __nodal.G;
    const ready = G.endingView(g.s).ready;
    g.startCeremony('finale', {});
    const res = g.act(G.playFirstSound);
    await new Promise((r) => setTimeout(r, 1500));
    const amp0 = g.s.bow.amp;
    __nodal.bow(true);
    await new Promise((r) => setTimeout(r, 1500));
    const amp1 = g.s.bow.amp, pressure = g.s.bow.pressure;
    __nodal.bow(false);
    return { ready, ok: res.ok, ceremony: g.ui.ceremony?.kind ?? null, ampBefore: amp0, ampWhileBowing: amp1, pressure };
  });
  console.log('  ', r);
  console.log(r.ceremony === 'finale' && r.pressure === 0 && r.ampWhileBowing <= r.ampBefore + 0.01 ? '  RESULT: BUG — bowing during the finale does nothing (pressure never reaches the engine, amplitude frozen)' : '  RESULT: ok');
  await ctx.close();
}

await browser.close();
