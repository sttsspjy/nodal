// Per-tab cost of the reactive graph.
// (a) synchronous: 200 × [G.tick(s, 1/60); game.bump(); flushSync()] minus 200 × [G.tick] alone
// (b) __nodal.fps(3000)
// (c) CDP Performance.getMetrics deltas over 5 s, divided by frames counted with rAF
// usage: node shots/review-code/profile-tabs.mjs
import { open, metrics, installFlush, sleep } from './lib.mjs';

const plans = [
  { q: '?jump=movement2', tabs: ['voices', 'tuning', 'overtones', 'figures', 'stations'] },
  { q: '?jump=movement3', tabs: ['voices', 'depth', 'tuning', 'stations'] },
  { q: '?jump=perseus', tabs: ['voices', 'depth', 'tuning'] },
  { q: '?jump=movement2', tabs: ['voices', 'stations'], phone: true },
];

const rows = [];
for (const plan of plans) {
  const { browser, page, cdp, errors } = await open(plan.q, plan.phone ? { w: 390, h: 844, mobile: true } : {});
  await sleep(1500);
  const flushUrl = await installFlush(page);
  if (!rows.length) console.log('flushSync from:', flushUrl);
  for (const tab of plan.tabs) {
    await page.evaluate((t) => (window.__nodal.game.ui.tab = t), tab);
    await sleep(600);
    const actual = await page.evaluate(() => window.__nodal.game.ui.tab);
    const sync = await page.evaluate(() => {
      const { game, G } = window.__nodal;
      const fs = window.__flushSync;
      const N = 200;
      // tick only (copy of the state so we do not run the real game forward much)
      let t0 = performance.now();
      for (let i = 0; i < N; i++) {
        G.tick(game.s, 1 / 60);
        G.production(game.s);
      }
      const tickMs = (performance.now() - t0) / N;
      t0 = performance.now();
      for (let i = 0; i < N; i++) {
        G.tick(game.s, 1 / 60);
        G.production(game.s);
        game.bump();
        if (fs) fs();
      }
      const allMs = (performance.now() - t0) / N;
      // bump+flush with no state change
      t0 = performance.now();
      for (let i = 0; i < N; i++) {
        game.bump();
        if (fs) fs();
      }
      const idleBumpMs = (performance.now() - t0) / N;
      return { tickMs, perBumpMs: allMs - tickMs, idleBumpMs, hasFlush: !!fs };
    });
    const fps = await page.evaluate(() => window.__nodal.fps(3000));
    // CDP metrics over 5 s
    await page.evaluate(() => {
      window.__fr = 0;
      const f = () => {
        window.__fr++;
        if (!window.__frStop) requestAnimationFrame(f);
      };
      window.__frStop = false;
      requestAnimationFrame(f);
    });
    const m0 = await metrics(cdp);
    await sleep(5000);
    const m1 = await metrics(cdp);
    const frames = await page.evaluate(() => {
      window.__frStop = true;
      return window.__fr;
    });
    const per = (k) => (((m1[k] - m0[k]) * 1000) / Math.max(1, frames)).toFixed(2);
    const nodes = m1.Nodes;
    rows.push({
      page: plan.q + (plan.phone ? ' (390x844)' : ''),
      tab: actual,
      tickMs: sync.tickMs.toFixed(3),
      bumpFlushMs: sync.perBumpMs.toFixed(3),
      idleBumpMs: sync.idleBumpMs.toFixed(3),
      fps: fps.fps,
      worstMs: fps.worstMs,
      scriptMsPerFrame: per('ScriptDuration'),
      layoutMsPerFrame: per('LayoutDuration'),
      styleMsPerFrame: per('RecalcStyleDuration'),
      taskMsPerFrame: per('TaskDuration'),
      frames,
      nodes,
    });
    console.log(JSON.stringify(rows[rows.length - 1]));
  }
  if (errors.length) console.log('errors:', errors.slice(0, 10).join('\n'));
  await browser.close();
}
console.table(rows);
