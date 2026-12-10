import { launch, st, shot } from './lib.mjs';
import { S, tab } from './bot.mjs';
const { browser, page, errors } = await launch();
await page.goto(`http://127.0.0.1:4100/?jump=movement3`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
// Voices panel automation switch(es)
const sw = page.locator('.voices-panel [role=switch]');
console.log('voice switches', await sw.count(), await sw.allTextContents().catch(() => []));
console.log('auto before', await S(page, () => JSON.stringify(window.__nodal.game.s.auto)));
// open the workshop group and look at its switch
const grp = page.locator('.voices-panel button[aria-expanded]');
console.log('groups', await grp.count());
if (await grp.count()) { await grp.first().click(); await page.waitForTimeout(500); await shot(page, '21-workshop-group-open'); }
const sw2 = page.locator('.voices-panel [role=switch]');
console.log('switches after open', await sw2.count());
for (let i = 0; i < await sw2.count(); i++) console.log(' sw', i, await sw2.nth(i).getAttribute('aria-label'), await sw2.nth(i).getAttribute('aria-checked'));
if (await sw2.count()) { await sw2.first().click(); await page.waitForTimeout(300); console.log('auto after toggle', await S(page, () => JSON.stringify(window.__nodal.game.s.auto))); }
// Tuning: manual tune turns the hand off
await tab(page, 'Tuning'); await page.waitForTimeout(400);
const sl = page.locator('div.string[role=slider]').first();
await sl.focus(); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(400);
await shot(page, '21-tuning-hand-stopped');
console.log('tune auto', await S(page, () => window.__nodal.game.s.auto.tune), await S(page, () => document.querySelector('.stopped')?.innerText));
const again = page.getByRole('button', { name: 'Turn it back on' });
if (await again.count()) { await again.click(); await page.waitForTimeout(300); console.log('tune auto after', await S(page, () => window.__nodal.game.s.auto.tune)); }
console.log(errors);
await browser.close();
