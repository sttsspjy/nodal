// Tab-switch leak check: 240 switches (1 per 0.8 s) at ?jump=movement3 (speed 1),
// GC + counters every 60 switches. Bounded caches plateau; leaks keep climbing.
import { open, metrics, gc, domCounters, sleep } from './lib.mjs';
const { browser, page, cdp, errors } = await open(`?jump=${process.argv[2] ?? 'movement3'}`);
await sleep(2000);
const ids = ['voices', 'tuning', 'overtones', 'figures', 'depth', 'stations'];
async function sample(label) {
  await page.evaluate(() => (window.__nodal.game.ui.tab = 'voices'));
  await sleep(800);
  await gc(cdp); await gc(cdp);
  const m = await metrics(cdp);
  const d = await domCounters(cdp);
  const r = { label, heapMB: (m.JSHeapUsedSize / 1048576).toFixed(2), nodes: d.nodes, listeners: d.jsEventListeners, live: await page.evaluate(() => document.getElementsByTagName('*').length) };
  console.log(JSON.stringify(r));
}
await sample('switches=0');
for (let i = 1; i <= 240; i++) {
  await page.evaluate((t) => (window.__nodal.game.ui.tab = t), ids[i % ids.length]);
  await sleep(800);
  if (i % 60 === 0) await sample(`switches=${i}`);
}
if (errors.length) console.log([...new Set(errors)].slice(0, 8).join('\n'));
await browser.close();
