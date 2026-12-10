import { launch, controls, text, st, shot, sleep } from './lib.mjs';
const { browser, page } = await launch();
await page.goto('http://127.0.0.1:4100/?jump=tuning', { waitUntil: 'load' });
await page.waitForTimeout(2000);
console.log(JSON.stringify(await st(page)));
await shot(page, '03-tuning-jump-voices');
console.log((await controls(page)).join('\n'));
console.log('---TEXT---\n' + (await text(page)));
await browser.close();
