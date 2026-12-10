import { launch, st } from './lib.mjs';
const { browser, page } = await launch();
await page.goto('http://127.0.0.1:4100/?fresh&nosave', { waitUntil: 'load' });
await page.waitForTimeout(2000);
console.log(JSON.stringify(await st(page)));
await browser.close();
