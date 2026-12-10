import { chromium } from 'playwright-core';
import { EDGE, BASE } from './lib.mjs';
const browser = await chromium.launch({ executablePath: EDGE, headless: true, args: ['--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--autoplay-policy=no-user-gesture-required'] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
page.on('console', (m) => console.log('[c]', m.type(), m.text().slice(0, 300)));
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
const t = Date.now();
await page.goto(BASE + (process.argv[2] ?? '?jump=movement2'), { waitUntil: 'load' });
console.log('loaded', Date.now() - t);
for (let i = 0; i < 20; i++) {
  await new Promise((r) => setTimeout(r, 1000));
  const r = await page.evaluate(() => ({ n: typeof window.__nodal, ready: document.readyState, body: document.body.innerHTML.length }));
  console.log(i, JSON.stringify(r));
  if (r.n !== 'undefined') break;
}
await browser.close();
