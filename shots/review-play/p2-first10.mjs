// First 10 minutes at real speed, acting only through the UI (mouse hold on plate, click buttons).
import { launch, controls, text, st, shot, sleep } from './lib.mjs';
import fs from 'node:fs';
const MIN = Number(process.argv[2] ?? 10);
const { browser, page, errors } = await launch();
await page.goto('http://127.0.0.1:4100/?fresh&nosave', { waitUntil: 'load' });
await page.waitForTimeout(1500);
await page.evaluate(() => {
  window.__log = [];
  const t0 = performance.now();
  window.__nodal.game.on((e) => { if (e.type !== 'voiceBought' || !e.auto) window.__log.push({ rt: Math.round((performance.now() - t0) / 1000), ...e, figure: undefined }); });
});
const log = [];
const t0 = Date.now();
const el = () => Math.round((Date.now() - t0) / 1000);
let lastBuy = 0, maxGap = 0, gapStart = 0;
const seen = new Set();
let lastShot = 0;
async function snap(name) { await shot(page, name); }
while (Date.now() - t0 < MIN * 60000) {
  // bow 3.5 s
  await page.mouse.move(420, 420); await page.mouse.down();
  await page.waitForTimeout(3500);
  await page.mouse.up();
  // buy what we can (mode first, then cheapest voice), up to 6 purchases
  for (let k = 0; k < 6; k++) {
    const pick = await page.evaluate(() => {
      const { game, G } = window.__nodal; const s = game.s;
      const mv = G.modeView(s);
      if (mv.unlocked && mv.canBuy) return { kind: 'mode' };
      let best = null;
      for (const v of G.visibleVoices(s)) { if (!v.revealed) continue; const vv = G.voiceView(s, v.id); if (vv.canBuy1 && (!best || vv.cost1 < best.cost)) best = { kind: 'voice', id: v.id, name: G.VOICE_BY_ID?.[v.id]?.name ?? v.name, cost: vv.cost1 }; }
      return best;
    });
    if (!pick) break;
    let ok = false;
    if (pick.kind === 'mode') { const b = await page.$('button.mode-btn'); if (b) { await b.click(); ok = true; } }
    else {
      const btns = await page.$$('button.voice-btn');
      for (const b of btns) { const a = (await b.getAttribute('aria-label')) || ''; if (a.toLowerCase().includes((pick.name || pick.id).toLowerCase())) { await b.click(); ok = true; break; } }
      if (!ok) log.push({ t: el(), note: 'could not find voice button for ' + JSON.stringify(pick) });
    }
    if (ok) { const g = el() - lastBuy; if (g > maxGap) { maxGap = g; gapStart = lastBuy; } lastBuy = el(); }
    await page.waitForTimeout(150);
  }
  const s = await st(page);
  for (const f of s.feats) if (!seen.has('f:' + f)) { seen.add('f:' + f); log.push({ t: el(), feature: f }); await snap(`10min-feature-${f}-${el()}s`); }
  for (const id of Object.keys(s.owned)) if (!seen.has('v:' + id)) { seen.add('v:' + id); log.push({ t: el(), voiceRevealed: id }); }
  if (el() - lastShot >= 90) { lastShot = el(); await snap(`10min-t${el()}`); }
  log.push({ t: el(), ...s });
}
await snap('10min-end');
const evs = await page.evaluate(() => window.__log);
const tabs = await controls(page);
fs.writeFileSync('shots/review-play/p2-log.json', JSON.stringify({ maxGap, gapStart, log, evs, tabs, errors, text: await text(page) }, null, 1));
console.log('maxGap', maxGap, 'from', gapStart);
console.log(JSON.stringify(log.slice(-1)));
console.log(evs.map(e => `${e.rt}s ${e.type} ${e.id ?? e.feature ?? e.mode ?? e.ratio ?? ''}`).join('\n'));
await browser.close();
