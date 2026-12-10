// Movement II to the Rest: real UI clicks; debug speed to fast-forward the waiting.
import { launch, st, shot, text } from './lib.mjs';
import { tab, S, buyStuff } from './bot.mjs';
const { browser, page, errors } = await launch();
await page.goto(`http://127.0.0.1:4100/?jump=movement2`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
await S(page, () => { window.__ev = []; window.__nodal.game.on((e) => { if (['stationCapture','voiceRevealed','stationsAdded','restReady','prestige','movementChanged','featureUnlocked','upgradeBought'].includes(e.type)) window.__ev.push({ type: e.type, t: Math.round(e.t), id: e.id, phen: e.phenomenon, first: e.firstTime, detail: e.detail, count: e.count, kind: e.kind, ot: e.overtones, feature: e.feature }); }); });
await S(page, () => window.__nodal.speed(60));
const t0 = Date.now();
let ringOuts = 0;
let shotCap = 0;
while (Date.now() - t0 < 240000) {
  await page.waitForTimeout(400);
  const p = await S(page, () => { const { game, G } = window.__nodal; const pv = G.prestigeView(game.s); return { canRest: pv.canRest, gain: pv.ringOutGain, can: pv.canRingOut, cer: game.ui.ceremony?.kind, sheet: game.ui.sheet, t: game.s.time, rec: game.s.recordings, ot: game.s.overtones, caps: game.s.captures, earned: game.s.overtonesEarned }; });
  if (p.cer || p.sheet) continue;
  if (p.canRest) break;
  // ring out through UI when it is worth a quarter of the earned total
  if (p.can && p.gain >= Math.max(10, 0.3 * p.earned)) {
    await tab(page, 'Voices');
    const entry = page.locator('.ring-out button.btn-bronze');
    if (await entry.count()) {
      await entry.first().click(); await page.waitForTimeout(400);
      await page.locator('[role=dialog] button.btn-bronze-fill').click();
      ringOuts++;
      for (let i = 0; i < 40; i++) { await page.waitForTimeout(400); if (!(await S(page, () => window.__nodal.game.ui.ceremony))) break; }
      // buy upgrades via the UI
      for (let k = 0; k < 6; k++) {
        const id = await S(page, () => { const { game, G } = window.__nodal; const u = G.upgradesView(game.s).filter(u => u.status === 'available' && u.affordable).sort((a, b) => a.cost - b.cost)[0]; return u?.id; });
        if (!id) break;
        await tab(page, 'Overtones');
        await page.locator(`button.pick[data-pick="${id}"]`).click(); await page.waitForTimeout(100);
        const b = page.locator('.inspector button.buy'); if (!(await b.count())) break; await b.click(); await page.waitForTimeout(150);
      }
      await tab(page, 'Stations');
      console.log('ringOut', ringOuts, JSON.stringify(await st(page)));
    }
  }
  await buyStuff(page, 8); await tab(page, 'Stations');
  const caps = await S(page, () => window.__ev.filter(e => e.type === 'stationCapture' && e.first).length);
  if (caps > shotCap) { shotCap = caps; await shot(page, `13-m2-capture-${caps}`); }
}
await S(page, () => window.__nodal.speed(1));
console.log('state', JSON.stringify(await st(page)));
console.log('events', JSON.stringify(await S(page, () => window.__ev)));
await tab(page, 'Voices'); await page.waitForTimeout(400);
await shot(page, '13-m2-rest-ready');
const restBtn = page.locator('button.rest-btn');
console.log('rest button', await restBtn.count());
if (await restBtn.count()) {
  await restBtn.click(); await page.waitForTimeout(700);
  await shot(page, '13-m2-rest-sheet');
  console.log('sheet:', await S(page, () => document.querySelector('[role=dialog]')?.innerText));
  await page.locator('[role=dialog] button.btn-lamp').click();
  const c0 = Date.now();
  for (const at of [1000, 3000, 6000, 9000, 12000, 15000, 19000]) { await page.waitForTimeout(Math.max(0, at - (Date.now() - c0))); await shot(page, `13-rest23-${at}`); const s = await st(page); console.log(at, s.cer, s.mov, s.res); }
  for (let i = 0; i < 40; i++) { if (!(await S(page, () => window.__nodal.game.ui.ceremony))) break; await page.waitForTimeout(500); }
  console.log('ceremony ms', Date.now() - c0);
  await page.waitForTimeout(800);
  await shot(page, '13-m3-start');
  console.log('after rest', JSON.stringify(await st(page)));
  console.log((await text(page)).slice(0, 1500));
}
console.log(errors);
await browser.close();
