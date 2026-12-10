// Movement III at real speed: how long between descents, how much does a descent set you back?
import { launch, st, shot } from './lib.mjs';
import { S, tab } from './bot.mjs';
const { browser, page, errors } = await launch();
await page.goto(`http://127.0.0.1:4100/?jump=movement3`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
await tab(page, 'Depth');
const t0 = Date.now();
const rt = () => ((Date.now() - t0) / 1000).toFixed(1);
for (let d = 0; d < 6 && Date.now() - t0 < 170000; d++) {
  // wait until a descent of >= 2 octaves (or any after 40 s)
  const w0 = Date.now();
  while (Date.now() - t0 < 170000) {
    const v = await S(page, () => { const d = window.__nodal.G.depthView(window.__nodal.game.s); return { depth: d.depth, reach: d.reachable, can: d.canDescend, cer: !!window.__nodal.game.ui.ceremony }; });
    if (!v.cer && v.can && (v.reach - v.depth >= 2 || Date.now() - w0 > 40000)) break;
    await page.waitForTimeout(250);
  }
  const before = await S(page, () => { const s = window.__nodal.game.s; const d = window.__nodal.G.depthView(s); return { depth: d.depth, reach: d.reachable, run: window.__nodal.G.format(s.runEarned), t: s.time }; });
  console.log(`[${rt()}s] ready: depth ${before.depth} -> ${before.reach} (waited ${((Date.now() - w0) / 1000).toFixed(1)}s), run ${before.run}`);
  await page.locator('.depth-panel button.btn-bronze, [role=tabpanel] button.btn-bronze').first().click().catch(async () => { await page.locator('button.btn-bronze').first().click(); });
  await page.waitForTimeout(400);
  await page.locator('[role=dialog] button.btn-bronze-fill').click();
  const c0 = Date.now();
  for (let i = 0; i < 60; i++) { if (!(await S(page, () => window.__nodal.game.ui.ceremony))) break; await page.waitForTimeout(250); }
  const cer = ((Date.now() - c0) / 1000).toFixed(1);
  // how long until the new run is back to the old run's level?
  const back0 = Date.now();
  let backIn = null;
  for (let i = 0; i < 120; i++) { const r = await S(page, () => window.__nodal.game.s.runEarned); if (r >= 0.5 * 10 ** Math.floor(Math.log10(1e23 * 2 ** before.reach))) { backIn = ((Date.now() - back0) / 1000).toFixed(1); break; } await page.waitForTimeout(250); }
  console.log(`[${rt()}s] descended to ${before.reach}; ceremony ${cer}s; new run back to half the old threshold in ${backIn}s`);
}
await shot(page, '22-m3-after-dives');
console.log(JSON.stringify(await st(page)));
console.log(errors);
await browser.close();
