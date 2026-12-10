// Movement I through the UI at ?speed=N: fresh game -> first ring-out -> ... -> Rest (or time limit).
import { launch, st, shot, text, controls } from './lib.mjs';
import { bow, buyStuff, tuneAll, buyUpgrades, ringOutUI, tab, S } from './bot.mjs';
import fs from 'node:fs';
const SPEED = Number(process.argv[2] ?? 20);
const REAL_MIN = Number(process.argv[3] ?? 6);
const START = process.argv[4] ?? 'fresh&nosave';
const { browser, page, errors } = await launch();
await page.goto(`http://127.0.0.1:4100/?${START}&speed=${SPEED}`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
const gt = () => S(page, () => window.__nodal.game.s.time ?? window.__nodal.game.s.t);
const log = [];
const L = async (o) => { const t = Math.round(await gt()); const e = { t, clock: `${Math.floor(t/60)}:${String(t%60).padStart(2,'0')}`, ...o }; log.push(e); console.log(JSON.stringify(e)); };
await S(page, () => { window.__ev = []; window.__nodal.game.on((e) => { if (!(e.type === 'voiceBought' && e.auto)) window.__ev.push({ type: e.type, t: Math.round(e.t), id: e.id, feature: e.feature, mode: e.mode, ratio: e.ratio, kind: e.kind, overtones: e.overtones, name: e.name, movement: e.movement }); }); });
const t0 = Date.now();
let lastTune = '', ringOuts = 0, bestRate = 0, runStart = await gt(), lastFps = 0;
const fpsLog = [];
while (Date.now() - t0 < REAL_MIN * 60000) {
  const s0 = await st(page);
  if (s0.cer || s0.sheet) { await page.waitForTimeout(500); continue; }
  if (s0.mov !== 1) { await L({ note: 'movement changed', mov: s0.mov }); break; }
  await bow(page, 500);
  await buyStuff(page);
  const sig = await S(page, () => { const s = window.__nodal.game.s; return Object.values(s.voices).filter(v => v.owned).length + '|' + s.ratios.length + '|' + s.upgrades.includes('autoTune'); });
  if (sig !== lastTune && !sig.endsWith('true')) { lastTune = sig; await tuneAll(page); await L({ tuned: sig, chord: await S(page, () => window.__nodal.G.chordView(window.__nodal.game.s).label) }); await tab(page, 'Voices'); }
  const pv = await S(page, () => { const { game, G } = window.__nodal; const p = G.prestigeView(game.s); return { gain: p.ringOutGain, canRing: p.canRingOut, canRest: p.canRest, ot: game.s.overtones }; });
  const t = await gt();
  if (pv.canRest) {
    await L({ note: 'REST READY' });
    await tab(page, 'Voices');
    await shot(page, '10-rest-ready');
    const restBtn = page.locator('button.rest-btn');
    if (await restBtn.count()) {
      await restBtn.first().click(); await page.waitForTimeout(800);
      await shot(page, '10-rest-sheet');
      const sheetText = await S(page, () => document.querySelector('[role=dialog]')?.innerText ?? '');
      await L({ restSheet: sheetText });
      await page.locator('[role=dialog] button.btn-lamp, [role=dialog] button.btn-bronze-fill').last().click();
      const c0 = Date.now();
      for (const at of [800, 3000, 6000, 9000, 12000, 16000]) { await page.waitForTimeout(Math.max(0, at - (Date.now() - c0))); await shot(page, `10-rest-cer-${at}`); }
      for (let i = 0; i < 40; i++) { const s = await st(page); if (!s.cer) break; await page.waitForTimeout(500); }
      await shot(page, '10-rest-after');
      await L({ afterRest: await st(page) });
    }
    break;
  }
  if (pv.canRing && pv.gain > 0) {
    const runT = Math.max(1, t - runStart);
    const rate = pv.gain / runT;
    if (rate > bestRate) bestRate = rate;
    const totalOt = pv.ot;
    if ((rate < 0.92 * bestRate && pv.gain >= 2) || pv.gain >= Math.max(3, 3 * (totalOt + 1)) ) {
      ringOuts++;
      const r = await ringOutUI(page, `09-ro${ringOuts}`, ringOuts <= 2);
      await L({ ringOut: ringOuts, gain: pv.gain, runSeconds: Math.round(runT), frames: r?.frames, ceremonyMs: r?.totalMs, after: r?.after });
      if (ringOuts === 1) await L({ sheet: r?.sheetText });
      const bought = await buyUpgrades(page, ['h2', 'arm1', 'h3', 'autoWorkshop', 'h4', 'autoModes', 'h5', 'autoTune', 'sympathetic']);
      await L({ upgrades: bought, ot: (await st(page)).ot });
      if (ringOuts <= 2) await shot(page, `09-ro${ringOuts}-overtones-after-buy`);
      await tab(page, 'Voices');
      bestRate = 0; runStart = await gt(); lastTune = '';
    }
  }
  if (Date.now() - lastFps > 60000) { lastFps = Date.now(); const f = await S(page, () => window.__nodal.fps(1000)); fpsLog.push({ t: Math.round(t), ...f }); }
  if (log.length % 25 === 0) await L({ s: await st(page) });
}
await L({ end: await st(page) });
await shot(page, '09-m1-end');
const ev = await S(page, () => window.__ev);
fs.writeFileSync(`shots/review-play/p7-log-${SPEED}.json`, JSON.stringify({ log, ev, fpsLog, errors }, null, 1));
console.log('fps', JSON.stringify(fpsLog));
console.log('errors', errors);
await browser.close();
