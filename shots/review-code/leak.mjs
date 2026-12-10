// Long-session memory: JSHeapUsedSize, DOM nodes, JS event listeners, every 10 s for 2 min,
// after a forced GC, at ?jump=<point>&speed=50. Then a second run cycling tabs every 2 s
// (60 switches) and comparing counters before/after.
// usage: node shots/review-code/leak.mjs movement2|movement3 [steady|tabs]
import { open, metrics, gc, domCounters, sleep } from './lib.mjs';

const point = process.argv[2] ?? 'movement2';
const mode = process.argv[3] ?? 'steady';
const { browser, page, cdp, errors } = await open(`?jump=${point}&speed=50`);
await sleep(2000);

async function sample(label) {
  await gc(cdp);
  await gc(cdp);
  const m = await metrics(cdp);
  const d = await domCounters(cdp);
  const g = await page.evaluate(() => {
    const s = window.__nodal.game.s;
    return {
      t: Math.round(s.time),
      res: s.resonance.toExponential(2),
      mv: s.movement,
      mode: s.mode,
      depth: s.depth,
      unseen: s.unseen.length,
      figures: s.figures.length,
      events: s.events.length,
      cer: window.__nodal.game.ui.ceremony?.kind ?? null,
      sheet: window.__nodal.game.ui.sheet,
    };
  });
  const row = {
    label,
    heapMB: (m.JSHeapUsedSize / 1048576).toFixed(2),
    nodes: d.nodes,
    listeners: d.jsEventListeners,
    docs: d.documents,
    ...g,
  };
  console.log(JSON.stringify(row));
  return row;
}

const rows = [];
if (mode === 'steady') {
  for (let i = 0; i <= 12; i++) {
    rows.push(await sample(`t+${i * 10}s`));
    if (i < 12) await sleep(10000);
  }
} else {
  const tabs = await page.evaluate(() => {
    // tabs that exist in this state
    return Array.from(document.querySelectorAll('[role="tablist"] [role="tab"], .tabs button')).map((b) => b.id || b.textContent?.trim());
  });
  console.log('tab buttons:', JSON.stringify(tabs));
  const ids = ['voices', 'tuning', 'overtones', 'figures', 'stations', 'depth'];
  rows.push(await sample('before'));
  for (let i = 0; i < 60; i++) {
    await page.evaluate((t) => (window.__nodal.game.ui.tab = t), ids[i % ids.length]);
    await sleep(2000);
    if (i === 29) rows.push(await sample('after 30'));
  }
  await page.evaluate(() => (window.__nodal.game.ui.tab = 'voices'));
  await sleep(1500);
  rows.push(await sample('after 60 (back on voices)'));
}
// least-squares slope per minute for heap / nodes / listeners
function slope(key) {
  const ys = rows.map((r) => Number(r[key]));
  const xs = rows.map((_, i) => i);
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  return den ? num / den : 0;
}
if (mode === 'steady') {
  console.log('slope per 10 s: heapMB', slope('heapMB').toFixed(3), 'nodes', slope('nodes').toFixed(1), 'listeners', slope('listeners').toFixed(1));
}
if (errors.length) console.log('errors:\n' + [...new Set(errors)].slice(0, 15).join('\n'));
await browser.close();
