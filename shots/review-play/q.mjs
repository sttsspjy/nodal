// Evaluate an expression at a jump point. usage: node q.mjs "<query>" "<js expr using game,G>"
import { launch } from './lib.mjs';
const [q, expr, wait = '1500'] = process.argv.slice(2);
const { browser, page } = await launch();
await page.goto(`http://127.0.0.1:4100/?${q}`, { waitUntil: 'load' });
await page.waitForTimeout(+wait);
console.log(await page.evaluate(`(() => { const { game, G } = window.__nodal; return JSON.stringify(${expr}, null, 0); })()`));
await browser.close();
