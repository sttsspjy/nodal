import { launch, st, shot, text, controls } from './lib.mjs';
import { bow, tab, S } from './bot.mjs';
import fs from 'node:fs';
const { browser, page, errors } = await launch();
await page.goto(`http://127.0.0.1:4100/?jump=movement2`, { waitUntil: 'load' });
await page.waitForTimeout(1800);
await tab(page, 'Stations');
await page.waitForTimeout(500);
const sv = () => S(page, () => { const { game, G } = window.__nodal; const v = G.stationsView(game.s); return { rec: v.recordings, cap: v.capacity, stations: v.stations.map(s => ({ x: +s.x.toFixed(3), y: +s.y.toFixed(3), q: +s.quality.toFixed(2), t: s.target, p: +s.progress.toFixed(2), eta: Math.round(s.eta) })), mode: game.s.mode, auto: game.s.auto.array }; });
console.log('start', JSON.stringify(await sv()));
// Toggle array off through its switch
const sw = page.locator('.st-array [role=switch], .st-array button, .st-array input');
console.log('array switch count', await sw.count());
if (await sw.count()) { await sw.first().click(); await page.waitForTimeout(400); }
console.log('after switch', JSON.stringify(await sv()));
await shot(page, '11-m2-array-off');
const mk = page.locator('.mk').first();
const b = await mk.boundingBox();
console.log('marker box', JSON.stringify(b));
// drag onto the central nodal line
const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
await page.mouse.move(cx, cy); await page.mouse.down();
const tx = 422, ty = 300;
for (let i = 1; i <= 30; i++) { await page.mouse.move(cx + (tx - cx) * i / 30, cy + (ty - cy) * i / 30); await page.waitForTimeout(16); }
await page.waitForTimeout(200);
await shot(page, '11-m2-drag-on-node');
await page.mouse.up(); await page.waitForTimeout(500);
console.log('on node', JSON.stringify(await sv()));
await shot(page, '11-m2-dropped-on-node');
// drag to the right antinode
const b2 = await mk.boundingBox();
const c2x = b2.x + b2.width / 2, c2y = b2.y + b2.height / 2;
const ax = 422 + 0.4957 * 374, ay = 410;
await page.mouse.move(c2x, c2y); await page.mouse.down();
for (let i = 1; i <= 30; i++) { await page.mouse.move(c2x + (ax - c2x) * i / 30, c2y + (ay - c2y) * i / 30); await page.waitForTimeout(16); }
await page.mouse.up(); await page.waitForTimeout(500);
console.log('on antinode', JSON.stringify(await sv()));
await shot(page, '11-m2-on-antinode');
// Did the drag also bow the plate? (pointer down on the plate layer)
console.log('amp after drags', (await st(page)).amp);
// target menu
const tm = page.locator('button.tm-btn').first();
await tm.click(); await page.waitForTimeout(400);
await shot(page, '11-m2-target-menu');
console.log('menu', await S(page, () => document.querySelector('.tm-menu')?.innerText));
await page.keyboard.press('Escape'); await page.waitForTimeout(200);
// fast-forward to the first capture
await S(page, () => window.__nodal.speed(20));
let capT = null;
await S(page, () => { window.__caps = []; window.__nodal.game.on((e) => { if (e.type === 'stationCapture' || e.type === 'voiceRevealed' || e.type === 'stationsAdded' || e.type === 'modeReached') window.__caps.push({ type: e.type, id: e.id, phen: e.phenomenon, first: e.firstTime, detail: e.detail, mode: e.mode, t: Math.round(e.t) }); }); });
for (let i = 0; i < 60; i++) {
  await page.waitForTimeout(250);
  const c = await S(page, () => window.__caps.filter(e => e.type === 'stationCapture'));
  if (c.length) { capT = c[0]; break; }
}
await S(page, () => window.__nodal.speed(1));
await page.waitForTimeout(150);
await shot(page, '11-m2-first-capture');
console.log('capture', JSON.stringify(capT), JSON.stringify(await sv()));
console.log('caption', await S(page, () => document.querySelector('.caption, [class*=caption]')?.innerText));
await page.waitForTimeout(2500);
await shot(page, '11-m2-first-capture-2s');
await tab(page, 'Voices'); await page.waitForTimeout(400);
await shot(page, '11-m2-voices-after-capture');
await tab(page, 'Stations');
// Find mode: wait until the mode changes (finder on) or click the button
await S(page, () => window.__nodal.speed(20));
for (let i = 0; i < 80; i++) { await page.waitForTimeout(250); const m = await S(page, () => window.__nodal.game.s.mode); if (m >= 1) break; const can = await S(page, () => window.__nodal.G.modeView(window.__nodal.game.s).canBuy); if (can) { await page.locator('button.mode-btn').click().catch(() => {}); } }
await S(page, () => window.__nodal.speed(1));
await page.waitForTimeout(300);
await shot(page, '11-m2-after-mode');
console.log('after mode', JSON.stringify(await sv()));
await page.waitForTimeout(2500);
await shot(page, '11-m2-after-mode-2.5s');
console.log('events', JSON.stringify(await S(page, () => window.__caps)));
console.log('panel', (await S(page, () => document.querySelector('.st')?.innerText)).slice(0, 800));
console.log(errors);
await browser.close();
