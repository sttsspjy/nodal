import { launch, controls, text, st, shot, sleep } from './lib.mjs';
const [jump = 'firstRingOut', tag = 'fro'] = process.argv.slice(2);
const { browser, page, errors } = await launch();
await page.goto(`http://127.0.0.1:4100/?jump=${jump}`, { waitUntil: 'load' });
await page.waitForTimeout(1800);
console.log(JSON.stringify(await st(page)));
for (const t of ['Voices', 'Stations', 'Depth', 'Tuning', 'Overtones', 'Figures']) {
  const loc = page.getByRole('tab', { name: new RegExp('^' + t) });
  if (!(await loc.count())) continue;
  await loc.first().click(); await page.waitForTimeout(700);
  await shot(page, `08-${tag}-${t.toLowerCase()}`);
  const full = await page.evaluate(() => document.querySelector('#panel, [role=tabpanel], .panel')?.innerText ?? '');
  console.log(`=== ${t} ===\n` + (full || (await text(page))).slice(0, 2500));
}
console.log(errors);
await browser.close();
