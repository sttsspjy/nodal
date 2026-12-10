// A UI-driving player: bows by holding the mouse on the plate, buys by clicking rows / the mode
// button, tunes with the keyboard on the tuning strings, rings out through the sheet, buys
// overtone upgrades by clicking rungs + the inspector's Buy button.
import { st, shot, text } from './lib.mjs';

export const now = () => Date.now();
export async function S(page, fn, arg) { return page.evaluate(fn, arg); }

export async function bow(page, ms, x = 420, y = 420) {
  await page.mouse.move(x, y); await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up();
}

export async function tab(page, name) {
  const loc = page.getByRole('tab', { name: new RegExp('^' + name) });
  if (!(await loc.count())) return false;
  await loc.first().click(); await page.waitForTimeout(250); return true;
}

// Buy by payback through the real buttons. Returns number of clicks.
export async function buyStuff(page, max = 12) {
  let n = 0;
  for (let k = 0; k < max; k++) {
    const pick = await S(page, () => {
      const { game, G } = window.__nodal; const s = game.s;
      if (game.ui.ceremony || game.ui.sheet) return null;
      const mv = G.modeView(s);
      if (mv.unlocked && mv.canBuy) return { kind: 'mode' };
      const rates = G.production(s);
      let best = null;
      for (const v of G.visibleVoices(s)) {
        if (!v.revealed) continue; const vv = G.voiceView(s, v.id, rates);
        if (!vv.canBuy1) continue;
        const unit = Math.max(vv.unitRate, 1e-300);
        const score = vv.cost1 / unit;
        if (!best || score < best.score) best = { kind: 'voice', id: v.id, score, cost: vv.cost1 };
      }
      // Don't starve the next mode: skip voices costing > 40 % of the mode when the mode is near.
      if (best && mv.unlocked && mv.nextCost > 0 && best.cost > 0.4 * mv.nextCost && s.resonance > 0.5 * mv.nextCost) return null;
      return best;
    });
    if (!pick) break;
    if (pick.kind === 'mode') {
      const b = page.locator('button.mode-btn'); if (!(await b.count())) break; await b.first().click();
    } else {
      // rows are buttons whose aria-label contains the voice name
      const name = await S(page, (id) => window.__nodal.G.VOICE_BY_ID[id].name, pick.id);
      if (!(await tab(page, 'Voices'))) {/* no tabs early */}
      const btn = page.locator('button.voice-btn', { hasText: name });
      if (!(await btn.count())) { console.log('no row for', name); break; }
      await btn.first().click();
    }
    n++;
    await page.waitForTimeout(60);
  }
  return n;
}

// Greedy tuning via the keyboard on each string slider.
export async function tuneAll(page) {
  if (!(await tab(page, 'Tuning'))) return false;
  await page.waitForTimeout(300);
  const sliders = page.locator('div.string[role=slider]');
  const count = await sliders.count();
  const score = () => S(page, () => { const { game, G } = window.__nodal; const c = G.chordView(game.s); return c.consonanceMult * c.heldMult * c.foundMult; });
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < count; i++) {
    const sl = sliders.nth(i);
    await sl.focus();
    await page.keyboard.press('Home'); await page.waitForTimeout(30);
    const max = Number(await sl.getAttribute('aria-valuemax'));
    let best = -1, bestPos = 0;
    for (let p = 0; p <= max; p++) {
      if (p > 0) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(30); }
      const sc = await score();
      if (sc > best + 1e-9) { best = sc; bestPos = p; }
    }
    await page.keyboard.press('Home'); await page.waitForTimeout(20);
    for (let p = 0; p < bestPos; p++) { await page.keyboard.press('ArrowRight'); await page.waitForTimeout(20); }
  }
  // drop focus so Space can bow
  await page.mouse.click(1100, 880);
  return true;
}

export async function buyUpgrades(page, prefer = []) {
  let bought = [];
  for (let k = 0; k < 10; k++) {
    const id = await S(page, (prefer) => {
      const { game, G } = window.__nodal; const s = game.s;
      const ups = G.upgradesView(s).filter((u) => u.status === 'available' && u.affordable);
      if (!ups.length) return null;
      ups.sort((a, b) => (prefer.includes(b.id) - prefer.includes(a.id)) || a.cost - b.cost);
      return ups[0].id;
    }, prefer);
    if (!id) break;
    if (!(await tab(page, 'Overtones'))) break;
    const pick = page.locator(`button.pick[data-pick="${id}"]`);
    if (!(await pick.count())) { console.log('no pick for', id); break; }
    await pick.first().click(); await page.waitForTimeout(150);
    const buy = page.locator('.inspector button.buy');
    if (!(await buy.count())) { console.log('no buy button for', id); break; }
    await buy.first().click(); await page.waitForTimeout(250);
    bought.push(id);
  }
  return bought;
}

export async function ringOutUI(page, tag, shots = true) {
  await tab(page, 'Voices');
  const entry = page.locator('.ring-out button.btn-bronze');
  if (!(await entry.count())) return null;
  const label = (await entry.first().textContent()).trim();
  await entry.first().click(); await page.waitForTimeout(700);
  if (shots) await shot(page, `${tag}-sheet`);
  const sheetText = await S(page, () => document.querySelector('[role=dialog]')?.innerText ?? '');
  const confirm = page.locator('[role=dialog] button.btn-bronze-fill, [role=dialog] button.btn-lamp');
  const before = await st(page);
  await confirm.first().click();
  const t0 = Date.now();
  const frames = [];
  for (const at of [500, 2500, 5000, 7600, 9500, 12000]) {
    await page.waitForTimeout(Math.max(0, at - (Date.now() - t0)));
    const s = await st(page);
    frames.push({ at, cer: s.cer, ot: s.ot, res: s.res });
    if (shots) await shot(page, `${tag}-cer-${at}`);
  }
  // wait for ceremony end
  for (let i = 0; i < 40; i++) { const s = await st(page); if (!s.cer) break; await page.waitForTimeout(500); }
  const after = await st(page);
  return { label, sheetText, before, after, frames, totalMs: Date.now() - t0 };
}
