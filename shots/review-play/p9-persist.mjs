import { launch, st, shot, text, controls } from './lib.mjs';
import { bow, buyStuff, S } from './bot.mjs';
const { browser, ctx, page, errors } = await launch();
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:4100' });
await ctx.addInitScript(() => { const off = Number(sessionStorage.getItem('__dateOffset') || 0); if (off) { const real = Date.now.bind(Date); Date.now = () => real() + off; } });
const setOffset = (ms) => page.evaluate((ms) => sessionStorage.setItem('__dateOffset', String(ms)), ms);
await page.goto('http://127.0.0.1:4100/', { waitUntil: 'load' });
await page.waitForTimeout(1500);
console.log('intro?', await S(page, () => window.__nodal.game.ui.intro), 'saved?', await S(page, () => !!localStorage.getItem('nodal.save')));
for (let i = 0; i < 8; i++) { await bow(page, 2500); await buyStuff(page); }
const a = await st(page);
console.log('before reload', JSON.stringify(a));
// Mid-bow reload: hold the mouse down then reload
await page.mouse.move(420, 420); await page.mouse.down();
await page.reload({ waitUntil: 'load' });
await page.mouse.up();
await page.waitForTimeout(1500);
const b = await st(page);
console.log('after reload', JSON.stringify(b), 'intro', await S(page, () => window.__nodal.game.ui.intro), 'sheet', b.sheet);
await shot(page, '12-after-reload');
// 3 hours away
await setOffset(3 * 3600 * 1000);
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(1500);
const c = await st(page);
console.log('after 3h', JSON.stringify(c));
await shot(page, '12-offline-3h');
console.log('sheet text:', await S(page, () => document.querySelector('[role=dialog]')?.innerText));
const backBtn = page.locator('[role=dialog] button.btn-lamp');
if (await backBtn.count()) { await backBtn.click(); await page.waitForTimeout(600); }
// 30 hours away (cap)
await setOffset(33 * 3600 * 1000);
await page.reload({ waitUntil: 'load' });
await page.waitForTimeout(1500);
console.log('after +30h', JSON.stringify(await st(page)));
await shot(page, '12-offline-30h');
console.log('sheet text:', await S(page, () => document.querySelector('[role=dialog]')?.innerText));
// Escape closes the sheet?
await page.keyboard.press('Escape'); await page.waitForTimeout(600);
console.log('sheet after Escape', (await st(page)).sheet);
// Settings: copy code
await page.locator('button.settings-btn').click(); await page.waitForTimeout(500);
await shot(page, '12-settings');
console.log('settings text:', await S(page, () => document.querySelector('.settings-panel')?.innerText));
await page.getByRole('button', { name: 'Copy save code' }).click(); await page.waitForTimeout(400);
let code = await page.evaluate(() => navigator.clipboard.readText()).catch(() => null);
if (!code) code = await page.locator('textarea.code').first().inputValue().catch(() => null);
console.log('code', code?.slice(0, 40), code?.length);
const saved = await st(page);
// Erase
await page.getByRole('button', { name: 'Erase this save' }).click(); await page.waitForTimeout(600);
await shot(page, '12-erase-sheet');
await page.locator('[role=dialog] button.btn-danger-fill').dblclick(); await page.waitForTimeout(1000);
await shot(page, '12-after-erase');
console.log('after erase', JSON.stringify(await st(page)), 'intro', await S(page, () => window.__nodal.game.ui.intro), 'notice', await S(page, () => window.__nodal.game.ui.notice), 'ls', await S(page, () => localStorage.getItem('nodal.save')?.length));
console.log('text after erase:', (await text(page)).slice(0, 400));
// Paste back: need Settings again (bow first to leave the intro? try Settings directly)
const sb = page.locator('button.settings-btn');
console.log('settings btn visible in intro?', await sb.count());
if (!(await sb.count())) { await bow(page, 1500); await page.waitForTimeout(500); }
await page.locator('button.settings-btn').click(); await page.waitForTimeout(400);
// garbage first
await page.getByRole('button', { name: 'Paste a save code' }).click(); await page.waitForTimeout(300);
await page.locator('.paste textarea').fill('hello this is not a save');
await page.getByRole('button', { name: 'Load this save' }).click(); await page.waitForTimeout(400);
await shot(page, '12-paste-garbage');
console.log('garbage msg:', await S(page, () => document.querySelector('.settings-panel')?.innerText.split('\n').filter(l => /code|save/i.test(l)).join(' | ')));
// NODAL1: prefix with junk
await page.locator('.paste textarea').fill('NODAL1:!!!!');
await page.getByRole('button', { name: 'Load this save' }).click(); await page.waitForTimeout(400);
console.log('state after bad prefixed code', JSON.stringify(await st(page)));
// the real code (with surrounding whitespace / newlines)
await page.locator('.paste textarea').fill('\n  ' + code + '  \n');
await page.getByRole('button', { name: 'Load this save' }).click(); await page.waitForTimeout(800);
await shot(page, '12-paste-real');
const r = await st(page);
console.log('after import', JSON.stringify(r), 'expected', JSON.stringify(saved));
console.log('sheet after import', r.sheet);
await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1200);
console.log('after import+reload', JSON.stringify(await st(page)));
console.log(errors);
await browser.close();
