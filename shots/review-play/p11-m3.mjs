import { launch, st, shot, text } from './lib.mjs';
import { tab, S } from './bot.mjs';
const { browser, page, errors } = await launch();
await page.goto(`http://127.0.0.1:4100/?jump=movement3`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
console.log(JSON.stringify(await st(page)));
await shot(page, '14-m3-voices');
console.log((await S(page, () => document.querySelector('.voices-panel')?.innerText ?? '')).slice(0, 1200));
await tab(page, 'Depth'); await page.waitForTimeout(500);
await shot(page, '14-m3-depth');
console.log('DEPTH:', (await S(page, () => document.querySelector('#panel, [role=tabpanel]')?.innerText ?? document.body.innerText)).slice(0, 2000));
// wait for descend availability at speed 20
await S(page, () => window.__nodal.speed(20));
for (let i = 0; i < 120; i++) { await page.waitForTimeout(300); if (await S(page, () => window.__nodal.G.depthView(window.__nodal.game.s).canDescend)) break; }
await S(page, () => window.__nodal.speed(1));
const dv = await S(page, () => { const d = window.__nodal.G.depthView(window.__nodal.game.s); return { depth: d.depth, reach: d.reachable, can: d.canDescend, t: window.__nodal.game.s.time }; });
console.log('depthView', JSON.stringify(dv));
await shot(page, '14-m3-depth-ready');
const btn = page.locator('button.btn-bronze');
console.log('descend buttons', await btn.count(), await btn.allTextContents());
await btn.first().click(); await page.waitForTimeout(700);
await shot(page, '14-m3-descend-sheet');
console.log('sheet:', await S(page, () => document.querySelector('[role=dialog]')?.innerText));
await page.locator('[role=dialog] button.btn-bronze-fill').click();
const c0 = Date.now();
for (const at of [800, 2500, 5000, 8000, 11000, 14000]) { await page.waitForTimeout(Math.max(0, at - (Date.now() - c0))); await shot(page, `14-desc-cer-${at}`); const s = await st(page); console.log(at, s.cer, 'depth', s.depth, s.res); }
for (let i = 0; i < 40; i++) { if (!(await S(page, () => window.__nodal.game.ui.ceremony))) break; await page.waitForTimeout(500); }
console.log('descend ceremony ms', Date.now() - c0);
await page.waitForTimeout(600);
await shot(page, '14-m3-after-descend');
console.log('after', JSON.stringify(await st(page)));
console.log('DEPTH after:', (await S(page, () => document.querySelector('#panel, [role=tabpanel]')?.innerText ?? '')).slice(0, 1500));
console.log(errors);
await browser.close();
