import { launch, st, shot, text } from './lib.mjs';
import { tab, S } from './bot.mjs';
const { browser, page, errors } = await launch();
await page.goto(`http://127.0.0.1:4100/?jump=ending`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
console.log('perseus', JSON.stringify(await st(page)));
await tab(page, 'Depth'); await page.waitForTimeout(400);
await shot(page, '15-perseus-depth');
console.log('DEPTH:', (await S(page, () => document.querySelector('#panel, [role=tabpanel]')?.innerText ?? '')).slice(0, 1200));
await tab(page, 'Voices'); await page.waitForTimeout(400);
await shot(page, '15-perseus-voices');
console.log('VOICES:', (await S(page, () => document.querySelector('.voices-panel')?.innerText ?? '')).slice(0, 1500));
await page.goto(`http://127.0.0.1:4100/?jump=ending`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
console.log('ending', JSON.stringify(await st(page)));
console.log('endingView', await S(page, () => JSON.stringify(window.__nodal.G.endingView(window.__nodal.game.s))));
await shot(page, '15-ending-start');
await tab(page, 'Depth'); await page.waitForTimeout(400);
await shot(page, '15-ending-depth');
console.log('DEPTH:', (await S(page, () => document.querySelector('#panel, [role=tabpanel]')?.innerText ?? '')).slice(0, 1500));
const fn = page.locator('button.first-note');
console.log('first-note button', await fn.count());
if (await fn.count()) {
  await fn.first().click(); await page.waitForTimeout(700);
  await shot(page, '15-ending-sheet');
  console.log('sheet:', await S(page, () => document.querySelector('[role=dialog]')?.innerText));
  await page.locator('[role=dialog] button.btn-lamp').click();
  const c0 = Date.now();
  const marks = [1000, 4000, 8000, 12000, 16000, 20000, 25000, 30000, 36000, 42000, 50000, 60000, 70000];
  for (const at of marks) {
    await page.waitForTimeout(Math.max(0, at - (Date.now() - c0)));
    const s = await st(page);
    await shot(page, `15-finale-${at}`);
    console.log(at, s.cer, await S(page, () => document.querySelector('.ceremony, [class*=cer]')?.innerText?.slice(0, 200)));
    if (!s.cer) break;
  }
  for (let i = 0; i < 120; i++) { if (!(await S(page, () => window.__nodal.game.ui.ceremony))) break; await page.waitForTimeout(500); }
  console.log('finale ms', Date.now() - c0);
  await page.waitForTimeout(800);
  await shot(page, '15-freeplay');
  console.log('after', JSON.stringify(await st(page)), 'ended', await S(page, () => window.__nodal.game.s.ended));
  console.log((await text(page)).slice(0, 1500));
}
console.log(errors);
await browser.close();
