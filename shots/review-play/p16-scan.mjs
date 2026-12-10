// Scan every tab at every jump point for NaN / Infinity / undefined / null / negative numbers, and measure fps.
import { launch, st, shot } from './lib.mjs';
import { S } from './bot.mjs';
const { browser, page, errors } = await launch();
const bad = /NaN|Infinity|undefined|\bnull\b|\[object|−\d|-\d+(\.\d+)?\s*(resonance|overtones|per second)/;
for (const j of ['start', 'tuning', 'firstRingOut', 'movement2', 'movement3', 'perseus', 'ending', 'freePlay']) {
  await page.goto(`http://127.0.0.1:4100/?jump=${j}`, { waitUntil: 'load' });
  await page.waitForTimeout(1300);
  const tabs = await S(page, () => [...document.querySelectorAll('[role=tab]')].filter(e => e.getBoundingClientRect().width > 0).map(e => e.textContent.trim().replace(/\s+new$/, '')));
  for (const t of ['(none)', ...tabs]) {
    if (t !== '(none)') { await page.getByRole('tab', { name: new RegExp('^' + t) }).first().click(); await page.waitForTimeout(350); }
    const txt = await S(page, () => document.body.innerText);
    const lines = txt.split('\n').filter(l => bad.test(l));
    if (lines.length) console.log(`[${j}/${t}]`, lines.slice(0, 6).join(' || '));
  }
  // settings
  await page.locator('button.settings-btn').click().catch(() => {}); await page.waitForTimeout(300);
  const stxt = await S(page, () => document.body.innerText);
  const sl = stxt.split('\n').filter(l => bad.test(l)); if (sl.length) console.log(`[${j}/settings]`, sl.slice(0, 4).join(' || '));
  await page.getByRole('button', { name: 'Done' }).click().catch(() => {});
  const f = await S(page, () => window.__nodal.fps(2000));
  console.log(j, 'fps', JSON.stringify(f));
}
// fps while bowing hard on the busiest state
await page.goto(`http://127.0.0.1:4100/?jump=freePlay`, { waitUntil: 'load' });
await page.waitForTimeout(1500);
await page.mouse.move(420, 420); await page.mouse.down();
console.log('freePlay bowing fps', JSON.stringify(await S(page, () => window.__nodal.fps(3000))));
await page.mouse.up();
console.log('errors', errors);
await browser.close();
