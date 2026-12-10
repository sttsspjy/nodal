import { launch, controls, text, st, shot, sleep } from './lib.mjs';
const { browser, page, errors } = await launch();
await page.goto('http://127.0.0.1:4100/?jump=tuning', { waitUntil: 'load' });
await page.waitForTimeout(1500);
const r0 = await st(page);
// Click the fork buy button with the mouse, then hold Space to bow.
await page.locator('button.voice-btn').first().click();
await page.waitForTimeout(200);
const r1 = await st(page);
console.log('after click fork', r1.owned, 'focused:', await page.evaluate(() => document.activeElement?.getAttribute('aria-label') || document.activeElement?.tagName));
await page.keyboard.down('Space'); await page.waitForTimeout(2000);
const mid = await st(page);
await page.keyboard.up('Space'); await page.waitForTimeout(200);
const r2 = await st(page);
console.log('Space held 2 s with buy button focused: amp', mid.amp, 'owned', r2.owned);
// Click on empty background to drop focus, then Space
await page.mouse.click(1100, 860);
await page.keyboard.down('Space'); await page.waitForTimeout(2000);
console.log('Space held after clicking background: amp', (await st(page)).amp, 'focused:', await page.evaluate(() => document.activeElement?.tagName));
await page.keyboard.up('Space');
// B cycles buy amount?
await page.keyboard.press('b'); await page.waitForTimeout(200);
console.log('after B:', await page.evaluate(() => window.__nodal.game.ui.buyAmount));
// Tab order from the top
await page.mouse.click(1100, 860);
const order = [];
for (let i = 0; i < 25; i++) {
  await page.keyboard.press('Tab'); await page.waitForTimeout(60);
  order.push(await page.evaluate(() => { const a = document.activeElement; if (!a) return 'none'; const r = a.getBoundingClientRect(); const cs = getComputedStyle(a); return `${a.tagName.toLowerCase()} "${(a.getAttribute('aria-label') || a.textContent || '').trim().replace(/\s+/g,' ').slice(0,50)}" outline=${cs.outlineStyle}/${cs.outlineWidth}/${cs.outlineColor} @${Math.round(r.x)},${Math.round(r.y)}`; }));
}
console.log(order.join('\n'));
await shot(page, '07-focus-ring');
// Enter on a focused voice row
await page.locator('button.voice-btn').first().focus();
const b4 = (await st(page)).owned.fork;
await page.keyboard.press('Enter'); await page.waitForTimeout(200);
console.log('Enter on row: fork', b4, '->', (await st(page)).owned.fork);
console.log(errors);
await browser.close();
