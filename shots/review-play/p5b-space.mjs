import { launch, st } from './lib.mjs';
const { browser, page } = await launch();
await page.goto('http://127.0.0.1:4100/?jump=tuning', { waitUntil: 'load' });
await page.waitForTimeout(1500);
const b = await page.locator('button.voice-btn').first().boundingBox();
await page.mouse.click(b.x + 100, b.y + 20);
await page.waitForTimeout(200);
console.log(await page.evaluate(() => { const a = document.activeElement; return { tag: a.tagName, cls: a.className, fv: a.matches(':focus-visible'), label: a.getAttribute('aria-label') }; }));
const f0 = (await st(page)).owned.fork;
await page.keyboard.down('Space'); await page.waitForTimeout(1500);
const amp = (await st(page)).amp;
await page.keyboard.up('Space'); await page.waitForTimeout(200);
console.log('amp', amp, 'fork', f0, '->', (await st(page)).owned.fork);
// mode button
const m = await page.locator('button.mode-btn').boundingBox();
await page.mouse.click(m.x + 50, m.y + 20); await page.waitForTimeout(200);
console.log(await page.evaluate(() => { const a = document.activeElement; return { tag: a.tagName, cls: a.className, fv: a.matches(':focus-visible') }; }));
await page.keyboard.down('Space'); await page.waitForTimeout(1500);
console.log('amp after mode-btn click + Space', (await st(page)).amp);
await page.keyboard.up('Space');
// tab click then space
await page.getByRole('tab', { name: /^Tuning/ }).click(); await page.waitForTimeout(200);
console.log(await page.evaluate(() => { const a = document.activeElement; return { tag: a.tagName, role: a.getAttribute('role'), fv: a.matches(':focus-visible') }; }));
await page.keyboard.down('Space'); await page.waitForTimeout(1500);
console.log('amp after tab click + Space', (await st(page)).amp);
await page.keyboard.up('Space');
// slider drag then Space
const sl = await page.locator('div.string').first().boundingBox();
await page.mouse.click(sl.x + 5, sl.y + sl.height / 2); await page.waitForTimeout(200);
console.log(await page.evaluate(() => { const a = document.activeElement; return { tag: a.tagName, role: a.getAttribute('role'), fv: a.matches(':focus-visible') }; }));
await page.keyboard.down('Space'); await page.waitForTimeout(1500);
console.log('amp after slider click + Space', (await st(page)).amp);
await page.keyboard.up('Space');
await browser.close();
