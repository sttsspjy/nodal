// Does a double confirm (Enter ×2, Enter held, dblclick) on the ring-out sheet call confirm() twice?
// Counts audio cues and game.act results by wrapping them.
import { open, sleep } from './lib.mjs';
for (const mode of ['enter2', 'hold', 'dbl']) {
  const { browser, page, errors } = await open('?jump=firstRingOut');
  await sleep(1200);
  await page.evaluate(() => {
    const { game } = window.__nodal;
    if (!window.__nodal.G.prestigeView(game.s).canRingOut) window.__nodal.grant(1e12);
    window.__log = [];
    const a = game.audio;
    if (a) { const c = a.cue.bind(a); a.cue = (k, ...r) => { window.__log.push('cue:' + k); return c(k, ...r); }; }
    const act = game.act.bind(game);
    game.act = (fn, o) => { const r = act(fn, o); window.__log.push('act:' + (r.ok ? 'ok' : r.reason)); return r; };
    const sc = game.startCeremony.bind(game);
    game.startCeremony = (...x) => { window.__log.push('startCeremony'); return sc(...x); };
    const ec = game.endCeremony.bind(game);
    game.endCeremony = (...x) => { window.__log.push('endCeremony@' + Math.round(performance.now())); return ec(...x); };
    window.__t0 = Math.round(performance.now());
    game.openSheet('ringOut');
  });
  await page.waitForSelector('.sheet .btn-bronze-fill');
  await sleep(700);
  if (mode === 'dbl') {
    const b = await page.locator('.sheet .btn-bronze-fill').boundingBox();
    await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
  } else {
    await page.focus('.sheet .btn-bronze-fill');
    if (mode === 'enter2') { await page.keyboard.press('Enter'); await sleep(30); await page.keyboard.press('Enter'); }
    else { await page.keyboard.down('Enter'); for (let i = 0; i < 4; i++) { await sleep(33); await page.keyboard.down('Enter'); } await page.keyboard.up('Enter'); }
  }
  await sleep(11500);
  const log = await page.evaluate(() => ({ t0: window.__t0, log: window.__log, audio: !!window.__nodal.game.audio }));
  console.log(mode, JSON.stringify(log));
  if (errors.length) console.log(errors.slice(0, 5).join('\n'));
  await browser.close();
}
