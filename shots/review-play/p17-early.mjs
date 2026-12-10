import { launch, st, shot } from './lib.mjs';
import { S, tab, bow } from './bot.mjs';
const { browser, page, errors } = await launch();
await page.goto(`http://127.0.0.1:4100/?fresh&nosave&nointro&grant=60`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
await bow(page, 800);
console.log(JSON.stringify(await st(page)));
for (const t of ['Tuning', 'Overtones', 'Figures']) {
  if (!(await tab(page, t))) { console.log('no tab', t); continue; }
  await page.waitForTimeout(400);
  await shot(page, `19-early-${t.toLowerCase()}`);
  console.log(`=== ${t}:`, (await S(page, () => document.querySelector('[role=tabpanel]')?.innerText ?? '')).slice(0, 700));
}
// figure book: click a figure to ghost-preview
await tab(page, 'Figures');
const cells = page.locator('[role=tabpanel] button');
console.log('figure buttons', await cells.count());
if (await cells.count()) { await cells.first().click(); await page.waitForTimeout(600); await shot(page, '19-figure-ghost'); }
console.log(errors);
await browser.close();
