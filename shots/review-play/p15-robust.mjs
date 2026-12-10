import { launch, st, shot, text } from './lib.mjs';
import { tab, S } from './bot.mjs';
const { browser, ctx, page, errors } = await launch();
// 1. rapid clicking
await page.goto(`http://127.0.0.1:4100/?jump=tuning&grant=5000`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
const before = await S(page, () => ({ r: window.__nodal.game.s.resonance, f: window.__nodal.game.s.voices.fork.owned }));
const btn = page.locator('button.voice-btn').first();
const bb = await btn.boundingBox();
for (let i = 0; i < 50; i++) await page.mouse.click(bb.x + 150, bb.y + 25, { delay: 0 });
await page.waitForTimeout(500);
const after = await S(page, () => ({ r: window.__nodal.game.s.resonance, f: window.__nodal.game.s.voices.fork.owned, neg: window.__nodal.game.s.resonance < 0 }));
console.log('rapid 50 clicks', JSON.stringify(before), '->', JSON.stringify(after));
await shot(page, '18-rapid-clicks');
// mode button spam
const mb = await page.locator('button.mode-btn').boundingBox();
for (let i = 0; i < 20; i++) await page.mouse.click(mb.x + 50, mb.y + 20, { delay: 0 });
console.log('after mode spam', JSON.stringify(await st(page)));
// 2. ring-out double-click + tab switching mid-ceremony
await page.goto(`http://127.0.0.1:4100/?jump=firstRingOut&grant=2e11`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
console.log('pv', await S(page, () => JSON.stringify((({ ringOutGain, canRingOut }) => ({ ringOutGain, canRingOut }))(window.__nodal.G.prestigeView(window.__nodal.game.s)))));
await tab(page, 'Voices');
await page.locator('.ring-out button.btn-bronze').click(); await page.waitForTimeout(500);
const otBefore = await S(page, () => window.__nodal.game.s.overtones);
await page.locator('[role=dialog] button.btn-bronze-fill').dblclick();
await page.waitForTimeout(600);
console.log('after dblclick confirm: ceremony', await S(page, () => window.__nodal.game.ui.ceremony?.kind), 'ot', otBefore, '->', await S(page, () => window.__nodal.game.s.overtones));
// switch tabs mid-ceremony
for (const t of ['Overtones', 'Tuning', 'Figures', 'Voices']) { const ok = await page.getByRole('tab', { name: new RegExp('^' + t) }).click({ timeout: 1500 }).then(() => true).catch((e) => 'blocked: ' + e.message.split('\n')[0]); console.log('tab click mid-ceremony', t, ok, 'tab now', await S(page, () => window.__nodal.game.ui.tab)); }
await shot(page, '18-tabs-mid-ceremony');
// Settings mid-ceremony
const sOk = await page.locator('button.settings-btn').click({ timeout: 1500 }).then(() => true).catch(() => false);
console.log('settings click mid-ceremony', sOk, await S(page, () => window.__nodal.game.ui.settingsOpen));
// buy click mid-ceremony
const buyOk = await page.locator('button.voice-btn').first().click({ timeout: 1500 }).then(() => true).catch(() => false);
console.log('buy click mid-ceremony', buyOk, JSON.stringify(await st(page)));
for (let i = 0; i < 40; i++) { if (!(await S(page, () => window.__nodal.game.ui.ceremony))) break; await page.waitForTimeout(500); }
await page.waitForTimeout(500);
await shot(page, '18-after-ceremony-with-midclicks');
console.log('after ceremony', JSON.stringify(await st(page)), 'settingsOpen', await S(page, () => window.__nodal.game.ui.settingsOpen));
// 3. visibility hidden mid-ceremony
await page.goto(`http://127.0.0.1:4100/?jump=firstRingOut&grant=2e11`, { waitUntil: 'load' });
await page.waitForTimeout(1200);
await page.locator('.ring-out button.btn-bronze').click(); await page.waitForTimeout(400);
await page.locator('[role=dialog] button.btn-bronze-fill').click();
await page.waitForTimeout(1500);
await S(page, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
await page.waitForTimeout(6000);
await S(page, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
await page.waitForTimeout(500);
console.log('after hide/show mid-ceremony', JSON.stringify(await st(page)));
for (let i = 0; i < 40; i++) { if (!(await S(page, () => window.__nodal.game.ui.ceremony))) break; await page.waitForTimeout(500); }
await page.waitForTimeout(600);
await shot(page, '18-after-hidden-ceremony');
console.log('after ceremony (hidden)', JSON.stringify(await st(page)));
// 4. resize
await page.goto(`http://127.0.0.1:4100/?jump=movement2&tab=stations`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
for (const [w, h] of [[1024, 700], [800, 900], [1920, 1080], [600, 900], [390, 844], [1440, 900]]) {
  await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(900);
  await shot(page, `18-resize-${w}x${h}`);
  const mk = await S(page, () => { const e = document.querySelector('.mk'); const r = e?.getBoundingClientRect(); const p = window.__nodal.game.plate?.plateRect?.(); return { mk: r ? [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)] : null, plate: p ? [Math.round(p.left), Math.round(p.top), Math.round(p.size)] : null, sw: document.documentElement.scrollWidth }; });
  console.log('resize', w, h, JSON.stringify(mk));
}
console.log(errors);
await browser.close();
